import { db } from "@louez/db";

/**
 * Whether anyone may create an account: always on a platform, and on a standalone
 * instance only until its first account exists. An invitation reopens the door for
 * its own e-mail address (databaseHooks.user.create).
 */
export async function isRegistrationOpen(): Promise<boolean> {
  if (process.env.LOUEZ_MODE === "platform") return true;
  const existingUser = await db.query.users.findFirst({ columns: { id: true } });
  return !existingUser;
}
