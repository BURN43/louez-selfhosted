import nodemailer from "nodemailer";
import type { Transporter } from "nodemailer";

import { env } from "./env";
import { resolvePublicHost } from "./util.public-host";

/**
 * Where this instance sends its e-mail from. Two sources, never mixed:
 *
 * 1. the SMTP_* variables, when host, user, password and sender are all set.
 *    They win: whoever runs the server decides.
 * 2. otherwise what the dashboard saved (Settings > E-mail delivery), which
 *    the app hands over through `setStoredSmtpSource`.
 */
export interface SmtpConfig {
  host: string;
  port: number;
  /** TLS from the first byte (port 465); otherwise STARTTLS. */
  secure: boolean;
  user: string;
  password: string;
  /** `Name <address>` or an address. */
  from: string;
}

/** The ports mail providers take mail on. A typed host never reaches another one. */
export const SMTP_PORTS = [465, 587, 2525] as const;

const STORED_TTL_MS = 30_000;

function readSmtpSetting(value: string | undefined): string {
  // Compose files and some hosts inject empty strings for unset variables;
  // treat those as "not configured" rather than as real values.
  return (value ?? "").trim();
}

function toPort(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 587;
}

export function smtpFromEnv(): SmtpConfig | null {
  const host = readSmtpSetting(env.SMTP_HOST);
  const user = readSmtpSetting(env.SMTP_USER);
  const password = readSmtpSetting(env.SMTP_PASSWORD);
  const from = readSmtpSetting(env.SMTP_FROM);
  if (!host || !user || !password || !from) return null;
  return {
    host,
    user,
    password,
    from,
    port: toPort(env.SMTP_PORT),
    secure: String(env.SMTP_SECURE).toLowerCase() === "true",
  };
}

interface StoredSmtpState {
  load: (() => Promise<SmtpConfig | null>) | null;
  config: SmtpConfig | null;
  loadedAt: number;
  loading: Promise<SmtpConfig | null> | null;
}

// On globalThis: Next.js bundles this module more than once in one process
// (instrumentation, routes, pages), and all of them read the same settings.
const KEY = Symbol.for("louez.email.storedSmtp");
const shared = globalThis as typeof globalThis & { [KEY]?: StoredSmtpState };
const stored = (shared[KEY] ??= { load: null, config: null, loadedAt: 0, loading: null });

/** Reads the saved settings again; keeps the last known ones when the read fails. */
export function refreshStoredSmtp(): Promise<SmtpConfig | null> {
  if (!stored.load) return Promise.resolve(null);
  stored.loading ??= stored
    .load()
    .then((config) => {
      stored.config = config;
      return config;
    })
    .catch(() => stored.config)
    .finally(() => {
      stored.loadedAt = Date.now();
      stored.loading = null;
    });
  return stored.loading;
}

export function setStoredSmtpSource(load: () => Promise<SmtpConfig | null>) {
  stored.load = load;
}

const isStale = () => Date.now() - stored.loadedAt > STORED_TTL_MS;

/**
 * Whether an outgoing email transport is configured on this instance.
 *
 * Every email — auth OTP/magic links, reservation notifications, invites —
 * funnels through sendEmail, so this single check is the source of truth for
 * "can this instance send email at all". Mirrors the isSmsConfigured /
 * isPushConfigured convention in the web app. The saved settings are read at
 * startup; a change made by another app process shows within 30 seconds.
 */
export function isEmailConfigured(): boolean {
  if (smtpFromEnv()) return true;
  if (stored.load && isStale()) void refreshStoredSmtp();
  return stored.config !== null;
}

/** The transport in force, or null. `isTyped`: its host was typed in the dashboard. */
export async function currentSmtp(): Promise<{ config: SmtpConfig; isTyped: boolean } | null> {
  const fromEnv = smtpFromEnv();
  if (fromEnv) return { config: fromEnv, isTyped: false };
  const config = isStale() ? await refreshStoredSmtp() : stored.config;
  return config ? { config, isTyped: true } : null;
}

const TIMEOUTS = {
  // nodemailer takes no abort signal. These bound one email well below an
  // outbox sender's timeout (nodemailer's defaults: 2 and 10 minutes).
  connectionTimeout: 15_000,
  greetingTimeout: 15_000,
  socketTimeout: 45_000,
};

const transportOf = (config: SmtpConfig, overrides: object = {}): Transporter =>
  nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: { user: config.user, pass: config.password },
    ...TIMEOUTS,
    ...overrides,
  });

// Created lazily so importing this module never requires SMTP settings —
// instances without an email provider must still boot and run.
let envTransporter: Transporter | null = null;

/** A local mail catcher, on a developer's machine only. */
const isLocalCatcher = (host: string) =>
  process.env.NODE_ENV === "development" && (host === "127.0.0.1" || host === "localhost");

/**
 * The transport of settings typed in the dashboard. Its host could be anything,
 * so it must resolve to public addresses only, on a mail port, and always
 * encrypted: neither the server's own network nor the password is exposed.
 */
export async function typedTransport(config: SmtpConfig): Promise<Transporter> {
  if (isLocalCatcher(config.host)) return transportOf(config);
  if (!SMTP_PORTS.some((port) => port === config.port)) {
    throw Object.assign(new Error("Not a mail port."), { code: "EINTERNALHOST" });
  }
  const address = await resolvePublicHost(config.host);
  return transportOf(config, {
    host: address,
    requireTLS: !config.secure,
    tls: { servername: config.host },
  });
}

export async function transportFor(smtp: {
  config: SmtpConfig;
  isTyped: boolean;
}): Promise<Transporter> {
  if (smtp.isTyped) return typedTransport(smtp.config);
  envTransporter ??= transportOf(smtp.config);
  return envTransporter;
}

export type SmtpProblem = "auth" | "host" | "connection" | "tls" | "sender" | "unknown";

/** What to tell the person who typed the settings; never the server's own words. */
export function smtpProblemOf(error: unknown): SmtpProblem {
  const code = error instanceof Error && "code" in error ? String(error.code) : "";
  const message = error instanceof Error ? error.message : "";
  if (code === "EAUTH" || code === "ENOAUTH") return "auth";
  if (["EDNS", "ENOTFOUND", "EAI_AGAIN", "ENODATA", "EINTERNALHOST"].includes(code)) return "host";
  if (code === "EENVELOPE") return "sender";
  if (code === "ETLS" || /certificate|ssl|tls|wrong version/i.test(message)) return "tls";
  if (["ECONNECTION", "ETIMEDOUT", "ESOCKET", "ECONNREFUSED", "ECONNRESET"].includes(code)) {
    return "connection";
  }
  return "unknown";
}

/** Signs in to the server without sending anything; throws what nodemailer does. */
export async function verifySmtp(config: SmtpConfig): Promise<void> {
  const transport = await typedTransport(config);
  try {
    await transport.verify();
  } finally {
    transport.close();
  }
}
