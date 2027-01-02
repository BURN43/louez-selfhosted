/** How many photos a product holds. */
export const MAX_PRODUCT_IMAGES = 5;

/** The photos with one moved to another place, the others keeping their order. */
export const moveProductImage = (images: string[], from: number, to: number): string[] => {
  const moved = images[from];
  if (moved === undefined || to < 0 || to >= images.length) return images;
  const next = images.filter((_, index) => index !== from);
  next.splice(to, 0, moved);
  return next;
};
