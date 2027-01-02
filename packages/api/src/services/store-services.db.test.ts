import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { after, before, beforeEach, describe, mock, test } from "node:test";

import { eq } from "drizzle-orm";

import { createTestDatabase, skipWithoutTestDatabase, type TestDatabase } from "@louez/db/testing";

import { isPrivateImageKey, type ServiceRequestInput } from "../contracts/service-requests";

process.env.AUTH_SECRET ??= "services-test-secret";
process.env.S3_PUBLIC_URL = "/files";

// tsx loads these packages as CommonJS, whose `export *` names ESM cannot see.
const require = createRequire(import.meta.url);
for (const name of ["@louez/types", "@louez/utils", "@louez/validations"]) {
  const namedExports: Record<string, unknown> = require(name);
  mock.module(name, { namedExports });
}

const OWNER = "serv_owner_000000001";
const STORE = "serv_store_a_00000001";
const OTHER = "serv_store_b_00000001";
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
const NOW = new Date("2030-06-01T09:00:00Z");

describe(
  "a store's services and the requests for them (database)",
  {
    skip: skipWithoutTestDatabase(),
  },
  () => {
    let database: TestDatabase;
    let louezDb: typeof import("@louez/db");
    let offered: typeof import("./store-services");
    let requests: typeof import("./service-requests");

    before(async () => {
      database = await createTestDatabase("api_store_services");
      louezDb = await import("@louez/db");
      offered = await import("./store-services");
      requests = await import("./service-requests");
      await louezDb.db.insert(louezDb.users).values({ id: OWNER, email: "owner@services.test" });
      await louezDb.db.insert(louezDb.stores).values([
        { id: STORE, userId: OWNER, name: "A", slug: "services-a" },
        { id: OTHER, userId: OWNER, name: "B", slug: "services-b" },
      ]);
    });
    beforeEach(async () => {
      await louezDb.db.delete(louezDb.serviceRequests);
      await louezDb.db.delete(louezDb.services);
    });
    after(async () => {
      await louezDb?.db.$client.end();
      await database?.drop();
    });

    const refused = (code: string) => (error: { data?: { code?: string } }) =>
      error.data?.code === code;

    const fields = (name: string, isActive = true) => ({
      name,
      description: null,
      points: [],
      icon: null,
      images: [] as string[],
      isActive,
    });
    const offer = async (name: string, storeId = STORE, isActive = true) =>
      (await offered.createService(storeId, fields(name, isActive))).id;
    const slugs = async (storeId = STORE) =>
      (await offered.listServices(storeId)).items.map(({ slug }) => slug);

    /** The bucket, as a map of what it holds. */
    const bucket = (failing = false) => {
      const files = new Map<string, Uint8Array>();
      return {
        files,
        put: async (key: string, bytes: Uint8Array) => {
          if (failing && files.size > 0) throw new Error("storage down");
          files.set(key, bytes);
        },
        delete: async (key: string) => void files.delete(key),
      };
    };
    const asking = (serviceIds: string[], more: Partial<ServiceRequestInput> = {}) => ({
      submissionKey: randomUUID() as string,
      serviceIds,
      message: "Paint two rooms",
      urgency: "flexible" as const,
      wishedDate: "",
      name: "Erika Beispiel",
      phone: "0100 000000",
      email: "",
      postalCode: "12345",
      city: "Musterstadt",
      street: "",
      ...more,
    });

    test("a service keeps its address when renamed, and never takes a page's", async () => {
      const first = await offer("Gartenpflege");
      await offer("Gartenpflege");
      await offer("Anfrage");
      assert.deepEqual(await slugs(), ["gartenpflege", "gartenpflege-2", "anfrage-2"]);
      await offered.updateService(STORE, { id: first, ...fields("Rasen") });
      assert.deepEqual(await slugs(), ["gartenpflege", "gartenpflege-2", "anfrage-2"]);
    });

    test("the storefront lists what is switched on, in the store's order", async () => {
      const [a, b, c] = [await offer("A1"), await offer("B1", STORE, false), await offer("C1")];
      await offered.reorderServices(STORE, [c, b, a]);
      const shown = await offered.listActiveServices(STORE);
      assert.deepEqual(
        shown.map(({ id }) => id),
        [c, a],
      );
      await assert.rejects(
        offered.reorderServices(STORE, [c, a]),
        refused("SERVICE_ORDER_OUTDATED"),
      );
      await assert.rejects(
        offered.reorderServices(STORE, [c, a, a]),
        refused("SERVICE_ORDER_OUTDATED"),
      );
    });

    test("the service area leaves the other settings alone", async () => {
      await louezDb.db
        .update(louezDb.stores)
        .set({ settings: { reservationMode: "request", advanceNoticeMinutes: 60 } });
      await offered.setServiceArea(STORE, "Musterstadt and around");
      const [row] = await louezDb.db
        .select({ settings: louezDb.stores.settings })
        .from(louezDb.stores)
        .where(eq(louezDb.stores.id, STORE));
      assert.deepEqual(row?.settings, {
        reservationMode: "request",
        advanceNoticeMinutes: 60,
        serviceArea: "Musterstadt and around",
      });
      await offered.setServiceArea(STORE, null);
      assert.equal((await offered.listServices(STORE)).serviceArea, null);
    });

    test("another store's service is never found, changed or asked for", async () => {
      const theirs = await offer("Theirs", OTHER);
      const change = { id: theirs, ...fields("Mine") };
      await assert.rejects(offered.updateService(STORE, change), refused("SERVICE_NOT_FOUND"));
      await assert.rejects(
        offered.setServiceActive(STORE, theirs, false),
        refused("SERVICE_NOT_FOUND"),
      );
      await assert.rejects(offered.deleteService(STORE, theirs), refused("SERVICE_NOT_FOUND"));
      await assert.rejects(
        requests.createServiceRequest(bucket(), STORE, asking([theirs]), []),
        refused("SERVICE_UNAVAILABLE"),
      );
      await assert.rejects(
        offered.createService(STORE, {
          ...fields("X1"),
          images: [`/files/${OTHER}/services/a.jpg`],
        }),
        refused("SERVICE_IMAGE_INVALID"),
      );
      assert.equal((await offered.listServices(OTHER)).items[0]?.name, "Theirs");
    });

    test("another store's request is never read, changed or deleted", async () => {
      const storage = bucket();
      const service = await offer("Theirs", OTHER);
      const { id } = await requests.createServiceRequest(storage, OTHER, asking([service]), [JPEG]);
      const missing = refused("SERVICE_REQUEST_NOT_FOUND");
      await assert.rejects(requests.getServiceRequest(STORE, id), missing);
      await assert.rejects(requests.setServiceRequestStatus(STORE, id, "done"), missing);
      await assert.rejects(requests.setServiceRequestNote(STORE, id, "x"), missing);
      await assert.rejects(requests.deleteServiceRequest(storage, STORE, id), missing);
      await assert.rejects(
        requests.listServiceRequests(STORE, { status: "new", cursor: id }),
        missing,
      );
      assert.equal(await requests.getServiceRequestPhotoKey(STORE, id, 0), null);
      assert.equal(await requests.getSentServiceRequest(STORE, id), null);
      assert.deepEqual(await requests.countServiceRequests(STORE), {
        new: 0,
        in_progress: 0,
        done: 0,
      });
      assert.equal((await requests.getServiceRequest(OTHER, id)).status, "new");
      assert.equal(storage.files.size, 1);
    });

    test("requests sent together each get a number, a request sent twice is kept once", async () => {
      const service = await offer("Service");
      const storage = bucket();
      const sent = await Promise.all(
        [1, 2, 3].map(() =>
          requests.createServiceRequest(storage, STORE, asking([service]), [JPEG], NOW),
        ),
      );
      assert.deepEqual(sent.map(({ number }) => number).sort(), [
        "A-2030-0001",
        "A-2030-0002",
        "A-2030-0003",
      ]);
      const again = asking([service]);
      const twins = await Promise.all(
        [1, 2].map(() => requests.createServiceRequest(storage, STORE, again, [JPEG], NOW)),
      );
      assert.equal(twins[0]?.id, twins[1]?.id);
      assert.equal(twins.filter(({ created }) => created).length, 1);
      assert.equal(storage.files.size, 4, "the second sending leaves no photo behind");
    });

    test("a request that cannot be kept leaves no photo behind", async () => {
      const service = await offer("Service");
      const storage = bucket(true);
      await assert.rejects(
        requests.createServiceRequest(storage, STORE, asking([service]), [JPEG, JPEG]),
        /storage down/,
      );
      assert.equal(storage.files.size, 0);
      const invalid = refused("SERVICE_REQUEST_PHOTO_INVALID");
      const html = new TextEncoder().encode("<html><script>alert(1)</script></html>");
      const send = (photos: Uint8Array[]) =>
        requests.createServiceRequest(storage, STORE, asking([service]), photos);
      await assert.rejects(send([html]), invalid);
      await assert.rejects(send(Array.from({ length: 7 }, () => JPEG)), invalid);
      const big = new Uint8Array(8 * 1024 * 1024 + 1);
      big.set(JPEG);
      await assert.rejects(send([big]), invalid);
      assert.equal((await requests.countServiceRequests(STORE)).new, 0);
    });

    test("a switched-off service and a day that is over are refused", async () => {
      const off = await offer("Off", STORE, false);
      const on = await offer("On");
      const send = (input: ServiceRequestInput) =>
        requests.createServiceRequest(bucket(), STORE, input, [], NOW);
      await assert.rejects(send(asking([on, off])), refused("SERVICE_UNAVAILABLE"));
      await assert.rejects(
        send(asking([on], { urgency: "date", wishedDate: "2030-05-31" })),
        refused("SERVICE_REQUEST_DATE_PAST"),
      );
      await send(asking([on], { urgency: "date", wishedDate: "2030-06-01" }));
    });

    test("a request is worked on, noted, and deleted with its photos", async () => {
      const service = await offer("Service");
      const storage = bucket();
      const { id } = await requests.createServiceRequest(storage, STORE, asking([service]), [
        JPEG,
        JPEG,
      ]);
      for (const key of storage.files.keys()) {
        assert.ok(key.startsWith(`${STORE}/service-requests/${id}/`));
        assert.ok(isPrivateImageKey(key));
      }
      await requests.setServiceRequestStatus(STORE, id, "in_progress");
      await requests.setServiceRequestNote(STORE, id, "Called back");
      await offered.deleteService(STORE, service);
      const request = await requests.getServiceRequest(STORE, id);
      assert.deepEqual(
        [request.status, request.note, request.photoCount, request.services, request.email],
        ["in_progress", "Called back", 2, ["Service"], null],
      );
      const broken = { delete: async () => Promise.reject(new Error("storage down")) };
      await assert.rejects(requests.deleteServiceRequest(broken, STORE, id), /storage down/);
      assert.equal((await requests.countServiceRequests(STORE)).in_progress, 1);
      await requests.deleteServiceRequest(storage, STORE, id);
      assert.equal(storage.files.size, 0);
      assert.equal((await requests.countServiceRequests(STORE)).in_progress, 0);
    });

    test("a done request is deleted with its photos six months later, unless it is worked on again", async () => {
      const service = await offer("Service");
      const storage = bucket();
      const send = async (storeId = STORE, services = [service]) =>
        (await requests.createServiceRequest(storage, storeId, asking(services), [JPEG], NOW)).id;
      const doneAt = (id: string, date: Date) =>
        louezDb.db
          .update(louezDb.serviceRequests)
          .set({ doneAt: date })
          .where(eq(louezDb.serviceRequests.id, id));
      const left = async () =>
        (await louezDb.db.select({ id: louezDb.serviceRequests.id }).from(louezDb.serviceRequests))
          .map(({ id }) => id)
          .sort();
      const due = new Date("2030-02-28T09:00:00Z");
      const now = new Date("2030-08-31T09:00:00Z");

      const [old, otherStores, recent, reopened, waiting] = [
        await send(),
        await send(OTHER, [await offer("Other", OTHER)]),
        await send(),
        await send(),
        await send(),
      ];
      for (const id of [old, recent, reopened]) {
        await requests.setServiceRequestStatus(STORE, id, "done");
      }
      await requests.setServiceRequestStatus(OTHER, otherStores, "done");
      for (const id of [old, otherStores, reopened]) await doneAt(id, due);
      await doneAt(recent, new Date("2030-02-28T09:00:01Z"));
      // Neither saying it again nor a note moves the day; working on it again does.
      await requests.setServiceRequestStatus(STORE, old, "done");
      await requests.setServiceRequestNote(STORE, old, "Paid");
      await requests.setServiceRequestStatus(STORE, reopened, "in_progress");

      assert.deepEqual(await requests.purgeDoneServiceRequests(storage, { now }), {
        deleted: 2,
        failed: 0,
      });
      assert.deepEqual(await left(), [recent, reopened, waiting].sort());
      assert.equal(storage.files.size, 3);

      // Done again, its six months start again.
      await requests.setServiceRequestStatus(STORE, reopened, "done");
      const [again] = await louezDb.db
        .select({ doneAt: louezDb.serviceRequests.doneAt })
        .from(louezDb.serviceRequests)
        .where(eq(louezDb.serviceRequests.id, reopened));
      assert.ok(again?.doneAt);
      assert.notEqual(again.doneAt.getTime(), due.getTime());
    });

    test("a photo that cannot be deleted keeps its request for the next run, and holds no other back", async () => {
      const service = await offer("Service");
      const storage = bucket();
      const ids: string[] = [];
      for (let index = 0; index < 3; index += 1) {
        const { id } = await requests.createServiceRequest(storage, STORE, asking([service]), [
          JPEG,
          JPEG,
        ]);
        await requests.setServiceRequestStatus(STORE, id, "done");
        ids.push(id);
      }
      const [stuck] = ids;
      await louezDb.db
        .update(louezDb.serviceRequests)
        .set({ doneAt: NOW, updatedAt: new Date("2030-06-02T09:00:00Z") });
      await louezDb.db
        .update(louezDb.serviceRequests)
        .set({ updatedAt: NOW })
        .where(eq(louezDb.serviceRequests.id, stuck ?? ""));
      const logged: unknown[] = [];
      let broken = true;
      const failing = {
        delete: async (key: string) => {
          if (broken && key.includes(`/${stuck}/`)) throw new Error("storage down");
          await storage.delete(key);
        },
      };
      const run = (limit: number, day: number) =>
        requests.purgeDoneServiceRequests(failing, {
          now: new Date(Date.UTC(2031, 0, day)),
          limit,
          log: { error: (event) => void logged.push(event) },
        });
      // One at a time: the one that fails goes behind the others.
      assert.deepEqual(await run(1, 1), { deleted: 0, failed: 1 });
      assert.deepEqual(await run(1, 2), { deleted: 1, failed: 0 });
      assert.deepEqual(await run(5, 3), { deleted: 1, failed: 1 });
      assert.equal(logged.length, 2);
      assert.equal((await requests.getServiceRequest(STORE, stuck ?? "")).photoCount, 2);
      broken = false;
      assert.deepEqual(await run(5, 4), { deleted: 1, failed: 0 });
      assert.equal(storage.files.size, 0);
    });

    test("the list goes on after the last request read", async () => {
      const service = await offer("Service");
      for (let index = 0; index < 51; index += 1) {
        await requests.createServiceRequest(bucket(), STORE, asking([service]), [], NOW);
      }
      const first = await requests.listServiceRequests(STORE, { status: "new" });
      assert.equal(first.items.length, 50);
      assert.ok(first.nextCursor);
      const rest = await requests.listServiceRequests(STORE, {
        status: "new",
        cursor: first.nextCursor,
      });
      assert.equal(rest.nextCursor, null);
      assert.equal(new Set([...first.items, ...rest.items].map(({ id }) => id)).size, 51);
    });
  },
);
