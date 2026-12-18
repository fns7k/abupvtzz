import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright-core';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'out');
const SHOTS_DIR =
  'C:\\Users\\vendas03\\.gemini\\antigravity\\brain\\57f41817-b63c-4a60-aaf7-0407adb3c15e\\scratch\\qa_shots';

fs.mkdirSync(SHOTS_DIR, { recursive: true });

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.glb': 'model/gltf-binary',
  '.ktx2': 'image/ktx2',
  '.ico': 'image/x-icon',
};

function findChromeExecutable() {
  const candidates = [
    path.join(process.env.LOCALAPPDATA || '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  ];
  for (const c of candidates) {
    if (c && fs.existsSync(c)) return c;
  }
  throw new Error('Chrome/Edge executable not found on this machine.');
}

function startStaticServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const cleanUrl = (req.url || '/').split('?')[0];
      let rel = decodeURIComponent(cleanUrl);
      if (rel === '/') rel = '/index.html';
      let filePath = path.join(OUT_DIR, rel);
      if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
        filePath = path.join(filePath, 'index.html');
      }
      if (!fs.existsSync(filePath)) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

function verifyStaticExportFiles() {
  const required = [
    'index.html',
    'draco/draco_decoder.wasm',
    'draco/draco_wasm_wrapper.js',
    'basis/basis_transcoder.wasm',
    'basis/basis_transcoder.js',
    'fonts/archivo-latin-wdth-normal.woff2',
    'models/hero_folhas.glb',
    'models/hero_zafira.glb',
    'models/vitazza-showroom.glb',
  ];
  const missing = required.filter((r) => !fs.existsSync(path.join(OUT_DIR, r)));
  if (missing.length > 0) {
    throw new Error(`Missing required offline assets in out/: ${missing.join(', ')}`);
  }
  const sizes = ['hero_folhas.glb', 'hero_zafira.glb', 'vitazza-showroom.glb'].map((f) => {
    const b = fs.statSync(path.join(OUT_DIR, 'models', f)).size;
    return { file: f, kb: Number((b / 1024).toFixed(1)), mb: Number((b / (1024 * 1024)).toFixed(2)) };
  });
  return sizes;
}

async function waitFrames(page, n = 10) {
  await page.evaluate(
    (count) =>
      new Promise((resolve) => {
        let i = 0;
        const step = () => {
          i += 1;
          if (i >= count) resolve();
          else requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      }),
    n,
  );
}

async function run() {
  const glbSizes = verifyStaticExportFiles();
  console.log('[AUDIT] Verified out/ offline bundle:', glbSizes);

  const { server, port } = await startStaticServer();
  const baseUrl = `http://127.0.0.1:${port}`;
  const chromePath = findChromeExecutable();
  console.log('[AUDIT] Launching Chromium:', chromePath, 'against', baseUrl);

  const browser = await chromium.launch({
    executablePath: chromePath,
    headless: true,
    args: [
      '--use-gl=angle',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
      '--no-sandbox',
      '--disable-dev-shm-usage',
    ],
  });

  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];
  const externalBlocked = [];

  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();

    // STRICT 100% OFFLINE GUARD: block every non-localhost request!
    await page.route('**/*', (route) => {
      const url = route.request().url();
      if (url.startsWith(baseUrl) || url.startsWith('data:') || url.startsWith('blob:')) {
        return route.continue();
      }
      externalBlocked.push(url);
      return route.abort('blockedbyclient');
    });

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => pageErrors.push(String(err)));
    page.on('response', (res) => {
      if (res.status() >= 400) {
        failedRequests.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });

    // Wait for Preloader completion & SceneManager ready
    await page.waitForFunction(
      () =>
        typeof window.__VITAZZA_QA__ !== 'undefined' &&
        document.querySelector('.preloader') === null,
      { timeout: 30000 },
    );
    await waitFrames(page, 18);

    const shot = async (name) => {
      await waitFrames(page, 12);
      const outPath = path.join(SHOTS_DIR, `${name}.png`);
      await page.screenshot({ path: outPath });
      console.log('[SHOT]', name);
    };

    // Helper: scroll to fractional progress t cleanly
    const scrollToT = async (t) => {
      await page.evaluate((frac) => {
        const maxY = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        window.scrollTo({ top: Math.round(frac * maxY), behavior: 'instant' });
        window.__VITAZZA_QA__?.setScrollProgress(frac);
      }, t);
      await waitFrames(page, 14);
    };

    // 1. Act 1 — Portal Doors Opening + Gallery Corridor
    await scrollToT(0.055);
    const diagPortal = await page.evaluate(() => window.__VITAZZA_QA__?.getDiagnostics());
    await shot('01_portal_doors_opening');

    await scrollToT(0.14);
    await shot('02_gallery_corridor');

    // 2. Act 2 — Dining Room & Centro de Mesa Folhas
    await scrollToT(0.39);
    const diagFolhasRoom = await page.evaluate(() => window.__VITAZZA_QA__?.getDiagnostics());
    await shot('03_dining_folhas');

    // 3. Act 3 — Lounge & Travessa Zafira
    await scrollToT(0.66);
    const diagZafiraRoom = await page.evaluate(() => window.__VITAZZA_QA__?.getDiagnostics());
    await shot('04_lounge_zafira');

    // 4. Act 4 — Inspect Centro de Mesa Folhas (Top, 3/4, Underside/Verso, Studio, Gallery, Mold View + ESC exit!)
    await scrollToT(0.39);
    const scrollBeforeInspect = await page.evaluate(() => window.scrollY);
    await page.click('.scene-hotspot-btn[data-product-id="folhas"]', { force: true });
    await page.waitForTimeout(1250);
    const diagFolhasInspect = await page.evaluate(() => window.__VITAZZA_QA__?.getDiagnostics());

    // 3/4 macro (Golden Hour)
    await page.evaluate(() => window.__VITAZZA_QA__?.setInspectorAngles(0.55, 0.98, 2.35));
    await shot('05_folhas_macro_34');

    // Top-down macro (Estúdio ABUP — directly comparable to Photo 5!)
    await page.evaluate(() => {
      window.__VITAZZA_QA__?.setLightPreset('studio');
      window.__VITAZZA_QA__?.setInspectorAngles(0.0, 0.14, 2.55);
    });
    await page.waitForTimeout(650);
    await shot('06_folhas_macro_top_studio');

    // Underside / Verso macro (confirm 360° bottom inspection with ZERO table clipping!)
    await page.evaluate(() => {
      window.__VITAZZA_QA__?.setInspectorAngles(0.45, 2.62, 2.45);
    });
    await shot('07_folhas_macro_verso');

    // Mold / Relief Engineering View + close max zoom check
    await page.evaluate(() => {
      window.__VITAZZA_QA__?.setMoldView(true);
      window.__VITAZZA_QA__?.setInspectorAngles(0.4, 0.72, 1.85);
    });
    await page.waitForTimeout(700);
    await shot('08_folhas_mold_view');

    // Test ESC exit while focus is inside a button!
    await page.focus('.inspector-mold-btn');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(1150);
    const diagAfterEsc = await page.evaluate(() => ({
      diag: window.__VITAZZA_QA__?.getDiagnostics(),
      scrollY: window.scrollY,
    }));

    // 5. Inspect Travessa Zafira (Top, 3/4, Underside/Verso, Galeria Noturna + Button exit!)
    await scrollToT(0.66);
    await page.click('.scene-hotspot-btn[data-product-id="zafira"]', { force: true });
    await page.waitForTimeout(1250);

    // 3/4 Studio ABUP (directly comparable to Photos 2 & 4!)
    await page.evaluate(() => {
      window.__VITAZZA_QA__?.setLightPreset('studio');
      window.__VITAZZA_QA__?.setInspectorAngles(-0.52, 1.12, 2.45);
    });
    await page.waitForTimeout(650);
    await shot('09_zafira_macro_34_studio');

    // Top-down macro (directly comparable to Photo 3!)
    await page.evaluate(() => {
      window.__VITAZZA_QA__?.setInspectorAngles(0.0, 0.12, 2.52);
    });
    await shot('10_zafira_macro_top_studio');

    // Underside / Verso macro (hollow fluted bell interior + diamond lattice underside, ZERO clipping!)
    await page.evaluate(() => {
      window.__VITAZZA_QA__?.setLightPreset('gallery');
      window.__VITAZZA_QA__?.setInspectorAngles(0.45, 2.58, 2.45);
    });
    await page.waitForTimeout(650);
    await shot('11_zafira_macro_verso_gallery');

    // Close via Voltar ao Ambiente button
    await page.click('.inspector-close-btn');
    await page.waitForTimeout(1150);
    const diagAfterBtnClose = await page.evaluate(() => window.__VITAZZA_QA__?.getDiagnostics());

    // 6. Act 5 — Manifesto, cannon-es VITAZZA 3D Glass Letters & Offline QR Modal
    await scrollToT(0.96);
    await page.waitForTimeout(1100); // let letters fall, bounce, and settle
    await shot('12_act5_physics_footer');

    // Open QR Code modal & verify local SVG exists
    await page.click('.physics-catalog-btn');
    await page.waitForTimeout(350);
    const qrSvgCount = await page.locator('.qr-code-svg svg').count();
    await shot('13_qr_modal_offline');
    await page.click('.qr-modal-close');
    await page.waitForTimeout(200);

    // 7. Responsive checks: 1920x1080 & Mobile 390x844
    await page.setViewportSize({ width: 1920, height: 1080 });
    await scrollToT(0.39);
    await waitFrames(page, 12);

    await page.setViewportSize({ width: 390, height: 844 });
    await scrollToT(0.39);
    await waitFrames(page, 14);
    await shot('14_mobile_390x844_folhas');

    const report = {
      glbSizes,
      consoleErrors,
      pageErrors,
      failedRequests,
      externalBlocked,
      qrSvgCount,
      checks: {
        doorsOpened: diagPortal.doorLeftX < -0.15 && diagPortal.doorRightX > 0.15,
        folhasLiftedInInspector: diagFolhasInspect.folhasY > diagFolhasRoom.folhasY + 0.18,
        escResetClean:
          diagAfterEsc.diag.inspectedPiece === null &&
          diagAfterEsc.diag.moldView === false &&
          diagAfterEsc.diag.lightPreset === 'golden' &&
          Math.abs(diagAfterEsc.diag.folhasY - 0.76) < 0.005 &&
          Math.abs(diagAfterEsc.scrollY - scrollBeforeInspect) < 8,
        btnResetClean:
          diagAfterBtnClose.inspectedPiece === null &&
          diagAfterBtnClose.moldView === false &&
          diagAfterBtnClose.lightPreset === 'golden' &&
          Math.abs(diagAfterBtnClose.zafiraY - 0.84) < 0.005,
        qrGeneratedLocally: qrSvgCount === 1,
      },
      diagnostics: {
        diagPortal,
        diagFolhasRoom,
        diagZafiraRoom,
        diagFolhasInspect,
        diagAfterEsc,
        diagAfterBtnClose,
      },
    };

    const reportPath = path.join(SHOTS_DIR, 'qa_results.json');
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
    console.log('\n[QA SUMMARY]', JSON.stringify(report.checks, null, 2));
    console.log(
      `[QA COUNTS] consoleErrors=${consoleErrors.length} pageErrors=${pageErrors.length} failedReqs=${failedRequests.length} externalBlocked=${externalBlocked.length}`,
    );
    if (consoleErrors.length) console.error('CONSOLE ERRORS:', consoleErrors);
    if (pageErrors.length) console.error('PAGE ERRORS:', pageErrors);
    if (failedRequests.length) console.error('FAILED REQUESTS:', failedRequests);
    if (externalBlocked.length) console.error('EXTERNAL BLOCKED:', externalBlocked);
  } finally {
    await browser.close();
    server.close();
  }
}

run().catch((err) => {
  console.error('[QA FATAL]', err);
  process.exit(1);
});
