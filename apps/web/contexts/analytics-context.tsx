"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { classifyAiReferral, type AiAssistant } from "@louez/api/contracts/ai-visibility";
import type { VisitSource } from "@louez/api/contracts/visibility";

import { readVisitSource } from "@/lib/visibility/util.visit-source";

/** Storefront pages the funnel distinguishes. */
export type PageType =
  | "home"
  | "catalog"
  | "product"
  | "cart"
  | "checkout"
  | "confirmation"
  | "account"
  | "rental";
type DeviceType = "mobile" | "tablet" | "desktop";
type SalesChannel = "marketplace";
export type AnalyticsEventType =
  | "product_view"
  | "add_to_cart"
  | "remove_from_cart"
  | "update_quantity"
  | "checkout_started"
  | "checkout_step_viewed"
  | "checkout_submit_failed"
  | "checkout_completed"
  | "checkout_abandoned"
  | "payment_initiated"
  | "payment_completed"
  | "payment_failed"
  | "login_requested"
  | "login_completed";

interface PageViewData {
  page: PageType;
  productId?: string;
  categoryId?: string;
}

interface EventData {
  eventType: AnalyticsEventType;
  metadata?: Record<string, unknown>;
  /** A booking, kept only when an AI assistant sent the visit: the store counts those. */
  reservationId?: string;
}

interface AnalyticsContextValue {
  trackPageView: (data: PageViewData) => void;
  trackEvent: (data: EventData) => void;
}

interface Visit {
  /** Random, and never tied to a booking or a customer. */
  id: string;
  device: DeviceType;
  /** The channel of the link the visit came in by (`?via=`), kept for the whole visit. */
  source: VisitSource | null;
  /** The AI assistant whose answer the visit came from, kept for the whole visit. */
  aiAssistant: AiAssistant | null;
}

const AnalyticsContext = createContext<AnalyticsContextValue | undefined>(undefined);

const TRACK_ENDPOINT = "/api/track";

const NOOP_ANALYTICS: AnalyticsContextValue = {
  trackPageView: () => {},
  trackEvent: () => {},
};

const getDeviceType = (): DeviceType => {
  const userAgent = navigator.userAgent.toLowerCase();
  if (/(tablet|ipad|playbook|silk)|(android(?!.*mobi))/i.test(userAgent)) {
    return "tablet";
  }
  if (/mobile|android|iphone|ipod|blackberry|opera mini|iemobile/i.test(userAgent)) {
    return "mobile";
  }
  return "desktop";
};

/**
 * `crypto.randomUUID` only exists in secure contexts: a storefront served over
 * plain HTTP (self-hosted on a LAN, a local preview) must not crash on it.
 * `getRandomValues` does exist there, and `/api/track` only accepts a UUID.
 */
const createVisitId = (): string => {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40; // version 4
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // RFC 4122 variant
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};

/**
 * The visit, in the page's memory only: it lasts as long as the visitor moves
 * around the store and is gone with a reload or the tab. Nothing is written to
 * the device, so the statistics need no consent (docs/privacy/storefront.md).
 */
let currentVisit: Visit | null = null;

/**
 * Read on the visit's first page: its link's channel (`?via=`, set by the
 * dashboard's share tools) and the AI assistant that sent it, from the
 * referrer or the cited link's `utm_source` (ChatGPT adds one).
 */
const getCurrentVisit = (): Visit =>
  (currentVisit ??= {
    id: createVisitId(),
    device: getDeviceType(),
    source: readVisitSource(window.location.search),
    aiAssistant: classifyAiReferral({
      referrer: document.referrer,
      utmSource: new URLSearchParams(window.location.search).get("utm_source"),
    }),
  });

/** The site the visitor came from, without the page: its address can say who they are. */
const getReferrerOrigin = (): string | undefined => {
  try {
    return new URL(document.referrer).origin;
  } catch {
    return undefined;
  }
};

/**
 * Fire-and-forget delivery: `sendBeacon` survives navigation and unload;
 * the fetch fallback keeps `keepalive` for the same reason. Analytics never
 * throws into the page.
 */
const sendTrackingBeacon = (payload: Record<string, unknown>): void => {
  const body = JSON.stringify(payload);

  if (typeof navigator.sendBeacon === "function") {
    navigator.sendBeacon(TRACK_ENDPOINT, new Blob([body], { type: "application/json" }));
    return;
  }

  fetch(TRACK_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    keepalive: true,
  }).catch(() => {});
};

interface AnalyticsProviderProps {
  children: ReactNode;
  storeSlug: string;
  channel?: SalesChannel;
  enabled?: boolean;
}

export const AnalyticsProvider = ({
  children,
  storeSlug,
  channel,
  enabled = true,
}: AnalyticsProviderProps) => {
  // Known only in the browser: read once after mount so server and first
  // client render agree on "no visit yet".
  const [visit, setVisit] = useState<Visit | null>(null);

  useEffect(() => setVisit(getCurrentVisit()), []);

  const trackPageView = useCallback(
    (data: PageViewData) => {
      if (!enabled || !visit) return;

      sendTrackingBeacon({
        type: "page_view",
        storeSlug,
        sessionId: visit.id,
        page: data.page,
        productId: data.productId,
        categoryId: data.categoryId,
        referrer: getReferrerOrigin(),
        device: visit.device,
        source: visit.source ?? undefined,
        aiAssistant: visit.aiAssistant ?? undefined,
      });
    },
    [enabled, visit, storeSlug],
  );

  const trackEvent = useCallback(
    ({ eventType, metadata, reservationId }: EventData) => {
      if (!enabled || !visit) return;

      const namesBooking = Boolean(reservationId && visit.aiAssistant);
      sendTrackingBeacon({
        type: "event",
        storeSlug,
        // Under the visit's id, a booking would tell whose visit it was.
        sessionId: namesBooking ? createVisitId() : visit.id,
        eventType,
        metadata: {
          ...metadata,
          ...(namesBooking && { reservationId }),
          ...(channel && { channel }),
          ...(visit.source && { source: visit.source }),
          ...(visit.aiAssistant && { aiAssistant: visit.aiAssistant }),
        },
      });
    },
    [channel, enabled, visit, storeSlug],
  );

  const value = useMemo<AnalyticsContextValue>(
    () => ({ trackPageView, trackEvent }),
    [trackPageView, trackEvent],
  );

  return <AnalyticsContext.Provider value={value}>{children}</AnalyticsContext.Provider>;
};

/** No-op outside the storefront tree (dashboard previews) rather than a throw. */
export const useAnalytics = (): AnalyticsContextValue =>
  useContext(AnalyticsContext) ?? NOOP_ANALYTICS;
