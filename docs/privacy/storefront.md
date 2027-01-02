# Privacy and consent in the storefront

What the store needs to work loads at once. Everything else waits for the visitor:
nothing optional is kept on their device and no other server is contacted before they
agree, or tap for that one thing (§ 25 TDDDG, Art. 5(3) ePrivacy Directive). Not reviewed
by a lawyer.

## One list of services

`apps/web/lib/consent/services.ts` names every service with its provider, country,
category, how long it stays and when it is in use. The banner, the privacy page and what
loads all read it. To add one:

1. an entry in `CONSENT_SERVICES`, with `isActive` from `loadActiveServices`;
2. its purpose in `storefront.consent.services.<id>`, in every language;
3. `<ConsentGate service="<id>">` around what loads it, or `useConsent().isAllowed("<id>")`;
4. its origin in the CSP (`lib/util.security-headers.ts`).

Visitors who chose before are asked again, and the new service stays shut until they
answer. Raise `CONSENT_VERSION` when an existing service changes what it does with data.

| Category         | In it                                                                     |
| ---------------- | ------------------------------------------------------------------------- |
| Necessary        | the store itself, the choice, Stripe (once connected), the partner cookie |
| Statistics       | the visit's id; PostHog, OpenReplay and Umami when the instance sets them |
| External content | maps (OpenFreeMap), product videos (YouTube)                              |
| Marketing        | fromHello, when the instance sets it; the category is hidden without one  |

## The choice

- Kept in the visitor's browser only (`louez_consent:<store id>`): version, date, what was
  asked and what was accepted. It is asked again after twelve months.
- The server renders the same page for everyone, without the banner, so pages stay
  cacheable and a choice made earlier never flashes one.
- "Always load" on a map allows that service alone; the banner still asks for the rest.
- Withdrawing takes the service off the page and removes what it kept on our domain. A
  script that cannot be unloaded (`isScript`) reloads the page.
- `settings.cookieBanner`: `auto` (shown while a service needs consent; today the
  statistics always do), `always`, `off`. Off means locked, not free: an earlier consent
  no longer counts, and a map loads only on a tap.

The banner is the last element of the page and sticks to the bottom edge, so it takes its
own room at the page's end. It stands above a product's or the checkout's own bar.

## Where nobody is asked

- **The dashboard** has no `ConsentProvider`.
- **The widget** (`/embed`, in a frame on the store's own website) shows a date picker. It
  loads nothing that needs consent and shows no banner: that page belongs to the website
  around it. Without a provider everything optional stays shut there.
- A store opened by path on the dashboard's host (`/<slug>/…`) is not marked by the proxy:
  the root layout treats it as a dashboard page and loads the instance's trackers there.
  It is an address for previews; customers are sent to the store's own host.

## Kept on the device

| Key                                        | Where          | When                                    |
| ------------------------------------------ | -------------- | --------------------------------------- |
| `louez_cart:<store>`                       | localStorage   | the cart and its dates                  |
| `louez_consent:<store id>`                 | localStorage   | the choice                              |
| `louez:catalog-navigation:<store id>`      | sessionStorage | the filters, for the way back           |
| `louez:checkout:pending-reservation:…`     | localStorage   | the booking being paid for              |
| advisor conversation                       | localStorage   | once the customer writes to the advisor |
| sign-in and language cookies               | cookie         | the customer signs in or picks one      |
| `louez_partner` (90 days), `louez_channel` | cookie         | only on a partner's or marketplace link |
| `louez_visit:<store>`                      | sessionStorage | only with consent to statistics         |

`storefront-privacy.test.ts` fails when a file starts to use the device's storage, a map,
a frame or Stripe's script without being listed.

**Open question:** `louez_partner` credits a partner with a commission. It is set by the
proxy on the partner's link, before anyone could be asked, and listed as necessary.
Whether it needs consent is for a lawyer to say.

## Statistics

Without consent, `contexts/analytics-context.tsx` keeps a random visit id, the `?via=`
channel and the AI assistant in the page's memory; with it, in the tab. `/api/track`
stores the page, the kind of device, the referring site (origin only) and those values.
The IP address only limits the rate, in memory for a minute, and is neither stored nor
logged.

- Without consent, a reload or the return from a payment page starts a new visit, so
  visits read a little higher than people.
- An event names its booking only when an AI assistant sent the visit, and then under an
  id of its own.

## Stripe

Checkout sends the customer to Stripe's own page. Stripe's script loads in one place: the
form of a deposit the customer came to pay. It is imported from `@stripe/stripe-js/pure`,
because the plain entry asks for the script on import.

## Other servers

Address search goes through our server to Google, which gets the text and not the
visitor's address. Google reviews show the picture copies the store holds. Fonts are
self-hosted. Images come from the instance's own storage (`S3_PUBLIC_URL`).

## The text

`/privacy` is in the footer of every store page. A store's own privacy text in its legal
notice (`hasOwnPrivacyText`) replaces the standard one; the list of services stays under
either. The standard text in `storefront.privacy` says only what the code does: change
both together.

Contact messages nobody would receive by mail (no address, or no mail server) are kept as
requests without a service and deleted six months after they are done.
