import type { ReactNode } from "react";

import { StoreLocationView } from "@/components/storefront/home/store-location-view";
import { StoreMapPanel } from "@/components/storefront/home/store-map-panel";
import type { StoreContactChannels } from "@/lib/storefront/util.store-contact";

interface StoreLocationProps {
  id?: string;
  name: string;
  address: string;
  /** Channels already resolved against the store's contact settings. */
  contact: Pick<StoreContactChannels, "phone" | "sms" | "whatsapp" | "email">;
  latitude: string | null;
  longitude: string | null;
  /** Opening status and terms, under the title. */
  practicalInfo?: ReactNode;
}

/** Where to pick up: address and the offered contact channels as tappable rows, the map next to them. */
export const StoreLocation = async ({
  id,
  name,
  address,
  contact,
  latitude,
  longitude,
  practicalInfo,
}: StoreLocationProps) => {
  return (
    <StoreLocationView
      id={id}
      address={address}
      contact={contact}
      practicalInfo={practicalInfo}
      map={
        <StoreMapPanel
          name={name}
          address={address}
          latitude={latitude}
          longitude={longitude}
          className="min-h-64 self-start sm:min-h-80 lg:min-h-96"
        />
      }
    />
  );
};
