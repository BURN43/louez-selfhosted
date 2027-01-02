import { connection } from "next/server";

import { getInstanceBrand } from "@/lib/instance-brand";

import { InstanceBrandProvider } from "./instance-brand-provider";

/** Hands the operator's brand to the dashboard and sign-in pages. */
export const InstanceBrandScope = async ({ children }: { children: React.ReactNode }) => {
  // Read at request time: the build has neither the instance's database nor its name.
  await connection();
  return <InstanceBrandProvider brand={await getInstanceBrand()}>{children}</InstanceBrandProvider>;
};
