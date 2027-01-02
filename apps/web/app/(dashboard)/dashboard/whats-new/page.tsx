import { redirect } from "next/navigation";

import { isSelfHosted } from "@/lib/hosting";
import { getCurrentStore } from "@/lib/store-context";

import { WhatsNewPageContent } from "./whats-new-page-content";

// TODO: Cache Components adoption. Refactor this route so this opt-out can be removed.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export default async function WhatsNewPage() {
  // Louez's product news: an instance its operator hosts does not carry them.
  if (isSelfHosted()) redirect("/dashboard");
  const store = await getCurrentStore();

  if (!store) {
    redirect("/onboarding");
  }

  return (
    <div className="mx-auto max-w-4xl">
      <WhatsNewPageContent />
    </div>
  );
}
