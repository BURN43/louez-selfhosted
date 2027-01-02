/** Long side of a sent photo: enough to see a crack in a wall, a tenth of the camera's file. */
const MAX_SIDE = 2000;

/**
 * A phone's photo made small enough to send over a mobile network. Drawing it
 * again also drops its metadata before it leaves the phone (the server does
 * so in any case). A file the browser cannot read is sent as it is, and the
 * server judges it.
 */
export const shrinkPhoto = async (file: File): Promise<File> => {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.85),
    );
    return blob ? new File([blob], "photo.jpg", { type: blob.type }) : file;
  } catch {
    return file;
  }
};
