# Living UI

Living UI is a gallery of interactive web experiments. Run `npm ci` and `npm run dev` to start the app and the Studio API locally.

## Design Studio

Open **Add your next design** to edit the starter project. Add JavaScript, JSX, TypeScript, TSX, CSS, or JSON files using relative paths, then choose the script that starts the design. The preview document provides a `<div id="app"></div>` mount point. Import styles and other project files from your code.

Use `package.json` to declare up to 12 public, browser-compatible npm dependencies pinned to exact versions. For example:

```json
{
  "dependencies": {
    "react": "19.0.0",
    "react-dom": "19.0.0"
  }
}
```

The compiler resolves imported packages through esm.sh and bundles them with the project. Package scripts and Node APIs are unavailable. The isolated preview supports inline, data URL, and blob artwork without external network resources or access to the gallery DOM, cookies, or storage.

**Save & preview** compiles the current draft for this tab. Draft files and card details are saved in this browser. **Save & submit** builds a fresh bundle, loads it in a separate Chromium session, checks for visible content, and clicks the first visible button or the chosen selector. If there is no button, the smoke test clicks the center of the document. Add expected text to assert that a specific interaction changes the page.

## Edit an existing design

Open **Edit code** on a gallery card. Studio loads the published source and card settings and stores a separate local draft for that design. For the built-in designs, the initial draft contains the React page, its dependencies, and a Studio entry file generated from the repository source.

Use **Save & preview** to try the draft, then **Save update** with a contributor key to run the publish checks and update the existing card at the same URL. Edited built-in designs are published as sandboxed community artifacts under their original IDs. Updates commit only the catalog and the design artifact. If someone publishes a newer revision while you are editing, Studio keeps your draft and blocks the outdated submission.

## Deploy on Vercel

Use the Vite framework preset and set these server-side environment variables on the deployment that should accept submissions.

| Variable | Value |
| --- | --- |
| `STUDIO_GITHUB_REPOSITORY` | GitHub repository in `owner/name` form, such as `JiguDev/interactive-ui-ideas` |
| `STUDIO_GITHUB_TOKEN` | Token restricted to that repository with **Contents: Read and write** permission |
| `STUDIO_PUBLISH_KEY` | A strong shared key to give to contributors authorized to publish |
| `STUDIO_BROWSER_WS_URL` | Secret WebSocket URL for a dedicated Chromium session using the Chrome DevTools Protocol, such as a [Browserless Chromium connection URL](https://docs.browserless.io/baas/connection-url-patterns) |

The Studio release must already be on `main` with `community/catalog.json` present before the first submission. GitHub branch rules must permit the credential to commit directly to `main`. Contributors enter the publishing key in Studio. Editing and preview are open to visitors.

One GitHub commit updates the catalog and adds the tested source and bundle as a JSON artifact under `community/projects/`. The live API reads `main` so the card can appear immediately on the submitting page and on a gallery reload. Subsequent deployments also embed a catalog snapshot and ship the corresponding artifact files. GitHub branch protections and Vercel's Git integration govern the usual deployment from `main`.

For local publishing against a test repository, put server values in `.env.local` and either configure the remote browser or set `STUDIO_CHROMIUM_PATH` to a local Chrome/Chromium executable. Only use a dedicated remote test browser in production. `npm run preview` serves the static production build and its embedded community designs. `npm run dev` also serves the Studio API.
