"use client";

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";

import type { CookieBannerMode } from "@louez/types";

import {
  type ConsentRecord,
  consentStorageKey,
  parseConsentRecord,
  removeServiceData,
  withConsentChoice,
} from "@/lib/consent/consent-record";
import {
  type ConsentServiceId,
  getConsentService,
  isOptionalService,
  type OptionalConsentCategory,
} from "@/lib/consent/services";

interface ConsentContextValue {
  /** False until the browser's stored choice was read. */
  isReady: boolean;
  /** The services in use in this store. */
  services: readonly ConsentServiceId[];
  /** False where nobody may be asked: the store turned it off, the widget, a preview. */
  canChoose: boolean;
  /** Something has not been answered yet: the banner shows. */
  needsChoice: boolean;
  isAllowed: (id: ConsentServiceId) => boolean;
  /** Allows one service from now on, and leaves every other answer alone. */
  allow: (id: ConsentServiceId) => void;
  /** Answers for every service; a category left out keeps its earlier answer. */
  choose: (choice: Partial<Record<OptionalConsentCategory, boolean>>) => void;
  isSettingsOpen: boolean;
  setSettingsOpen: (isOpen: boolean) => void;
}

/** Outside the store's own pages nothing optional may load, and nobody is asked. */
const LOCKED: ConsentContextValue = {
  isReady: true,
  services: [],
  canChoose: false,
  needsChoice: false,
  isAllowed: () => false,
  allow: () => {},
  choose: () => {},
  isSettingsOpen: false,
  setSettingsOpen: () => {},
};

const ConsentContext = createContext<ConsentContextValue>(LOCKED);

const CHANGE_EVENT = "louez:consent";
/** The choice in a browser that blocks its storage: it holds until the page closes. */
const unstored = new Map<string, string>();

const readRaw = (key: string): string | null => {
  try {
    return window.localStorage.getItem(key) ?? unstored.get(key) ?? null;
  } catch {
    return unstored.get(key) ?? null;
  }
};

const write = (key: string, record: ConsentRecord): void => {
  const raw = JSON.stringify(record);
  try {
    window.localStorage.setItem(key, raw);
  } catch {
    unstored.set(key, raw);
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
};

/** `storage`: a choice made or withdrawn in another tab counts here at once. */
const subscribe = (onChange: () => void): (() => void) => {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
};

interface ConsentProviderProps {
  storeId: string;
  mode: CookieBannerMode;
  services: readonly ConsentServiceId[];
  children: ReactNode;
}

/**
 * The visitor's choice, read in the browser only: the server renders the same
 * page for everyone, without the banner, so pages stay cacheable and a choice
 * made earlier never flashes one.
 */
export const ConsentProvider = ({ storeId, mode, services, children }: ConsentProviderProps) => {
  const key = consentStorageKey(storeId);
  const raw = useSyncExternalStore(
    subscribe,
    () => readRaw(key),
    () => undefined,
  );
  const [isSettingsOpen, setSettingsOpen] = useState(false);

  const isReady = raw !== undefined;
  const record = useMemo(() => parseConsentRecord(raw ?? null, new Date()), [raw]);
  const optional = useMemo(() => services.filter(isOptionalService), [services]);
  // Off means locked, not free: what needs consent then never loads on its own.
  const canChoose = mode !== "off" && (mode === "always" || optional.length > 0);

  const answer = useCallback(
    (offered: ConsentServiceId[], accepted: ConsentServiceId[]) => {
      const before = parseConsentRecord(readRaw(key), new Date());
      write(key, withConsentChoice(before, { offered, accepted, now: new Date() }));

      const refused = offered.filter((id) => !accepted.includes(id));
      removeServiceData(refused);
      if (refused.some((id) => before?.accepted.includes(id) && getConsentService(id).isScript)) {
        window.location.reload();
      }
    },
    [key],
  );

  const value = useMemo<ConsentContextValue>(() => {
    const isAccepted = (id: ConsentServiceId) => record?.accepted.includes(id) ?? false;
    return {
      isReady,
      services,
      canChoose,
      needsChoice:
        isReady && canChoose && (!record || optional.some((id) => !record.asked.includes(id))),
      isAllowed: (id) =>
        services.includes(id) && (!isOptionalService(id) || (canChoose && isAccepted(id))),
      allow: (id) => answer([id], [id]),
      choose: (choice) =>
        answer(
          optional,
          optional.filter(
            (id) =>
              choice[getConsentService(id).category as OptionalConsentCategory] ?? isAccepted(id),
          ),
        ),
      isSettingsOpen,
      setSettingsOpen,
    };
  }, [answer, canChoose, isReady, isSettingsOpen, optional, record, services]);

  return <ConsentContext.Provider value={value}>{children}</ConsentContext.Provider>;
};

export const useConsent = (): ConsentContextValue => useContext(ConsentContext);
