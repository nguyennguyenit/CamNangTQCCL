// Render thật src/components/DonateLinks.astro với DONATE_LINKS giả. Production đang để trống hai URL,
// nên e2e không thấy markup component trên trang build; helper này nạp component qua Vite SSR + Container API
// và chỉ thay module donate-links khi importer là DonateLinks.astro.
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { getViteConfig } from 'astro/config';
import { experimental_AstroContainer } from 'astro/container';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const REAL_DONATE_LINKS = fileURLToPath(new URL('../../src/lib/donate-links.ts', import.meta.url));
const FIXTURE_MODULE_ID = '\0donate-links-e2e-fixture';

async function loadViteCreateServer() {
  const require = createRequire(fileURLToPath(import.meta.resolve('astro/package.json')));
  const vite = await import(pathToFileURL(require.resolve('vite')).href);
  return vite.createServer;
}

async function withMutedOutput(run) {
  const mute = (stream) => {
    const write = stream.write.bind(stream);
    stream.write = (_chunk, encoding, callback) => {
      if (typeof encoding === 'function') encoding();
      else if (typeof callback === 'function') callback();
      return true;
    };
    return () => {
      stream.write = write;
    };
  };
  const restoreOut = mute(process.stdout);
  const restoreErr = mute(process.stderr);
  try {
    return await run();
  } finally {
    restoreOut();
    restoreErr();
  }
}

/**
 * @param {{ locale: string, newTabLabel: string, links: readonly object[] }} options
 * @returns {Promise<string>}
 */
export async function renderDonateLinksAstro({ locale, newTabLabel, links }) {
  return withMutedOutput(async () => {
    const createServer = await loadViteCreateServer();
    const viteConfig = await getViteConfig({
      root: ROOT,
      server: { middlewareMode: true },
      appType: 'custom',
      logLevel: 'silent',
      plugins: [{
        name: 'donate-links-e2e-fixture',
        enforce: 'pre',
        resolveId(id, importer) {
          if (
            importer?.includes('DonateLinks.astro')
            && (id === '../lib/donate-links' || id.endsWith('/src/lib/donate-links') || id.endsWith('/src/lib/donate-links.ts'))
          ) {
            return FIXTURE_MODULE_ID;
          }
        },
        load(id) {
          if (id !== FIXTURE_MODULE_ID) return;
          return [
            `export { activeDonateLinks, donateLinkAttributes, donateLinkMethods } from ${JSON.stringify(REAL_DONATE_LINKS)};`,
            `import { activeDonateLinks } from ${JSON.stringify(REAL_DONATE_LINKS)};`,
            `export const DONATE_LINKS = Object.freeze(activeDonateLinks(${JSON.stringify(links)}));`,
          ].join('\n');
        },
      }],
    })({ mode: 'test', command: 'serve' });

    const server = await createServer(viteConfig);
    try {
      const mod = await server.ssrLoadModule('/src/components/DonateLinks.astro');
      const container = await experimental_AstroContainer.create();
      return await container.renderToString(mod.default, { props: { locale, newTabLabel } });
    } finally {
      await server.close();
      // Astro ghi lỗi transport bất đồng bộ sau khi đóng Vite SSR.
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
  });
}
