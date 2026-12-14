# Vaultex Host

[Open Vaultex Host](https://host.vaultex.me/)

Vaultex Host turns a folder of HTML, CSS and JavaScript into a shareable website. The dashboard lets you manage published projects from a browser.

## Publish a static site

1. Put `index.html` at the top of your site folder. Keep images, stylesheets and scripts in the relative paths your HTML uses.
2. Sign in and choose **Deploy a site free**.
3. Select the site folder and choose an available address.
4. Open the published link and check that your images and styles load before sharing it.

## Project structure

| File | Purpose |
| --- | --- |
| `index.html` | Landing page, upload form and dashboard layout |
| `style.css` | Page layout and visual styles |
| `script.js` | Supabase client, session handling, file paths and project links |

## Development

Serve this folder with a local static web server to preview the interface. The frontend runs on GitHub Pages and uses Supabase for backend services. For an independent deployment, configure your own Supabase project and access policies before testing uploads.
