# DoodleDeck

A Mac-inspired, browser-local drawing studio powered by Excalidraw. A full-window canvas, calm olive accents, floating tools, and no account required.

**Website:** https://doodledeck.pages.dev  
**Source:** https://github.com/oraclesoul/doodledeck

## Features

- Excalidraw editing: selection, rectangles, ellipses, diamonds, arrows, lines, freehand, text, images, frames, grouping, bindings, layers, undo/redo, alignment, snapping, search, command palette, and a personal shape library.
- Automatic browser-local drawing and image storage using IndexedDB; multiple named drawings with search and deletion.
- PNG and SVG export, editable `.excalidraw` backups, and native import through the canvas menu. Exported images include editable scene data.
- Zoom in/out (10%–3000%), reset to 100%, fit to content, pan, grid, light/dark themes, and focus mode.
- Hide toolbars with the eye button or `Ctrl/Cmd + \`; restore them with the persistent eye button or `Esc`. Zoom remains accessible in focus mode.
- Responsive desktop and touch layouts. Fonts are served from the same website, not a third-party CDN.

## Privacy and limitations

Artwork, attached images, and personal library items are saved in this browser, on this origin. No artwork is uploaded to a server, and there is no analytics, login, AI service, live collaboration, cloud sync, or hosted sharing. Excalidraw Plus functionality is not included. External links or browsing community libraries can open external sites. Live external embeds are disabled.

Cloudflare hosts the static app and receives ordinary website requests, not your drawings. Local development, preview deployments, and the production website each have separate browser storage. Browsers and devices do not share drawings. Avoid editing the same drawing in multiple tabs; simultaneous edits are not merged.

**Export editable backups regularly.** Clearing site data, using private browsing, browser eviction, or losing the device can erase local drawings. Autosave waits 350 ms after a change, then commits to IndexedDB; the header indicates when a commit finishes. Storage failures are surfaced rather than reported as successful saves. A tab-close warning protects pending changes where supported.

The drawing engine's established editing UI is retained and restyled rather than rewritten; DoodleDeck's surrounding app chrome is custom. This is an independent project, not an official Excalidraw product.

## Development

Requires Node.js 22.12+ and npm.

```sh
npm ci
npm run dev
npm test
npm run build
npm run preview
```

Open the URL printed by Vite. The production output is `dist/`.

## Deploy to Cloudflare Pages

```sh
npx wrangler login
npx wrangler pages project create doodledeck --production-branch main
npm run deploy
```

For Git-connected Cloudflare Pages builds, use `npm run build`, output directory `dist`, and Node.js 22. Drawing persistence is entirely client-side; no database binding or backend service is needed.

## Attribution

Drawing engine: [Excalidraw](https://github.com/excalidraw/excalidraw), MIT licensed. Icons: [Lucide](https://lucide.dev), ISC licensed. Unmodified bundled fonts retain their embedded upstream license metadata. See [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).

DoodleDeck's original code is MIT licensed; see [LICENSE](./LICENSE).
