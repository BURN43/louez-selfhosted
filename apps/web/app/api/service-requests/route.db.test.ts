import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { after, before, beforeEach, describe, mock, test } from "node:test";

import { eq } from "drizzle-orm";

import { createTestDatabase, skipWithoutTestDatabase, type TestDatabase } from "@louez/db/testing";

import { closeNetworkForSuite } from "@/lib/testing/network-guard";

closeNetworkForSuite();

// What a visitor can send to a store: kept once, counted, and its photos
// readable by the members of that store alone.

const OWNER = "sreq_owner_000000001";
const STORE = "sreq_store_a_00000001";
const OTHER = "sreq_store_b_00000001";
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);

const files = new Map<string, Uint8Array>();
const told: string[] = [];
let signedInTo: string | null = null;
let louezDb: typeof import("@louez/db");

// tsx loads these packages as CommonJS, whose `export *` names ESM cannot see.
const require = createRequire(import.meta.url);
for (const name of ["@louez/types", "@louez/utils", "@louez/validations"]) {
  const namedExports: Record<string, unknown> = require(name);
  mock.module(name, { namedExports });
}
mock.module("next/server", {
  namedExports: {
    NextResponse: class extends Response {
      static json = (body: unknown, init?: ResponseInit) => Response.json(body, init);
    },
    after: (run: () => unknown) => void run(),
  },
});
mock.module("@/lib/storage/service-request-photos", {
  namedExports: {
    serviceRequestPhotos: {
      put: async (key: string, bytes: Uint8Array) => void files.set(key, bytes),
      delete: async (key: string) => void files.delete(key),
    },
    readServiceRequestPhoto: async (key: string) => ({
      body: files.get(key),
      contentType: "image/jpeg",
    }),
  },
});
mock.module("@/lib/storefront/get-store-by-slug", {
  namedExports: {
    getStoreBySlug: async (slug: string) =>
      louezDb.db.query.stores.findFirst({ where: eq(louezDb.stores.slug, slug) }),
  },
});
mock.module("@/lib/service-requests/notify", {
  namedExports: {
    notifyServiceRequest: async (storeId: string) => void told.push(storeId),
  },
});
mock.module("@/lib/customer-auth/rate-limit", {
  namedExports: {
    buildRateLimitKey: (...parts: string[]) => parts.join(":"),
    checkRateLimit: () => ({ allowed: true }),
  },
});
const mailed: string[] = [];
let sendsMail = false;
mock.module("@louez/email", { namedExports: { isEmailConfigured: () => sendsMail } });
mock.module("@/lib/email/send", {
  namedExports: {
    sendContactMessageEmail: async ({ to }: { to: string }) => void mailed.push(to),
  },
});
mock.module("@/lib/store-context", {
  namedExports: { getCurrentStore: async () => (signedInTo ? { id: signedInTo } : null) },
});

