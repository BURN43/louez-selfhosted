/** From every sender together: what a store could answer in an hour, and far more. */
export const SERVICE_REQUESTS_PER_STORE = { windowMs: 60 * 60_000, max: 60 };

export const serviceRequestsLimitKey = (storeId: string) => `service-requests:${storeId}`;
