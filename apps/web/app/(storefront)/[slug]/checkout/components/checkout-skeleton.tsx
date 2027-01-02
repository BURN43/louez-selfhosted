import { Skeleton } from "@louez/ui";

const FieldSkeleton = () => (
  <div className="flex flex-col gap-m">
    <Skeleton className="h-5 w-20" />
    <Skeleton className="h-12 w-full" />
  </div>
);

/** Mirrors `CheckoutFormView` with the contact step, so nothing moves when it lands. */
export const CheckoutSkeleton = () => (
  <div className="flex flex-col gap-xl">
    <div className="flex min-h-11 items-center justify-between">
      <Skeleton className="h-5 w-20" />
      <Skeleton className="h-5 w-44" />
    </div>
    <Skeleton className="h-14 w-full lg:hidden" />
    <Skeleton className="h-1 w-full" />

    <div className="grid items-start gap-xxl lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-[calc(var(--space-xxl)*4/3)]">
      <div className="flex flex-col gap-xl">
        <div className="flex flex-col gap-xs">
          <Skeleton className="h-7 w-40" />
          <Skeleton className="h-6 w-56" />
        </div>
        <FieldSkeleton />
        <div className="grid gap-l sm:grid-cols-2">
          <FieldSkeleton />
          <FieldSkeleton />
        </div>
        <FieldSkeleton />
        <FieldSkeleton />
        <Skeleton className="h-13 w-full lg:ms-auto lg:w-40" />
      </div>

      <div className="hidden flex-col gap-xl p-xxl shadow-card lg:flex">
        <Skeleton className="h-6 w-32" />
        <Skeleton className="h-11 w-full" />
        {Array.from({ length: 2 }, (_, index) => (
          <div key={index} className="flex gap-l">
            <Skeleton className="size-14 shrink-0" />
            <div className="flex flex-1 flex-col gap-xs">
              <Skeleton className="h-5 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
            </div>
            <Skeleton className="h-5 w-14" />
          </div>
        ))}
        <div className="flex flex-col gap-m edge-t-s pt-l">
          <Skeleton className="h-5 w-full" />
          <Skeleton className="h-6 w-full" />
        </div>
      </div>
    </div>
  </div>
);
