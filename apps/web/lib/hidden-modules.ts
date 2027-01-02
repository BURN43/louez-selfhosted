import { env } from "@/env";

import { isVoiceAgentConfigured } from "@/lib/ai/phone/eligibility";
import { isAIChatConfigured } from "@/lib/ai/provider";
import { isGooglePlacesConfigured } from "@/lib/google-places";
import { isSelfHosted } from "@/lib/hosting";
import { isSmsConfigured } from "@/lib/sms/client";

/** A dashboard module that needs an outside service to do anything. */
export type OptionalModule =
  | "aiAssistant"
  | "aiVoice"
  | "aiVisibility"
  | "sms"
  | "reviewBooster"
  | "marketplace"
  | "tulip";

/** Each module's service, as the module itself checks it. */
export const pickHiddenModules = (
  selfHosted: boolean,
  configured: Readonly<Record<OptionalModule, boolean>>,
): OptionalModule[] => {
  if (!selfHosted) return [];
  const modules: OptionalModule[] = [
    "aiAssistant",
    "aiVoice",
    "aiVisibility",
    "sms",
    "reviewBooster",
    "marketplace",
    "tulip",
  ];
  return modules.filter((module) => !configured[module]);
};

/**
 * The modules a self-hosted dashboard leaves out of its menus because their service has
 * no key here. Only the entries go: the pages and the store's data stay, and setting the
 * key brings the entry back. Louez Cloud hides none.
 */
export const getHiddenModules = (): OptionalModule[] => {
  const ai = isAIChatConfigured();
  return pickHiddenModules(isSelfHosted(), {
    aiAssistant: ai,
    aiVoice: isVoiceAgentConfigured(),
    aiVisibility: ai,
    sms: isSmsConfigured(),
    reviewBooster: isGooglePlacesConfigured(),
    marketplace: Boolean(env.MARKETPLACE_URL),
    tulip: Boolean(env.TULIP_API_KEY),
  });
};
