---
type: added
---

## Louez links its source code

The storefront's legal notice page, the sign-in and sign-up pages and the dashboard now link the source code of the running version, as the AGPL-3.0 licence requires. White-label storefronts keep the link.

Self-hosting: if you changed Louez, set `LOUEZ_SOURCE_URL` to the public address of your own source code. Without it, the link opens the original Louez repository, which is right only for an unmodified instance. It is read when the server runs, so the prebuilt image needs no rebuild.
