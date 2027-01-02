import {
  customerEmailErrors,
  customerEmailsWriteOutput,
  resetCustomerEmailInput,
  saveCustomerEmailInput,
  saveEmailDesignInput,
  sendSampleCustomerEmailInput,
  sendSampleCustomerEmailOutput,
} from "../../contracts/customer-emails";
import { platformErrors } from "../../platform/errors";
import { consumeRateLimit } from "../../platform/rate-limit";
import {
  resetCustomerEmail,
  saveCustomerEmail,
  saveEmailDesign,
} from "../../services/customer-emails";
import { toORPCError } from "../../utils/orpc-error";
import { requirePort, sessionStoreProcedure } from "./session-procedures";
import { settingsUpdated } from "./settings-context";

const WRITE = { domain: "settings", level: "write", role: "manage_settings" } as const;

const save = sessionStoreProcedure("settings.saveCustomerEmail", WRITE)
  .input(saveCustomerEmailInput)
  .output(customerEmailsWriteOutput)
  .handler(async ({ context, input }) => {
    try {
      await saveCustomerEmail(context.actor.storeId, input);
    } catch (error) {
      throw toORPCError(error);
    }
    settingsUpdated(context, "notifications");
    return { ok: true as const };
  });

const reset = sessionStoreProcedure("settings.resetCustomerEmail", WRITE)
  .input(resetCustomerEmailInput)
  .output(customerEmailsWriteOutput)
  .handler(async ({ context, input }) => {
    try {
      await resetCustomerEmail(context.actor.storeId, input.template);
    } catch (error) {
      throw toORPCError(error);
    }
    settingsUpdated(context, "notifications");
    return { ok: true as const };
  });

const saveDesign = sessionStoreProcedure("settings.saveEmailDesign", WRITE)
  .input(saveEmailDesignInput)
  .output(customerEmailsWriteOutput)
  .handler(async ({ context, input }) => {
    try {
      await saveEmailDesign(context.actor.storeId, input);
    } catch (error) {
      throw toORPCError(error);
    }
    settingsUpdated(context, "notifications");
    return { ok: true as const };
  });

/** To the member's own address only: nobody else gets mail from a try. */
const sendSample = sessionStoreProcedure("settings.sendSampleCustomerEmail", WRITE)
  .input(sendSampleCustomerEmailInput)
  .output(sendSampleCustomerEmailOutput)
  .handler(async ({ context, input }) => {
    const port = requirePort(context.ports.customerEmails);
    const { email: to, userId } = context.actor.credential;
    if (!to) throw platformErrors.unauthenticated();
    const { allowed } = await consumeRateLimit(`sample-email:${userId}`, {
      windowMs: 10 * 60_000,
      max: 20,
    });
    if (!allowed) throw customerEmailErrors.tooManyTests();
    if (!(await port.sendSample(input, to, context.actor.storeId))) {
      throw customerEmailErrors.notSent();
    }
    return { to };
  });

export const dashboardCustomerEmailsRouter = { save, reset, saveDesign, sendSample };
