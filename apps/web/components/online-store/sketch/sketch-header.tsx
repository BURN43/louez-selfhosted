import {
  ArrowLeftIcon,
  MenuIcon,
  PhoneIcon,
  SearchIcon,
  ShoppingBagIcon,
  UserIcon,
} from "lucide-react";

import { cn } from "@louez/utils";

import type { OnlineStoreDevice } from "../online-store.constants";
import { SketchBar } from "./sketch-bar";
import type { SketchPalette } from "./sketch-palette";

interface SketchHeaderProps {
  palette: SketchPalette;
  device: OnlineStoreDevice;
  name: string;
  logoUrl: string | null;
  /** The categories, as the header's links. */
  links: string[];
  /** A call button beside the cart, when the store asked for one and has a phone. */
  showPhone: boolean;
  /** A "back to the website" arrow before the logo, when the store has its own site. */
  websiteUrl: string | null;
}

/**
 * The store header at its real sizes: logo or name, the category links and
 * the icons on desktop; logo, cart and menu on a phone.
 */
export const SketchHeader = ({
  palette: p,
  device,
  name,
  logoUrl,
  links,
  showPhone,
  websiteUrl,
}: SketchHeaderProps) => {
  const phone = device === "phone";
  const icons = phone
    ? [ShoppingBagIcon, MenuIcon]
    : [SearchIcon, ...(showPhone ? [PhoneIcon] : []), UserIcon, ShoppingBagIcon];

  return (
    <div
      className={cn(
        "flex items-center transition-colors duration-300",
        phone ? "h-15 gap-l px-xl" : "h-21 gap-9 px-12",
        p.page,
      )}
      data-slot="sketch-header"
    >
      <div className="flex min-w-0 items-center gap-m">
        {websiteUrl && !phone ? <ArrowLeftIcon className="size-5" /> : null}
        {logoUrl ? (
          <img
            src={logoUrl}
            alt=""
            className={cn("h-auto object-contain", phone ? "max-h-10 w-24" : "max-h-14 w-33")}
          />
        ) : (
          <span
            className={cn(
              "storefront-sketch-heading line-clamp-2 leading-tight",
              phone ? "text-body-l" : "max-w-72 text-body-xl",
            )}
          >
            {name}
          </span>
        )}
      </div>
      {phone ? null : (
        <div className="flex shrink-0 items-center gap-7 text-body-m font-medium">
          {links.slice(0, 3).map((link) => (
            <span key={link}>{link}</span>
          ))}
          <SketchBar className={cn("h-3 w-16", p.ink)} />
        </div>
      )}
      <div className="ms-auto flex shrink-0 items-center">
        {icons.map((Icon, index) => (
          <span key={index} className="flex size-12 items-center justify-center">
            <Icon className="size-5.5" />
          </span>
        ))}
      </div>
    </div>
  );
};
