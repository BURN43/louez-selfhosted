---
type: added
---

## Connect your mailbox in the settings

Settings > Email delivery connects the mailbox your emails are sent from, without touching the server. Choose IONOS, STRATO, Gmail or Microsoft 365 and enter a sender name, the address and its password; any other provider takes its server and port too. Saving signs in once and says what is wrong if the provider refuses, and "Send me a test email" checks the whole way. The password is stored encrypted and never shown again.

Self-hosting: a complete set of `SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD` and `SMTP_FROM` keeps precedence, and the page is then read-only. The saved mailbox needs `INTEGRATION_ENCRYPTION_KEY`. Only public mail servers on ports 465, 587 and 2525 can be entered, always encrypted. On an instance with several stores, only its platform administrators see the page. Migration `0150` adds the table `instance_smtp` and two columns to `email_logs`. The image applies it at start-up.
