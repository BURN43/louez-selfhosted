import { z } from "zod";

import {
  emailDeliveryErrors,
  emailDeliveryWriteOutput,
  saveEmailDeliveryInput,
  sendTestEmailOutput,
} from "../../contracts/email-delivery";
import { consumeRateLimit } from "../../platform/rate-limit";
import { platformErrors } from "../../platform/errors";
import { requirePort, sessionStoreProcedure } from "./session-procedures";
import { settingsUpdated } from "./settings-context";

const WRITE = { domain: "settings", level: "write", role: "manage_settings" } as const;

/** Each try opens a connection to a server someone typed: a few are enough. */
const TRIES = { windowMs: 10 * 60_000, max: 12 };

async function countTry(userId: string) {
  const { allowed } = await consumeRateLimit(`email-delivery:${userId}`, TRIES);
  if (!allowed) throw emailDeliveryErrors.tooManyTries();
}

const save = sessionStoreProcedure("settings.saveEmailDelivery", WRITE)
  .input(saveEmailDeliveryInput)
  .output(emailDeliveryWriteOutput)
  .handler(async ({ context, input }) => {
    const port = requirePort(context.ports.emailDelivery);
    const { userId } = context.actor.credential;
    if (!port.isEditable(context.actor)) throw emailDeliveryErrors.notEditable();
    // The saved password goes to the server it was typed for, never to another one.
    if (input.password === "" && !(await port.keepsPassword(input))) {
      throw emailDeliveryErrors.passwordRequired();
    }
    await countTry(userId);
    const problem = await port.save(input, userId);
    if (problem) throw emailDeliveryErrors.refused(problem);
    settingsUpdated(context, "emailDelivery");
    return { ok: true as const };
  });

const remove = sessionStoreProcedure("settings.removeEmailDelivery", WRITE)
  .input(z.object({}))
  .output(emailDeliveryWriteOutput)
  .handler(async ({ context }) => {
    const port = requirePort(context.ports.emailDelivery);
    if (!port.isEditable(context.actor)) throw emailDeliveryErrors.notEditable();
    await port.remove();
    settingsUpdated(context, "emailDelivery");
    return { ok: true as const };
  });

const sendTest = sessionStoreProcedure("settings.sendTestEmail", WRITE)
  .input(z.object({}))
  .output(sendTestEmailOutput)
  .handler(async ({ context }) => {
    const port = requirePort(context.ports.emailDelivery);
    const to = context.actor.credential.email;
    if (!to) throw platformErrors.unauthenticated();
    await countTry(context.actor.credential.userId);
    const problem = await port.sendTest(to, context.actor.storeId);
    if (problem) throw emailDeliveryErrors.refused(problem);
    return { to };
  });

export const dashboardEmailDeliveryRouter = { save, remove, sendTest };
