import type { ReactNode } from "react";

/**
 * The top of a phone page that stands on its own: the way back, what the page
 * is about, one action. It takes the dashboard header's place
 * (`data-phone-page`, app/styles/dashboard-phone.css) and sticks like it.
 */
export const PhonePageHeader = ({
  back,
  title,
  subtitle,
  action,
}: {
  back?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
}) => (
  <header
    data-phone-page
    className="sticky top-0 z-30 -mx-(--dashboard-gutter) -mt-(--dashboard-gutter) flex min-h-16 items-center gap-m edge-b-s border-border bg-background px-(--dashboard-gutter) py-s md:hidden"
  >
    {back}
    <div className="min-w-0 flex-1">
      <h1 className="text-body-xl leading-tight wrap-anywhere">{title}</h1>
      {subtitle ? (
        <p className="text-body-m leading-snug text-muted-foreground">{subtitle}</p>
      ) : null}
    </div>
    {action}
  </header>
);
