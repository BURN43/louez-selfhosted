import type { HomeReservation } from "./home-types";

/** "Trailer, 2 × Plate": what goes out or comes back, in one line. */
export const productNames = (items: HomeReservation["items"]) =>
  items
    .flatMap(({ product, productSnapshot, quantity = 1 }) => {
      const name = product?.name ?? productSnapshot?.name;
      return name ? [quantity > 1 ? `${quantity} × ${name}` : name] : [];
    })
    .join(", ");

export const firstPhoto = (items: HomeReservation["items"]) =>
  items.find((item) => item.product?.images?.[0])?.product?.images?.[0];

export const fullName = ({ firstName, lastName }: HomeReservation["customer"]) =>
  `${firstName} ${lastName}`.trim();
