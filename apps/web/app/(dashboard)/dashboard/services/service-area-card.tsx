"use client";

import { useState } from "react";

import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";

import { SERVICE_AREA_MAX } from "@louez/api/contracts/store-services";
import { Button, Input } from "@louez/ui";
import { Field, FieldControl, FieldDescription, FieldLabel } from "@louez/ui/components/field";

import { orpc } from "@/lib/orpc/react";

import { useServicesWrite } from "./use-services-write";

/** Where the store works: one line, shown with every service. */
export const ServiceAreaCard = ({ saved }: { saved: string | null }) => {
  const t = useTranslations("dashboard.services");
  const tCommon = useTranslations("common");
  const [area, setArea] = useState(saved ?? "");
  const save = useMutation(
    useServicesWrite(orpc.dashboard.storeServices.setArea.mutationOptions()),
  );

  return (
    <form
      className="corner-l edge-s bg-card p-xl"
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate({ serviceArea: area });
      }}
    >
      <Field>
        <FieldLabel>{t("area")}</FieldLabel>
        <div className="flex gap-m max-sm:flex-col">
          <FieldControl
            render={
              <Input
                value={area}
                maxLength={SERVICE_AREA_MAX}
                placeholder={t("areaPlaceholder")}
                onChange={(event) => setArea(event.target.value)}
              />
            }
          />
          <Button
            type="submit"
            variant="outline"
            className="max-sm:h-11"
            isPending={save.isPending}
            disabled={area.trim() === (saved ?? "")}
          >
            {tCommon("save")}
          </Button>
        </div>
        <FieldDescription>{t("areaHint")}</FieldDescription>
      </Field>
    </form>
  );
};
