"use client";

import { useState } from "react";

import { useTranslations } from "next-intl";

import {
  Button,
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
  Switch,
} from "@louez/ui";

import { useConsent } from "@/contexts/consent-context";
import {
  CONSENT_CATEGORIES,
  getConsentService,
  type OptionalConsentCategory,
} from "@/lib/consent/services";

import { ConsentServiceList } from "./consent-service-list";

/** The choice per category: a sheet from the bottom on phones, its buttons always in sight. */
export const ConsentSettings = ({ storeName }: { storeName: string }) => {
  const t = useTranslations("storefront.consent");
  const { services, isAllowed, choose, isSettingsOpen, setSettingsOpen } = useConsent();
  const [draft, setDraft] = useState<Partial<Record<OptionalConsentCategory, boolean>>>({});

  const setOpen = (isOpen: boolean) => {
    setDraft({});
    setSettingsOpen(isOpen);
  };
  const save = (choice: typeof draft) => {
    choose(choice);
    setOpen(false);
  };

  return (
    <Dialog open={isSettingsOpen} onOpenChange={setOpen}>
      <DialogPopup pinFooter className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("settings")}</DialogTitle>
          <DialogDescription>{t("settingsText")}</DialogDescription>
        </DialogHeader>
        <DialogPanel className="flex flex-col">
          {CONSENT_CATEGORIES.map((category) => {
            const own = services.filter((id) => getConsentService(id).category === category);
            if (own.length === 0) return null;
            const id = `consent-${category}`;
            return (
              <section
                key={category}
                aria-labelledby={id}
                className="flex flex-col gap-s border-t border-border py-l first:border-t-0"
              >
                <div className="flex min-h-11 items-center justify-between gap-l">
                  <label
                    id={id}
                    htmlFor={category === "necessary" ? undefined : `${id}-switch`}
                    className="min-w-0 text-body-l font-semibold"
                  >
                    {t(`categories.${category}.name`)}
                  </label>
                  {category === "necessary" ? (
                    <span className="text-end text-body-m text-muted-foreground">
                      {t("alwaysOn")}
                    </span>
                  ) : (
                    <Switch
                      id={`${id}-switch`}
                      aria-describedby={`${id}-text`}
                      checked={draft[category] ?? own.every(isAllowed)}
                      onCheckedChange={(checked) => setDraft({ ...draft, [category]: checked })}
                    />
                  )}
                </div>
                <p id={`${id}-text`} className="text-body-m text-muted-foreground">
                  {t(`categories.${category}.text`)}
                </p>
                <details>
                  <summary className="flex min-h-11 cursor-pointer items-center text-body-m font-medium underline underline-offset-4">
                    {t("details", { count: own.length })}
                  </summary>
                  <div className="pt-s">
                    <ConsentServiceList services={own} storeName={storeName} />
                  </div>
                </details>
              </section>
            );
          })}
        </DialogPanel>
        <DialogFooter>
          <div className="grid w-full grid-cols-2 gap-m sm:grid-cols-3 **:data-[slot=button]:h-auto **:data-[slot=button]:min-h-11 **:data-[slot=button]:min-w-0 **:data-[slot=button]:px-m **:data-[slot=button]:whitespace-normal">
            <Button className="max-sm:col-span-2" onClick={() => save(draft)}>
              {t("save")}
            </Button>
            <Button
              variant="outline"
              onClick={() => save({ statistics: false, external: false, marketing: false })}
            >
              {t("necessaryOnly")}
            </Button>
            <Button
              variant="outline"
              onClick={() => save({ statistics: true, external: true, marketing: true })}
            >
              {t("acceptAll")}
            </Button>
          </div>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
};
