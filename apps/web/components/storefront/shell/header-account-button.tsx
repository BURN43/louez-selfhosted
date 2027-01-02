"use client";

import { CalendarDaysIcon, UserIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { Menu, MenuTrigger, MenuPopup, MenuItem, MenuSeparator } from "@louez/ui";
import { HEADER_ICON_CLASS_NAME } from "@/components/storefront/shell/header.constants";
import { LogoutButton } from "@/components/storefront/logout-button";
import { StorefrontLink } from "@/components/storefront/ui/storefront-link";

interface HeaderAccountButtonProps {
  initials?: string | null;
  customer?: { firstName: string; lastName: string; email: string } | null;
  prefetch?: boolean;
}

export const HeaderAccountButton = ({ initials, customer, prefetch }: HeaderAccountButtonProps) => {
  const t = useTranslations("storefront");

  if (!customer)
    return (
      <StorefrontLink
        href="/account/login"
        prefetch={prefetch}
        aria-label={t("header.signIn")}
        className={HEADER_ICON_CLASS_NAME}
      >
        <UserIcon aria-hidden className="size-5.5" />
      </StorefrontLink>
    );

  return (
    <Menu>
      <MenuTrigger aria-label={t("header.myAccount")} className={HEADER_ICON_CLASS_NAME}>
        {initials ? (
          <span className="flex size-8 items-center justify-center corner-s bg-foreground text-body-s font-heavy text-background">
            {initials}
          </span>
        ) : (
          <UserIcon aria-hidden className="size-5.5" />
        )}
      </MenuTrigger>
      <MenuPopup align="end" sideOffset={8} className="w-72 max-w-[calc(100vw-2rem)]">
        <div className="px-l py-l">
          <p className="truncate text-body-m font-heavy">
            {`${customer.firstName} ${customer.lastName}`.trim()}
          </p>
          <p className="truncate text-body-m text-muted-foreground">{customer.email}</p>
        </div>
        <MenuSeparator />
        <MenuItem
          className="min-h-11 px-l sm:min-h-11 [&>svg]:mx-zero"
          render={<StorefrontLink href="/account" prefetch={prefetch} />}
        >
          <CalendarDaysIcon aria-hidden />
          {t("account.myReservations")}
        </MenuItem>
        <MenuItem
          className="min-h-11 px-l sm:min-h-11 [&>svg]:mx-zero"
          render={<StorefrontLink href="/account/profile" prefetch={prefetch} />}
        >
          <UserIcon aria-hidden />
          {t("account.profile.title")}
        </MenuItem>
        <MenuSeparator />
        <LogoutButton menuItem />
      </MenuPopup>
    </Menu>
  );
};
