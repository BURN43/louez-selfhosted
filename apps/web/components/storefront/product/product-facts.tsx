import type { ReactNode } from "react";

import { cn } from "@louez/utils";

interface ProductFact {
  label: string;
  value: ReactNode;
}

/** Short facts of a product, one per line between hairlines: label left, value right. */
export const ProductFacts = ({ facts, className }: { facts: ProductFact[]; className?: string }) =>
  facts.length > 0 ? (
    <dl className={cn("flex flex-col text-body-m", className)}>
      {facts.map((fact) => (
        <div key={fact.label} className="flex justify-between gap-l edge-b-s py-3">
          <dt className="text-muted-foreground">{fact.label}</dt>
          <dd className="text-end font-heavy">{fact.value}</dd>
        </div>
      ))}
    </dl>
  ) : null;
