import { Alert } from "@louez/ui";

import { StorefrontLink } from "@/components/storefront/ui/storefront-link";
import type { StoreAnnouncementLine } from "@/lib/utils/util.store-announcement";

interface AnnouncementBarProps {
  announcement: StoreAnnouncementLine;
}

const LINK_CLASS_NAME = "text-background underline underline-offset-4";

/**
 * One centred line above the header: a closure, a
 * promo code, an event. Linked when the store gave it an href; another
 * site opens in a new tab, a store page navigates in place.
 */
export const AnnouncementBar = ({
  announcement: { text, href, external },
}: AnnouncementBarProps) => (
  <Alert
    layout="banner"
    variant="primary"
    role={null}
    className="bg-foreground text-balance text-background"
  >
    {href === null ? (
      <p>{text}</p>
    ) : external ? (
      <a href={href} target="_blank" rel="noopener noreferrer" className={LINK_CLASS_NAME}>
        {text}
      </a>
    ) : (
      <StorefrontLink href={href} className={LINK_CLASS_NAME}>
        {text}
      </StorefrontLink>
    )}
  </Alert>
);
