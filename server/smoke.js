import { chromium } from 'playwright-core';
import { frameDocument } from '../src/studio/project.js';
import { StudioError } from './compile.js';

export async function smokeTest(bundle, { action, expected }, env) {
  const remote = env.STUDIO_BROWSER_WS_URL;
  const localPath = env.STUDIO_CHROMIUM_PATH;
  if (!remote && (!localPath || env.VERCEL)) {
    throw new StudioError('Publishing needs an isolated Chromium service. Ask the site owner to configure it.', 503);
  }

  const browser = await (remote
    ? chromium.connectOverCDP(remote, { timeout: 7000 })
    : chromium.launch({ executablePath: localPath, chromiumSandbox: true, timeout: 7000 })
  ).catch(() => {
    throw new StudioError('The publishing test browser is unavailable. Try again later.', 503);
  });
  let context;
  let timer;
  try {
    // Run artwork in a fresh credential-free context, matching the production frame.
    context = await browser.newContext({ serviceWorkers: 'block', acceptDownloads: false });
    await context.routeWebSocket('**/*', (socket) => socket.close());
    await context.route('**/*', (route) => {
      if (route.request().url() !== 'https://studio-test.invalid/') return route.abort();
      return route.fulfill({
        contentType: 'text/html; charset=utf-8',
        body: '<iframe title="Design" sandbox="allow-scripts" style="width:100%;height:95vh;border:0"></iframe>',
      });
    });
    const page = await context.newPage();
    page.setDefaultTimeout(2600);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message.slice(0, 500)));

    await Promise.race([
      run(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new StudioError('The render or interaction test timed out.', 422)), 9000);
      }),
    ]);

    async function run() {
      await page.goto('https://studio-test.invalid/', { timeout: 3000 });
      await page.locator('iframe').evaluate((frame, html) => { frame.srcdoc = html; }, frameDocument(bundle));
      const frame = page.frameLocator('iframe');
      const html = frame.locator('html');
      await frame.locator('html[data-studio-loaded], html[data-studio-error]').waitFor({ state: 'attached' })
        .catch(() => { throw new StudioError('The entry file did not finish running in the test browser.', 422); });

      const error = await html.getAttribute('data-studio-error');
      if (error || errors.length) throw new StudioError(`Render error: ${(error || errors[0]).slice(0, 500)}`, 422);

      const hasContent = () => frame.locator('body').evaluate((body) => {
        if (body.innerText.trim()) return true;
        return [...body.querySelectorAll('canvas, svg, img, video, button, input, [data-test-action]')]
          .some((element) => {
            const rect = element.getBoundingClientRect();
            return rect.width > 0 && rect.height > 0 && getComputedStyle(element).visibility === 'visible';
          });
      });
      const stop = Date.now() + 1200;
      while (!await hasContent()) {
        if (Date.now() >= stop) throw new StudioError('The design rendered no visible content.', 422);
        await new Promise((resolve) => setTimeout(resolve, 80));
      }
      const target = frame.locator(action || '[data-test-action]:visible, button:visible, [role="button"]:visible').first();
      try {
        if (expected && await frame.getByText(expected, { exact: false }).first().isVisible()) {
          throw new StudioError('Expected text is already visible before the click. Enter text the interaction reveals.', 422);
        }
        if (action || await target.count()) await target.click();
        else await frame.locator('body').click();
        if (expected) await frame.getByText(expected, { exact: false }).first().waitFor();
      } catch (error) {
        if (error instanceof StudioError) throw error;
        throw new StudioError(expected
          ? `Interaction failed. Check that the click target is usable and reveals “${expected}”.`
          : 'Interaction failed. Check that the click selector is valid and visible.', 422);
      }
      await new Promise((resolve) => setTimeout(resolve, 300));
      if (errors.length) throw new StudioError(`Interaction error: ${errors[0]}`, 422);
      if (page.frames().length !== 2 || !await html.getAttribute('data-studio-loaded') || !await hasContent()) {
        throw new StudioError('The design stopped rendering after the click.', 422);
      }
    }
  } finally {
    clearTimeout(timer);
    // Closing the browser is also the escape hatch for runaway scripts in the frame.
    try {
      await context?.close();
    } finally {
      await browser.close();
    }
  }
}
