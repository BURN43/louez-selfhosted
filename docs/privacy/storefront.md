# Privacy in the storefront

The store shows no consent banner because nothing in it needs consent: nothing is
written to or read from the visitor's device beyond what the customer asked for
(§ 25 (2) TDDDG, Art. 5(3) ePrivacy Directive), and no other server is contacted before
the visitor taps for it. `apps/web/lib/storefront/storefront-privacy.test.ts` fails when
a file adds one of the two. Not reviewed by a lawyer.

## Kept on the device

| Key                                        | Where          | Why                                     |
| ------------------------------------------ | -------------- | --------------------------------------- |
| `louez_cart:<store>`                       | localStorage   | the cart and its dates                  |
| `louez:catalog-navigation:<store>`         | sessionStorage | the filters, for the way back           |
| pending checkout                           | localStorage   | the booking being paid for              |
| advisor conversation                       | localStorage   | once the customer writes to the advisor |
| sign-in and language cookies               | cookie         | set when the customer signs in or picks |
| `louez_partner` (90 days), `louez_channel` | cookie         | only on a partner's or marketplace link |

`louez_partner` credits a partner with a commission. Whether it needs consent depends on
the store's arrangement with its partners; a store without partners never sets it. The
privacy page names it only while the store has active partners.

## Statistics

`contexts/analytics-context.tsx` keeps a random visit id, the `?via=` channel and the AI
assistant in the page's memory. `/api/track` stores the page, the kind of device, the
referring site (origin only) and those values. The IP address only limits the rate, in
memory for a minute, and is neither stored nor logged.

- A reload, a new tab or the return from a payment page starts a new visit, so visits
  read a little higher than people.
- An event names its booking only when an AI assistant sent the visit, and then under an
  id of its own.

## Other servers

| What               | How                                                                     |
| ------------------ | ----------------------------------------------------------------------- |
| Maps (OpenFreeMap) | `MapOnTap` / `MapPlaceholder`: address, route link, notice, "Load map"  |
| Product video      | a link to YouTube, nothing embedded                                     |
| Address search     | our server asks Google; Google gets the text, not the visitor's address |
| Google reviews     | only the picture copies the store holds                                 |
| Fonts              | self-hosted                                                             |
| Stripe             | its checkout page, and its form on the page of a deposit                |
| Images             | the instance's own storage (`S3_PUBLIC_URL`)                            |

PostHog, OpenReplay and the marketing trackers only load when whoever runs the instance
sets their keys. Whoever does has to check consent and the privacy text again.

## The text

`/privacy` is in the footer of every store page. A store's own privacy text in its legal
notice (`hasOwnPrivacyText`) replaces the standard one. The standard text in
`storefront.privacy` says only what the code does: change both together.

Contact messages nobody would receive by mail (no address, or no mail server) are kept as
requests without a service and deleted six months after they are done.
