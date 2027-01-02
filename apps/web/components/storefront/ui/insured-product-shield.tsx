"use client";

import { ShieldCheck } from "lucide-react";

import { HelpTip } from "@/components/storefront/ui/help-tip";
import { cn } from "@louez/utils";

interface InsuredProductShieldProps {
  /** Tooltip and accessible name, e.g. "Covered by breakage/theft coverage". */
  label: string;
  /** Green when the cover applies, muted when the product is only eligible. */
  applied?: boolean;
  className?: string;
}

/** Small shield next to a product name: this line is (or can be) insured. */
export const InsuredProductShield = ({
  label,
  applied = true,
  className,
}: InsuredProductShieldProps) => (
  <HelpTip
    className={cn(applied ? "text-success" : "text-muted-foreground", className)}
    icon={<ShieldCheck aria-hidden="true" className="size-4" />}
    label={label}
  >
    {label}
  </HelpTip>
);
