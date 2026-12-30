// Автообновление лаунчера из GitHub Releases.
// Релизы: https://github.com/blddv/Ember-Launcher/releases
//
// Процесс:
//   1) Запросить последний релиз через GitHub API (releases/latest).
//   2) Сравнить версию по схеме X.X.X + буква (2.2.4B → 2.2.4C → 2.2.5A).
//   3) Выбрать установщик для текущей платформы и архитектуры.
//   4) Скачать его (с проверкой SHA-256, если в релизе есть SHA256SUMS.txt).
//   5) Установить: Windows — тихий NSIS-установщик, Linux AppImage — замена
//      файла, остальное — открытие установщика для ручной установки.
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn, spawnSync } = require('child_process');
const { dirs } = require('./paths');
const { fetchJson, fetchBuffer, downloadFile, fileSha256 } = require('./http');

const GITHUB_REPO = 'blddv/Ember-Launcher';
const GITHUB_API = `https://api.github.com/repos/${GITHUB_REPO}`;

/* ================= Версионирование X.X.X + буква (A–C) ================= */

// 2.2.4B → { major: 2, minor: 2, patch: 4, suffix: 'B' }
// Буква может быть без дефиса: "2.2.4-B" (как в имени ассета) тоже распознаётся.
function parseVersion(v) {
  const m = String(v || '').trim().match(/^(\d+)\.(\d+)\.(\d+)(?:-?([A-Za-z]))?$/);
  if (!m) return null;
  return { major: +m[1], minor: +m[2], patch: +m[3], suffix: (m[4] || '').toUpperCase() };
}

// Сравнение: сначала числовые части, затем буква (нет буквы < A < B < C).
// Некорректные версии сравниваются как строки (0 при полном равенстве).
function compareVersions(a, b) {
  const pa = parseVersion(a);
  const pb = parseVersion(b);
  if (!pa || !pb) return String(a || '').localeCompare(String(b || ''));
  for (const k of ['major', 'minor', 'patch']) {
    if (pa[k] !== pb[k]) return pa[k] < pb[k] ? -1 : 1;
  }
  if (pa.suffix === pb.suffix) return 0;
  return pa.suffix < pb.suffix ? -1 : 1;
}

// Есть ли новая версия? isNewer('2.2.5A', '2.2.4B') === true
function isNewer(latest, current) {
  return compareVersions(latest, current) > 0;
}

/* ================= Подбор установщика ================= */

// Архитектурные алиасы из process.arch в названиях ассетов:
//   x64 → x64 | amd64 | x86_64;  arm64 → arm64 | aarch64
function archAliases(arch) {
  const a = String(arch || '').toLowerCase();
  if (a === 'arm64' || a === 'aarch64') return ['arm64', 'aarch64'];
  return ['x64', 'amd64', 'x86_64'];
}

// Имена ассетов (electron-builder):
//   win:   EMBER.Launcher.Setup.2.2.4-B.exe
//   linux: EMBER-Launcher-2.2.4-B-linux-{x86_64.AppImage | amd64.deb | x64.tar.gz}
//   mac:   EMBER-Launcher-2.2.4-B-mac-{x64|arm64}.{dmg|zip}
// Приоритет форматов: Windows — exe; Linux — AppImage, затем deb, затем tar.gz;
// macOS — dmg, затем zip.
//
// .deb и .tar.gz — НЕ установщики: их нельзя «открыть» двойным кликом и молча
// установить. Раньше на Linux без AppImage выбирался и открывался системой
// именно .deb — отсюда «хочет открыть несуществующий установщик».
function pickAsset(assets, platform = process.platform, arch = process.arch) {
  if (!Array.isArray(assets)) return null;
  const aliases = archAliases(arch);
  const exts = platform === 'win32' ? ['exe']
    : platform === 'darwin' ? ['dmg', 'zip']
    : ['AppImage', 'deb', 'tar.gz'];
  for (const ext of exts) {
    const found = assets.find(a => {
      if (!a || !a.name) return false;
      const lower = String(a.name).toLowerCase();
      if (!lower.endsWith('.' + ext.toLowerCase())) return false;
      if (platform === 'win32') return true;
      const token = platform === 'darwin' ? 'mac' : 'linux';
      if (!lower.includes(token)) return false;
      return aliases.some(al => lower.includes(al));
    });
    if (found) return found;
  }
  return null;
}

/* ================= Linux: AppImage, deb, tar.gz ================= */

