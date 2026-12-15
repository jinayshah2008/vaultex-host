# Vaultex Host

[Deploy a site](https://host.vaultex.me/#deploy) · [Open Vaultex Host](https://host.vaultex.me/)

Host one public static site per workspace. Upload up to 200 files totalling 5 MB after extraction. No email or payment is needed.

## Publish

1. Choose **Deploy a site free**. Drop a folder, pick a ZIP, or select individual files. For nested folders, use the folder picker or a ZIP.
2. Check the file list. The first page defaults to `index.html` or the only HTML file. Choose a different entry page if needed.
3. Confirm that every file can be public and select **Publish site**. Keep credentials, private documents and source configuration out of the folder.
4. Open the verified link and share it. Select **Save key** and store your private workspace key in a password manager.

Use relative URLs like `./assets/style.css` and `./about.html`. Each site has a path under `https://vaultex-host.jinays2008.workers.dev/s/`. Paths starting with `/` refer to the server root. Sites run in a browser sandbox. Static HTML, CSS, JavaScript, images and fonts are supported. Server code, storage-dependent apps, form submissions and service workers are unsupported.

## Manage your site

The browser remembers your private key. **Dashboard** lets you visit, copy the link or delete your own site. Deleting a site frees the slot. A new upload gets a new address. **Forget this workspace** only clears access on that browser.

To move to another browser, open the home page and choose **Restore**. Paste your private key. Anyone with that key can delete the site. There is no email recovery. Public links never include the key.

If an upload stops, check the dashboard. Discard an incomplete upload and try again. Incomplete uploads are never served and expire on a later upload after an hour.

## Hosting

GitHub Pages serves the dashboard at [host.vaultex.me](https://host.vaultex.me/). The separate Cloudflare Worker in `worker.mjs` uses a D1 database bound as `DB`. It initializes its schema on first use. The Worker stores only a hash of each workspace key and serves files from completed uploads. Quotas apply on the free tier. The legacy Supabase service is disconnected. Its accounts and uploads have not been migrated.

For a separate deployment, create a new Worker with a dedicated D1 binding, set `DASHBOARD` in `worker.mjs` and `API` in `script.js` to the two HTTPS origins, and deploy each separately. Keep uploaded content on a different origin from the dashboard. The Worker health endpoint is `/api/health`.

Run `node test/worker.test.mjs` on Node.js 24 for local tests using in-memory SQLite. The tests do not access production.