describe(
  "a request for an offer, as the storefront sends it (database)",
  {
    skip: skipWithoutTestDatabase(),
  },
  () => {
    let database: TestDatabase;
    let service: string;

    before(async () => {
      database = await createTestDatabase("web_service_requests");
      louezDb = await import("@louez/db");
      await louezDb.db.insert(louezDb.users).values({ id: OWNER, email: "owner@requests.test" });
      await louezDb.db.insert(louezDb.stores).values(
        [STORE, OTHER].map((id, index) => ({
          id,
          userId: OWNER,
          name: id,
          slug: `requests-${index}`,
          onboardingCompleted: true,
        })),
      );
      const { createService } = await import("@louez/api/services/store-services");
      ({ id: service } = await createService(STORE, {
        name: "Painting",
        description: null,
        points: [],
        icon: null,
        images: [],
        isActive: true,
      }));
    });
    beforeEach(async () => {
      files.clear();
      told.length = 0;
      mailed.length = 0;
      sendsMail = false;
      signedInTo = null;
      await louezDb.db.delete(louezDb.serviceRequests);
      await louezDb.db.delete(louezDb.apiRateLimits);
    });
    after(async () => {
      await louezDb?.db.$client.end();
      await database?.drop();
    });

    const send = async ({
      values = {},
      photos = [JPEG],
      website = "",
      store = "requests-0",
      headers = {},
    }: {
      values?: Record<string, unknown>;
      photos?: Uint8Array<ArrayBuffer>[];
      website?: string;
      store?: string;
      headers?: Record<string, string>;
    } = {}) => {
      const { POST } = await import("./route");
      const form = new FormData();
      form.set("store", store);
      form.set("website", website);
      form.set(
        "request",
        JSON.stringify({
          submissionKey: randomUUID(),
          serviceIds: [service],
          message: "Paint two rooms",
          urgency: "flexible",
          wishedDate: "",
          name: "Erika Beispiel",
          phone: "0100 000000",
          email: "",
          postalCode: "12345",
          city: "Musterstadt",
          street: "",
          ...values,
        }),
      );
      for (const photo of photos) form.append("photos", new File([photo], "photo.jpg"));
      const response = await POST(
        new Request("https://shop.test/api/service-requests", {
          method: "POST",
          body: form,
          headers: { "content-length": "1000", "x-real-ip": "192.0.2.1", ...headers },
        }),
      );
      return { status: response.status, body: (await response.json()) as Record<string, string> };
    };
    const kept = () =>
      louezDb.db
        .select()
        .from(louezDb.serviceRequests)
        .where(eq(louezDb.serviceRequests.storeId, STORE));

    test("it is kept with its photos, and the store is told once", async () => {
      const values = { submissionKey: randomUUID() };
      const first = await send({ values });
      const again = await send({ values });
      assert.equal(first.status, 200);
      assert.equal(again.body.id, first.body.id);
      assert.equal((await kept()).length, 1);
      assert.equal(files.size, 1);
      assert.deepEqual(told, [STORE]);
    });

    test("a bot that fills the hidden field is told it worked, and nothing is kept", async () => {
      assert.equal((await send({ website: "https://spam.test" })).status, 200);
      assert.equal((await kept()).length, 0);
      assert.equal(files.size, 0);
    });

    test("what the form would refuse is refused here too", async () => {
      const html = new TextEncoder().encode("<html></html>");
      assert.equal((await send({ values: { phone: "" } })).body.error, "invalidData");
      assert.equal((await send({ photos: Array(7).fill(JPEG) })).body.error, "invalidData");
      assert.equal((await send({ photos: [html] })).body.error, "photoType");
      assert.equal((await send({ store: "requests-1" })).body.error, "serviceUnavailable");
      assert.equal((await send({ store: "nobody" })).status, 404);
      assert.equal((await send({ headers: { "content-length": "99999999" } })).status, 413);
      assert.equal((await kept()).length, 0);
      assert.equal(files.size, 0);
    });

    test("a sender who goes on and on is stopped, another one is not", async () => {
      for (let index = 0; index < 10; index += 1) {
        assert.equal((await send({ photos: [] })).status, 200);
      }
      assert.equal((await send({ photos: [] })).status, 429);
      const other = await send({ photos: [], headers: { "x-real-ip": "192.0.2.2" } });
      assert.equal(other.status, 200);
    });

    test("a contact message is kept when nobody would get it by mail, and mailed otherwise", async () => {
      const { sendContactMessage } = await import("@/app/(storefront)/[slug]/contact/actions");
      const write = (email: string, website = "") =>
        sendContactMessage({
          storeSlug: "requests-0",
          values: {
            firstName: "Erika",
            lastName: "Beispiel",
            email,
            phone: "",
            message: "Is the trailer free on Friday?",
            website,
          },
        });

      // The store has no address; then it has one, but this instance sends no mail.
      assert.deepEqual(await write("a@example.test"), { ok: true });
      await louezDb.db
        .update(louezDb.stores)
        .set({ email: "store@example.test" })
        .where(eq(louezDb.stores.id, STORE));
      assert.deepEqual(await write("b@example.test"), { ok: true });
      assert.deepEqual(await write("c@example.test", "https://spam.test"), { ok: true });

      const messages = await kept();
      assert.deepEqual(messages.map(({ email }) => email).sort(), [
        "a@example.test",
        "b@example.test",
      ]);
      assert.equal(new Set(messages.map(({ number }) => number)).size, 2);
      assert.deepEqual(messages[0]?.services, []);
      assert.equal(messages[0]?.name, "Erika Beispiel");
      assert.deepEqual(told, [STORE, STORE]);
      assert.deepEqual(mailed, []);

      sendsMail = true;
      assert.deepEqual(await write("d@example.test"), { ok: true });
      assert.deepEqual(mailed, ["store@example.test"]);
      assert.equal((await kept()).length, 2);
    });

    test("a photo opens for the store's members only", async () => {
      const { body } = await send();
      const { GET } = await import("./[id]/photos/[index]/route");
      const open = (index = "0") =>
        GET(new Request("https://shop.test"), {
          params: Promise.resolve({ id: String(body.id), index }),
        });
      assert.equal((await open()).status, 401);
      signedInTo = OTHER;
      assert.equal((await open()).status, 404);
      signedInTo = STORE;
      const shown = await open();
      assert.equal(shown.status, 200);
      assert.match(shown.headers.get("cache-control") ?? "", /private, no-store/);
      assert.equal((await open("1")).status, 404);
      assert.equal((await open("-1")).status, 404);
    });
  },
);