// Запущен ли лаунчер как AppImage: нужна не только переменная окружения, но и
// реальный файл. Возвращаем '' , если образа нет: подставлять несуществующий
// путь нельзя — иначе обновление пытается «заменить» файл, которого нет.
function detectAppImage({ env = process.env, execPath = process.execPath, exists = fs.existsSync } = {}) {
  const direct = String(env.APPIMAGE || '').trim();
  if (direct && exists(direct)) return direct;
  // Портативный запуск: сам процесс и есть AppImage
  const exec = String(execPath || '');
  if (/\.appimage$/i.test(exec) && exists(exec)) return exec;
  // squashfs-окружение без APPIMAGE: путь к образу не восстановить, replace невозможен
  return '';
}

// Формат файла обновления по имени.
function assetFormat(fileName) {
  const n = String(fileName || '').toLowerCase();
  if (n.endsWith('.appimage')) return 'appimage';
  if (n.endsWith('.deb')) return 'deb';
  if (n.endsWith('.tar.gz') || n.endsWith('.tgz')) return 'tarball';
  if (n.endsWith('.exe')) return 'exe';
  if (n.endsWith('.dmg')) return 'dmg';
  if (n.endsWith('.zip')) return 'zip';
  return 'unknown';
}

// Информация об обновлении на основе ответа GitHub.
function updateInfo(release, currentVersion, platform = process.platform, arch = process.arch) {
  const latest = String(release.tag_name || '').trim();
  const asset = pickAsset(release.assets || [], platform, arch);
  return {
    available: isNewer(latest, currentVersion),
    current: currentVersion,
    latest,
    version: latest,
    url: release.html_url || `https://github.com/${GITHUB_REPO}/releases`,
    name: release.name || latest,
    publishedAt: release.published_at || '',
    asset: asset ? { name: asset.name, size: asset.size || 0, url: asset.browser_download_url } : null,
  };
}

/* ================= Проверка SHA-256 ================= */

// Разбор SHA256SUMS.txt: строки "<hash>  <имя файла>".
// Возвращает хэш для файла или null, если файла нет в списке.
function verifyChecksum(text, fileName) {
  const lines = String(text || '').split(/\r?\n/);
  const base = path.basename(String(fileName || ''));
  for (const line of lines) {
    const parts = line.trim().split(/\s+/);
    if (parts.length < 2) continue;
    const hash = parts[0].toLowerCase();
    if (!/^[0-9a-f]{64}$/.test(hash)) continue;
    if (path.basename(parts[parts.length - 1]) === base) return hash;
  }
  return null;
}

/* ================= Network ================= */

