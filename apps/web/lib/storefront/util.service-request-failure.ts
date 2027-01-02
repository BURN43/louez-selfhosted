/** Why a request was not taken: keys of `storefront.services.errors`. */
export const SERVICE_REQUEST_FAILURES = [
  "invalidData",
  "serviceUnavailable",
  "dateInPast",
  "photoType",
  "rateLimited",
  "tooLarge",
  "generic",
] as const;
export type ServiceRequestFailureCode = (typeof SERVICE_REQUEST_FAILURES)[number];

export const isServiceRequestFailure = (code: unknown): code is ServiceRequestFailureCode =>
  SERVICE_REQUEST_FAILURES.some((known) => known === code);
