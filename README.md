# Vaultex Host

[Publish a site](https://host.vaultex.me/#deploy) · [Manage your site](https://host.vaultex.me/#dashboard)

Publish a static site at **your-name.vaultex.me**. Each free workspace includes one public site, a choice of subdomain and up to 200 files totalling 5 MB after extraction. No email or payment is required.

## Publish

1. Choose **Deploy a site free**. Drop a folder, pick a ZIP or select individual files. Use a ZIP or the folder picker to preserve nested folders.
2. Name the project and edit **Free subdomain**. Pick an available name with 1–63 letters, digits or internal hyphens. Existing Vaultex services and common service names are reserved. The name is claimed when the upload begins.
3. Choose an HTML entry file. Review everything before selecting **Publish site**. Keep passwords, private documents and server configuration out of the upload.
4. Open the verified HTTPS link and share it. Use **Save key** to store your private workspace key in a password manager.

Use relative paths such as `./assets/style.css` or root paths such as `/assets/style.css` on your subdomain. Older path-based links work with relative paths. Static HTML, CSS, JavaScript, images and fonts run in a browser sandbox. Server code, storage-dependent apps, form submissions and service workers are unsupported.

## Manage your site

The browser remembers your private key. **Restore** opens the workspace on another device using that key. Anyone with it can manage or delete the site. There is no email recovery. **Forget this workspace** clears access on that browser only.

**Dashboard → Change address** adds a new public address while keeping the original link active. You can keep one additional address. Replacing it releases the previous additional name. Deleting the site removes the files and releases both names. Incomplete uploads are hidden and expire on a later upload after one hour.

## Hosting

GitHub Pages serves [host.vaultex.me](https://host.vaultex.me/). The `vaultex-host` Worker in `worker.mjs` stores hashed keys, site metadata and files in a dedicated D1 database bound as `DB`. It creates its tables at first use. The `vaultex-router` Worker in `router.mjs` handles the proxied wildcard route `*.vaultex.me/*` through a service binding named `HOST` pointing to the production hosting Worker. Only published files are available on these origins. The management API runs on the hosting Worker's own origin. Existing path-based links remain accessible.

Keep individual DNS records for other projects. Reserve each additional service name in `worker.mjs` before creating its DNS record. Update Workers separately from the GitHub Pages deployment. The health endpoint is `/api/health`. Cloudflare Free quotas apply. The previous Supabase service is disconnected and its accounts and uploads have not been migrated.

## Optional support

**Support Vaultex** is hidden until configured. In [payment.js](payment.js), enter a public `payee` and at least one of the following.

- `qrImage` — filename of a bank-issued merchant QR uploaded beside the page, such as `merchant.png`.
- `upiId` — a public UPI ID for copying or opening a UPI app.
- `paymentPage` — a public HTTPS checkout link. If set, it takes priority over the app link.

Use only public payment details. Verify your recipient details before publishing. Visitors choose the amount in their payment app or checkout page. Confirm receipts through the bank or provider. Vaultex does not collect PINs, verify payments or unlock paid features. Clear the settings to disable support.

## Test

With Node.js 24, run `node test/worker.test.mjs` and `node test/payment.test.mjs`. The tests use in-memory SQLite and simulated payment controls. All tests run offline.
