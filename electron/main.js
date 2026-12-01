import { app, BrowserWindow, ipcMain, nativeImage } from 'electron';
import { existsSync, readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { GlintsClient } from '../dist/client.js';
import { Engine } from '../dist/engine.js';
import { envCreds, genDeviceId, loadConfig } from '../dist/config.js';
import { History, SessionStore } from '../dist/storage.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

function resolveDataDir() {
  const portableDir = process.env.PORTABLE_EXECUTABLE_DIR;
  if (portableDir) {
    const candidate = join(portableDir, 'Glints-Hunter-Auto-Apply_Data');
    try {
      mkdirSync(candidate, { recursive: true });
      const probe = join(candidate, '.write-probe');
      writeFileSync(probe, 'ok', 'utf8');
      rmSync(probe, { force: true });
      return candidate;
    } catch {}
  }
  return app.getPath('userData');
}

const userDataDir = resolveDataDir();
mkdirSync(userDataDir, { recursive: true });
process.chdir(userDataDir);

const envPath = join(userDataDir, '.env');
const configPath = join(userDataDir, 'config.json');

const DEFAULT_CONFIG = {
  filters: {
    includeKeywords: [],
    excludeKeywords: [],
    jobTypes: [],
    workArrangements: [],
    minSalary: 0,
    minYearsOfExperienceMin: 0,
    minYearsOfExperienceMax: 99,
    skipApplied: true,
    skipFraudFlagged: true,
  },
  limits: { maxAppliesPerRun: 20, maxAppliesPerDay: 50, minDelaySeconds: 4, maxDelaySeconds: 12 },
  answers: {},
  intro: { enabled: false, message: '' },
  cron: { schedule: '0 */2 * * *', timezone: 'Asia/Jakarta' },
  auto: { cooldownMinutes: 30, idleMinutes: 20, refreshKeywordsEvery: 5, autoKeywords: false, maxConsecutiveErrors: 5 },
  feed: {
    pageName: 'for_you',
    pageSize: 20,
    maxPages: 20,
    sources: [
      { recentlyAdded: true, pageSize: 20, maxPages: 20, type: 'recommend', pageName: 'for_you' },
      { pageSize: 20, maxPages: 20, type: 'recommend', pageName: 'for_you' },
      { pageSize: 20, maxPages: 10, type: 'nearby' },
    ],
  },
};

function sanitizeError(err) {
  const raw = err?.message || String(err || 'Unknown error');
  return raw
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/(password|token|secret)=([^\s&]+)/gi, '$1=[REDACTED]')
    .slice(0, 240);
}

if (!existsSync(configPath)) writeFileSync(configPath, JSON.stringify(DEFAULT_CONFIG, null, 2), 'utf8');
if (existsSync(envPath)) dotenv.config({ path: envPath, override: true });

let win = null;
let abortCtrl = null;

function makeClient() {
  if (existsSync(envPath)) dotenv.config({ path: envPath, override: true });
  const env = envCreds();
  const store = new SessionStore();
  const session = store.load();
  const deviceId = env.deviceId || session.deviceId || genDeviceId();
  const c = new GlintsClient({ ...env, deviceId });
  if (session.accessToken) c.importSession({ accessToken: session.accessToken, refreshToken: session.refreshToken ?? null });
  if (!session.deviceId || session.deviceId !== deviceId) store.save(c.exportSession());
  return c;
}

function createWindow() {
  win = new BrowserWindow({
    width: 1180,
    height: 760,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: '#FAF6F0',
    title: 'Glints-Hunter-Auto-Apply',
    icon: nativeImage.createFromPath(join(__dirname, 'glints.jpg')),
    webPreferences: { preload: join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false },
  });
  win.setMenuBarVisibility(false);
  win.loadFile(join(__dirname, 'index.html'));
}

ipcMain.handle('load-state', () => {
  if (existsSync(envPath)) dotenv.config({ path: envPath, override: true });
  let cfg;
  try { cfg = JSON.parse(readFileSync(configPath, 'utf8')); } catch { cfg = structuredClone(DEFAULT_CONFIG); }
  return { config: cfg, email: process.env.GLINTS_USERNAME || '', hasPassword: Boolean(process.env.GLINTS_PASSWORD) };
});

ipcMain.handle('save-config', (_e, cfg) => { writeFileSync(configPath, JSON.stringify(cfg, null, 2), 'utf8'); return { ok: true }; });
ipcMain.handle('reset-config', () => { const clean = structuredClone(DEFAULT_CONFIG); writeFileSync(configPath, JSON.stringify(clean, null, 2), 'utf8'); return { ok: true, config: clean }; });

ipcMain.handle('save-account', (_e, { email, password }) => {
  const safeEmail = String(email || '').replace(/[\r\n]/g, '').trim();
  const safePass = String(password || '').replace(/[\r\n]/g, '');
  writeFileSync(envPath, `GLINTS_USERNAME=${safeEmail}\nGLINTS_PASSWORD=${safePass}\n`, 'utf8');
  process.env.GLINTS_USERNAME = safeEmail;
  process.env.GLINTS_PASSWORD = safePass;
  const sessFile = join(userDataDir, '.glints', 'session.json');
  if (existsSync(sessFile)) rmSync(sessFile, { force: true });
  return { ok: true };
});

ipcMain.handle('reset-account', () => {
  if (existsSync(envPath)) rmSync(envPath, { force: true });
  const sessFile = join(userDataDir, '.glints', 'session.json');
  if (existsSync(sessFile)) rmSync(sessFile, { force: true });
  delete process.env.GLINTS_USERNAME;
  delete process.env.GLINTS_PASSWORD;
  return { ok: true };
});

ipcMain.handle('test-login', async () => {
  try {
    const c = makeClient();
    const me = await c.getMe();
    new SessionStore().save(c.exportSession());
    return { ok: true, name: `${me.firstName} ${me.lastName}`, email: me.email, count: me.applicationsCount };
  } catch (err) {
    return { ok: false, error: sanitizeError(err) };
  }
});

ipcMain.handle('start-bot', async (_e, { dryRun }) => {
  if (abortCtrl) return { ok: false, error: 'Auto-Apply is already running.' };
  try {
    const cfg = loadConfig(configPath);
    const c = makeClient();
    abortCtrl = new AbortController();
    const engine = new Engine({ client: c, config: cfg, dryRun: !!dryRun, history: new History(), signal: abortCtrl.signal });
    engine.on('event', (ev) => win?.webContents.send('bot-event', ev));
    engine.run()
      .catch((err) => win?.webContents.send('bot-event', { type: 'log', level: 'error', message: sanitizeError(err) }))
      .finally(() => { new SessionStore().save(c.exportSession()); abortCtrl = null; win?.webContents.send('bot-event', { type: 'stopped' }); });
    return { ok: true };
  } catch (err) {
    abortCtrl = null;
    return { ok: false, error: sanitizeError(err) };
  }
});

ipcMain.handle('stop-bot', () => { if (abortCtrl) abortCtrl.abort(); return { ok: true }; });

app.whenReady().then(createWindow);
app.on('before-quit', () => { if (abortCtrl) abortCtrl.abort(); });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });