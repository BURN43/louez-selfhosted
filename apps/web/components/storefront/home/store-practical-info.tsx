import type { ReactNode } from "react";

interface StorePracticalInfoProps {
  /** Opening status and Google rating. */
  badges?: ReactNode;
  /** What the store offers, one line each. */
  reassurance?: ReactNode;
}

/** What a visitor checks before coming: open now, rated how, on which terms. */
export const StorePracticalInfo = ({ badges, reassurance }: StorePracticalInfoProps) => (
  <div className="flex flex-col gap-l" data-slot="store-practical-info">
    {badges ? <div className="flex flex-wrap items-center gap-x-l gap-y-m">{badges}</div> : null}
    {reassurance}
  </div>
);
