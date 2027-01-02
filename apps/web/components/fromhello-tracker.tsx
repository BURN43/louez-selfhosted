import Script from "next/script";

import { env } from "@/env";

/**
 * fromHello's marketing script. Fetched with CORS, which its server allows, so the browser
 * hands its errors to error tracking instead of a bare "Script error.".
 */
export const FromHelloTracker = () =>
  env.NEXT_PUBLIC_FROMHELLO_KEY && env.NEXT_PUBLIC_FROMHELLO_API_URL ? (
    <Script
      src={`${env.NEXT_PUBLIC_FROMHELLO_API_URL.replace(/\/$/, "")}/api/t.js`}
      crossOrigin="anonymous"
      data-key={env.NEXT_PUBLIC_FROMHELLO_KEY}
      data-cookie-domain={env.NEXT_PUBLIC_FROMHELLO_COOKIE_DOMAIN || undefined}
      strategy="afterInteractive"
    />
  ) : null;
