import "server-only";

import { GetObjectCommand } from "@aws-sdk/client-s3";

import type { StoragePort } from "@louez/api";

import { env } from "@/env";

import { getPrivateImageFiles, getStorageClient } from "./files";

/** Where customers' photos are kept: in the bucket, without metadata, never made public. */
export const serviceRequestPhotos: Pick<StoragePort, "put" | "delete"> = {
  put: async (key, body, contentType) => {
    await getPrivateImageFiles().upload(key, body, { contentType });
  },
  delete: async (key) => {
    await getPrivateImageFiles().delete(key);
  },
};

export const readServiceRequestPhoto = async (key: string) => {
  const object = await getStorageClient().send(
    new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: key }),
  );
  return object.Body
    ? { body: object.Body.transformToWebStream(), contentType: object.ContentType }
    : null;
};
