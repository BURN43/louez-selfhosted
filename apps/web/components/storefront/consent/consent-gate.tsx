"use client";

import { type ReactNode, useState } from "react";

import { useConsent } from "@/contexts/consent-context";
import type { ConsentServiceId } from "@/lib/consent/services";

export interface ConsentGateState {
  isOpen: boolean;
  /** This once, until the page closes: the visitor asked for it where it says what happens. */
  openOnce: () => void;
  /** From now on; null where the store asks for no consent. */
  openAlways: (() => void) | null;
}

export const useConsentGate = (service: ConsentServiceId): ConsentGateState => {
  const { isAllowed, canChoose, allow } = useConsent();
  const [isOpenOnce, setIsOpenOnce] = useState(false);

  return {
    isOpen: isOpenOnce || isAllowed(service),
    openOnce: () => setIsOpenOnce(true),
    openAlways: canChoose ? () => allow(service) : null,
  };
};

interface ConsentGateProps {
  service: ConsentServiceId;
  /** What stands there until then. */
  fallback?: ReactNode | ((gate: ConsentGateState) => ReactNode);
  children: ReactNode;
}

/** Renders a service only while the visitor allows it. */
export const ConsentGate = ({ service, fallback = null, children }: ConsentGateProps) => {
  const gate = useConsentGate(service);
  if (gate.isOpen) return children;
  return typeof fallback === "function" ? fallback(gate) : fallback;
};