async function checkForUpdate(currentVersion, { token, platform = process.platform, arch = process.arch } = {}) {
  const headers = { Accept: 'application/vnd.github+json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const rel = await fetchJson(`${GITHUB_API}/releases/latest`, { headers });
  if (!rel || !rel.tag_name) throw new Error('Релиз не найден на GitHub');
  const info = updateInfo(rel, currentVersion, platform, arch);
  // SHA256SUMS.txt — если есть в релизе, качаем для проверки скачиваемого файла
  info.checksums = '';
  const sums = (rel.assets || []).find(a => String(a.name || '').toLowerCase() === 'sha256sums.txt');
  if (sums && sums.browser_download_url) {
    try {
      const buf = await fetchBuffer(sums.browser_download_url);
      info.checksums = buf.toString('utf8');
    } catch (_) { /* проверка опциональна — без неё просто скачиваем */ }
  }
  return info;
}

// Скачивание установщика в tmp. Проверка суммы — если текст SHA256SUMS.txt передан.
async function downloadUpdate(asset, { checksums, onProgress, dir = dirs.tmp } = {}) {
  if (!asset || !asset.url) throw new Error('Не указан файл обновления');
  const name = path.basename(asset.name || '');
  fs.mkdirSync(dir, { recursive: true });
  const dest = path.join(dir, `ember-update-${name}`);
  await downloadFile(asset.url, dest, { onProgress });
  if (checksums) {
    const want = verifyChecksum(checksums, name);
    if (want) {
      const got = await fileSha256(dest);
      if (got !== want) {
        fs.rmSync(dest, { force: true });
        throw new Error('Контрольная сумма обновления не совпала — файл удалён');
      }
    }
  }
  return { ok: true, path: dest, name };
}

/* ================= Замена AppImage ================= */

// Копирование поверх запущенного AppImage на Linux падает с ETXTBSY: ядро
// держит образ открытым на запись, пока он смонтирован. Поэтому сначала
// rename (он разрешён и для работающего файла — старый inode живёт до выхода),
// и только если сама папка недоступна на запись — честное объяснение, как
// поставить обновление вручную. Временный файл из загрузки переименовываем
// целиком: так обновление атомарно, а не «наполовину записано».
function replaceAppImage(file, appImagePath, deps = {}) {
  const fsImpl = deps.fs || fs;
  const from = String(file || '');
  const to = String(appImagePath || '');
  if (!from || !to) return { ok: false, message: 'Не указан путь к AppImage' };
  if (path.resolve(from) === path.resolve(to)) return { ok: true, path: to };
  let mode = 0o777;
  try { mode = fsImpl.statSync(to).mode; } catch (_) { /* образа нет — права по умолчанию */ }
  try {
    fsImpl.renameSync(from, to);
    try { fsImpl.chmodSync(to, mode | 0o111); } catch (_) { /* файловая система без chmod */ }
    return { ok: true, path: to };
  } catch (e) {
    // renameEXDEV — tmp и лаунчер на разных разделах: копируем рядом с целью
    if (e && (e.code === 'EXDEV' || e.code === 'EPERM' || e.code === 'EACCES')) {
      const aside = `${to}.old-${Date.now()}`;
      try {
        fsImpl.renameSync(to, aside);
        const fresh = `${to}.new-${Date.now()}`;
        fsImpl.copyFileSync(from, fresh);
        fsImpl.chmodSync(fresh, mode | 0o111);
        fsImpl.renameSync(fresh, to);
        try { fsImpl.rmSync(aside, { force: true }); } catch (_) { /* останется рядом */ }
        return { ok: true, path: to };
      } catch (_) { /* ниже — понятный текст ошибки */ }
    }
    return { ok: false, message: appImageMessage(e, to) };
  }
}

// Если файл всё же занят (ETXTBSY), объясняем, что делать, вместо «text file is busy».
function appImageMessage(error, target) {
  const code = error && error.code ? String(error.code) : '';
  const file = path.basename(String(target || 'AppImage'));
  const where = String(target || '');
  if (code === 'ETXTBSY' || code === 'EBUSY' || code === 'EACCES' || code === 'EPERM') {
    return `AppImage не заменён автоматически (файл занят или папка только для чтения). `
      + `Новая версия уже скачана — закройте лаунчер, удалите ${file} и положите новый образ на своё место: ${where}`;
  }
  return `Не удалось заменить AppImage: ${error && error.message ? error.message : String(error)}`;
}

/* ================= План установки ================= */

// Что делать с скачанным файлом на этой платформе:
//   nsis     — Windows: запустить тихий NSIS-установщик
//   appimage — Linux: заменить текущий AppImage новым файлом
//   deb      — Linux: отдать пакет системному установщику (pkexec apt/dpkg или Software Center)
//   tarball  — Linux: распаковать в отдельную папку рядом с установкой (без root)
//   manual   — показать файл в проводнике и открыть страницу релиза
//
// «Открыть установщик» допустимо только для форматов, которые система умеет
// устанавливать сама: exe, dmg и (с оговорками) deb. Для AppImage и tar.gz такого
// действия нет — там нужна замена файла или распаковка, иначе пользователь видит
// диалог «чем открыть?» и решает, что установщик не существует.
function planInstall({ platform = process.platform, appImagePath = '', fileName = '', canElevate = false } = {}) {
  const format = assetFormat(fileName);
  if (platform === 'win32') {
    return format === 'exe'
      ? { method: 'nsis', format, auto: true, label: 'Тихая установка и перезапуск' }
      : { method: 'manual', format, auto: false, label: 'Открыть страницу релиза' };
  }
  if (platform === 'linux') {
    if (format === 'appimage') {
      return appImagePath
        ? { method: 'appimage', format, auto: true, label: 'Заменить AppImage и перезапустить' }
        : { method: 'manual', format, auto: false,
            label: 'Скачано: замените файл лаунчера вручную (лаунчер запущен не из AppImage)' };
    }
    if (format === 'deb') {
      return canElevate
        ? { method: 'deb', format, auto: true, label: 'Установить пакет .deb и перезапустить' }
        : { method: 'manual', format, auto: false, label: 'Открыть пакет .deb в установщике системы' };
    }
    if (format === 'tarball') {
      return { method: 'tarball', format, auto: true, label: 'Распаковать новую версию рядом с текущей' };
    }
    return { method: 'manual', format, auto: false, label: 'Открыть файл обновления' };
  }
  if (platform === 'darwin') {
    return format === 'dmg'
      ? { method: 'manual', format, auto: false, label: 'Открыть .dmg и перетащить приложение в Applications' }
      : { method: 'manual', format, auto: false, label: 'Открыть архив обновления' };
  }
  return { method: 'manual', format, auto: false, label: 'Открыть файл обновления' };
}

// Есть ли чем запустить менеджер пакетов с правами root (pkexec/sudo).
function canElevate({ platform = process.platform, env = process.env, exists = fs.existsSync } = {}) {
  if (platform !== 'linux') return false;
  return ['/usr/bin/pkexec', '/usr/local/bin/pkexec'].some(p => exists(p))
    || !!env.SUDO_ASKPASS;
}

// Команда установки .deb: pkexec (графический запрос пароля) или sudo -A.
function debCommand(file, { exists = fs.existsSync, env = process.env } = {}) {
  const deb = String(file || '');
  if (!deb) return null;
  if (exists('/usr/bin/pkexec')) return { cmd: 'pkexec', args: ['apt-get', 'install', '-y', deb] };
  if (exists('/usr/bin/apt-get') && env.SUDO_ASKPASS) {
    return { cmd: 'sudo', args: ['-A', 'apt-get', 'install', '-y', deb] };
  }
  return null;
}

// Куда распаковать tar.gz: «<папка лаунчера>-<версия>», данные пользователя
// (сборки, аккаунты) лежат отдельно и не теряются.
function tarballTarget(file, { platform = process.platform, env = process.env, base = '' } = {}) {
  const name = path.basename(String(file || ''), '.tar.gz').replace(/\.tgz$/i, '');
  const dir = base || (platform === 'darwin' ? os.homedir() : path.join(os.homedir(), '.local', 'opt'));
  return path.join(dir, name);
}

// Выполнить установку. Побочные эффекты (перезапуск, открытие) — в main-процессе.
function installUpdate({ platform = process.platform, appImagePath = '', assetName = '', canElevate: elevate = false }, { file } = {}) {
  const plan = planInstall({ platform, appImagePath, fileName: assetName, canElevate: elevate });
  if (!file) return { ok: false, method: plan.method, message: 'Файл обновления не скачан' };
  if (plan.method === 'nsis') {
    // /S — тихий режим NSIS; detached — установщик продолжает работать после выхода лаунчера
    const p = spawn(file, ['/S'], { detached: true, stdio: 'ignore' });
    p.on('error', () => {});
    p.unref();
    return { ok: true, method: 'nsis', restart: true, message: 'Установка запущена — лаунчер завершается' };
  }
  if (plan.method === 'appimage') {
    if (!appImagePath) return { ok: false, method: plan.method, message: plan.label };
    const replaced = replaceAppImage(file, appImagePath);
    if (!replaced.ok) return { ok: false, method: plan.method, message: replaced.message };
    return { ok: true, method: 'appimage', restart: true, message: 'AppImage обновлён — перезапускаю лаунчер' };
  }
  if (plan.method === 'deb') {
    const cmd = debCommand(file);
    if (!cmd) return { ok: false, method: 'manual', message: plan.label };
    const p = spawn(cmd.cmd, cmd.args, { detached: true, stdio: 'ignore' });
    p.on('error', () => {});
    p.unref();
    return { ok: true, method: 'deb', restart: false, message: 'Открыт установщик пакета — подтвердите установку' };
  }
  if (plan.method === 'tarball') {
    const dest = tarballTarget(file, { platform });
    try {
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      const r = spawnSync('tar', ['-xzf', file, '-C', path.dirname(dest), '--one-top-level=' + path.basename(dest)]);
      if (r.error || r.status !== 0) throw new Error(r.error ? r.error.message : `tar: код ${r.status}`);
    } catch (e) {
      return { ok: false, method: 'tarball', message: `Не удалось распаковать архив обновления: ${e.message}` };
    }
    return { ok: true, method: 'tarball', restart: false, dest, reveal: dest,
      message: `Новая версия распакована в ${dest}` };
  }
  return { ok: true, method: 'manual', message: plan.label, reveal: file };
}

module.exports = {
  GITHUB_REPO,
  parseVersion, compareVersions, isNewer,
  pickAsset, updateInfo,
  verifyChecksum, checkForUpdate, downloadUpdate,
  detectAppImage, assetFormat, canElevate, debCommand, tarballTarget, replaceAppImage,
  planInstall, installUpdate,
};
