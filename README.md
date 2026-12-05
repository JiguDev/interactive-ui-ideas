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

## Test Design Studio end to end

### 1. Check the editor and the starter preview

1. Run `npm ci` and `npm run dev`, or open a Vercel deployment of this version. Open a private browser window if you want a clean starter draft on that URL.
2. Open **Add your next design** and select `index.js`. Drag across some code on one line and across several lines. Put the caret before a word and press **Ctrl+Shift+Right**. On a Mac, **Option+Shift+Right** is also available. The selected area should stay visibly highlighted on the active line, and **Ctrl/Cmd+C** should copy the selected text.
3. Open `style.css`. Inside a rule, type `align-i` and select `align-items`. Then type `cen` after the colon and select `center`. Use **Up/Down** to choose, **Enter** or **Tab** to accept, and **Esc** to dismiss. **Ctrl+Space** or **Alt/Option+/** opens suggestions on demand.
4. Add a temporary `EditorCheck.jsx` file. Try typing `<di` after `const example = `. Accept `div`, then type `>` to see the closing tag. Inside a React inline style such as `<div style={{ alignI`, expect `alignItems` and try `alignS` for `alignSelf`. Try `classN` in an opening JSX tag, or `'./pal` in an import from `index.js` to see the project file suggestion. Delete the temporary file when finished.
5. Use **Ctrl/Cmd+F** to find text. Edit one file, switch to another, and return to the original file. **Ctrl/Cmd+Z** should undo the edit in that file. Reload the page to confirm Studio restores files, code, and card details from your browser. Undo history is kept for the open Studio session.
6. With the starter source restored, click **Save & preview**, or press **Ctrl/Cmd+S** from the editor. In the preview, click **Change palette** and confirm the background and heading change from **Mint condition** to **Lavender sky**. The gallery and GitHub commit history should stay as they were.

### 2. Try a multi-file project with an npm package

Use this fixture for the remaining tests. In Studio set **Title** to `Studio publish rehearsal`, **Category** to `Community`, **Description** to `A test of Studio preview, publishing, and updates.`, and **Tags** to `Studio, Test`.

Add `helpers.js` with:

```js
export const resultText = 'Studio publish passed';
```

Set `package.json` to:

```json
{
  "dependencies": {
    "lodash.camelcase": "4.3.0"
  }
}
```

Replace `index.js` with:

```js
import camelCase from 'lodash.camelcase';
import { resultText } from './helpers.js';
import './style.css';

const app = document.querySelector('#app');
const button = document.createElement('button');
const result = document.createElement('p');

button.className = 'studio-test-action';
button.textContent = 'Run Studio check';
result.setAttribute('role', 'status');
button.addEventListener('click', () => {
  result.textContent = camelCase(resultText);
});
app.append(button, result);
```

1. Keep **Entry point** on `index.js` and run **Save & preview**. Clicking **Run Studio check** should reveal `studioPublishPassed`.
2. Change the entry point to `helpers.js` and preview. That file only exports text, so expect a blank preview. Restore `index.js`.
3. Add `const broken = ;` on a new line in `helpers.js` and preview again. Expect a compiler error. Click the reported file and line above the workspace to jump to it in the editor. Remove the broken line and rebuild.
4. Change the package version to `^4.3.0` and preview. Studio should request an exact version. Restore `4.3.0` and confirm the preview works again.
5. In another tab, use **Edit code** on a gallery card. Confirm its original files and settings open in a separate Studio draft. A successful **Save & preview** there should leave the published card unchanged.

### 3. Set up a rehearsal repository

1. Create a separate, empty GitHub repository, such as `studio-publish-test`. Push the committed version of this project to that repository's `main` branch. The branch needs the app files and `community/catalog.json`. Confirm the URL points to the rehearsal repository before running the command.

   ```sh
   git push https://github.com/YOUR-OWNER/studio-publish-test.git HEAD:main
   ```

2. Create a fine-grained GitHub personal access token restricted to the rehearsal repository. Grant repository **Contents → Read and write**. The token's account needs permission to write directly to that repository's `main`. Choose a separate contributor key, for example one generated by `openssl rand -hex 32`. [GitHub token setup](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens)
3. For a local rehearsal on macOS, use a separate checkout of the rehearsal repository. Put these values in that checkout's ignored `.env.local` file, then restart `npm run dev`. Adjust the Chrome path if it is installed elsewhere.

   ```dotenv
   STUDIO_GITHUB_REPOSITORY=YOUR-OWNER/studio-publish-test
   STUDIO_GITHUB_TOKEN=YOUR_REHEARSAL_REPO_TOKEN
   STUDIO_PUBLISH_KEY=YOUR_SEPARATE_REHEARSAL_KEY
   STUDIO_CHROMIUM_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
   ```

4. To rehearse on Vercel, import the rehearsal repository as a separate project. In **Settings → Environment Variables**, set the first three variables for the environment you will open. Use `STUDIO_BROWSER_WS_URL` in place of the local Chrome path. Use a Chromium **CDP** WebSocket URL from your browser provider. Redeploy after changing variables and open the new deployment URL. [Vercel environment variables](https://vercel.com/docs/environment-variables/managing-environment-variables) · [Browserless CDP endpoints](https://docs.browserless.io/overview/connection-urls)

### 4. Verify the commit to `main`

1. On GitHub, select the rehearsal repository's `main` branch and note its latest commit.
2. In the rehearsal Studio draft, enter `.studio-test-action` in **Click selector**. Set **Text revealed after click** to `thisShouldNeverAppear`. Enter the **contributor key**, then click **Save & submit**. Expect the interaction check to fail. Refresh GitHub and confirm the latest commit on `main` stays the same.
3. Change the expected text to `studioPublishPassed`. Try an incorrect contributor key once and confirm it is rejected. Then enter your real contributor key and click **Save & submit**. The token used by the server stays in the environment configuration.
4. Expect **Published to the collection** and an **Open design** link. Click **View commit** and verify the commit is on the rehearsal repository's `main`. Its message starts with `Publish design` and its diff contains these two files:
   - `community/catalog.json`
   - `community/projects/<design-id>.json`
5. Return to the gallery, reload, and open the new card. The button should still reveal `studioPublishPassed`.
6. From that card, click **Edit code**. Change the title to `Studio publish rehearsal v2`, preview, then use **Save update**. Check that `main` has an `Update design` commit, the same two files changed, and the card still uses its original link. Submitting the identical update again should report that the version is already published, with no new commit.
7. To check concurrent editing, open that same card in two independent browser profiles before publishing another update. Save a change in the first profile, then try saving a different change from the second. Studio should reject the older draft, preserve its contents, and keep the first update on `main`.

When you are ready for a live submission, repeat the successful publish steps using the production deployment and its configured production repository. A successful submission there commits to the real `main` branch. If Vercel tracks that branch, its deployment should reference the same commit. [Vercel deployment management](https://vercel.com/docs/deployments/managing-deployments)
