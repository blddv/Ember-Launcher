// Тесты автообновления: версия X.X.X + буква, подбор установщика, контрольные суммы.
const test = require('node:test');
const assert = require('node:assert');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');
const {
  parseVersion, compareVersions, isNewer,
  pickAsset, updateInfo, verifyChecksum, planInstall,
  detectAppImage, assetFormat, debCommand, tarballTarget, installUpdate, replaceAppImage,
} = require('../src/updater');

const ASSETS = [
  { name: 'EMBER.Launcher.Setup.2.2.4-B.exe', size: 100, browser_download_url: 'https://x/win.exe' },
  { name: 'EMBER-Launcher-2.2.4-B-linux-amd64.deb', size: 100, browser_download_url: 'https://x/linux.deb' },
  { name: 'EMBER-Launcher-2.2.4-B-linux-x64.tar.gz', size: 100, browser_download_url: 'https://x/linux.tar.gz' },
  { name: 'EMBER-Launcher-2.2.4-B-linux-x86_64.AppImage', size: 100, browser_download_url: 'https://x/linux.AppImage' },
  { name: 'EMBER-Launcher-2.2.4-B-mac-arm64.dmg', size: 100, browser_download_url: 'https://x/mac-arm64.dmg' },
  { name: 'EMBER-Launcher-2.2.4-B-mac-x64.dmg', size: 100, browser_download_url: 'https://x/mac-x64.dmg' },
  { name: 'EMBER-Launcher-2.2.4-B-mac-arm64.zip', size: 100, browser_download_url: 'https://x/mac-arm64.zip' },
  { name: 'SHA256SUMS.txt', size: 10, browser_download_url: 'https://x/sha.txt' },
];

test('parseVersion: распознаёт X.X.X с буквой и без, с дефисом', () => {
  assert.deepStrictEqual(parseVersion('2.2.4B'), { major: 2, minor: 2, patch: 4, suffix: 'B' });
  assert.deepStrictEqual(parseVersion('2.2.4'), { major: 2, minor: 2, patch: 4, suffix: '' });
  assert.deepStrictEqual(parseVersion('2.2.4-B'), { major: 2, minor: 2, patch: 4, suffix: 'B' });
  assert.deepStrictEqual(parseVersion('2.2.4a'), { major: 2, minor: 2, patch: 4, suffix: 'A' });
  assert.strictEqual(parseVersion('abc'), null);
  assert.strictEqual(parseVersion('2.2'), null);
});

test('compareVersions: буквы A–C и переход на следующую версию', () => {
  assert.strictEqual(compareVersions('2.2.4A', '2.2.4B'), -1);
  assert.strictEqual(compareVersions('2.2.4B', '2.2.4C'), -1);
  assert.strictEqual(compareVersions('2.2.4C', '2.2.5A'), -1);
  assert.strictEqual(compareVersions('2.2.5A', '2.2.5B'), -1);
  assert.strictEqual(compareVersions('2.2.5B', '2.2.4C'), 1);
  assert.strictEqual(compareVersions('2.2.4B', '2.2.4B'), 0);
  assert.strictEqual(compareVersions('2.2.4-B', '2.2.4B'), 0);
  assert.strictEqual(compareVersions('2.2.4', '2.2.4A'), -1);
  assert.strictEqual(compareVersions('2.3.0A', '2.2.9C'), 1);
  assert.strictEqual(compareVersions('2.2.10A', '2.2.9B'), 1);
});

test('isNewer: есть ли новая версия', () => {
  assert.strictEqual(isNewer('2.2.5A', '2.2.4B'), true);
  assert.strictEqual(isNewer('2.2.4C', '2.2.4B'), true);
  assert.strictEqual(isNewer('2.2.4B', '2.2.4B'), false);
  assert.strictEqual(isNewer('2.2.4A', '2.2.4B'), false);
});

test('pickAsset: Windows — exe', () => {
  const a = pickAsset(ASSETS, 'win32', 'x64');
  assert.strictEqual(a.name, 'EMBER.Launcher.Setup.2.2.4-B.exe');
});

test('pickAsset: Linux — AppImage раньше deb, deb раньше tar.gz', () => {
  assert.strictEqual(pickAsset(ASSETS, 'linux', 'x64').name, 'EMBER-Launcher-2.2.4-B-linux-x86_64.AppImage');
  const onlyDeb = ASSETS.filter(a => !a.name.includes('AppImage'));
  assert.strictEqual(pickAsset(onlyDeb, 'linux', 'x64').name, 'EMBER-Launcher-2.2.4-B-linux-amd64.deb');
  const onlyTgz = ASSETS.filter(a => !a.name.includes('AppImage') && !a.name.includes('.deb'));
  assert.strictEqual(pickAsset(onlyTgz, 'linux', 'x64').name, 'EMBER-Launcher-2.2.4-B-linux-x64.tar.gz');
});

test('pickAsset: macOS — dmg раньше zip, своя архитектура', () => {
  assert.strictEqual(pickAsset(ASSETS, 'darwin', 'arm64').name, 'EMBER-Launcher-2.2.4-B-mac-arm64.dmg');
  assert.strictEqual(pickAsset(ASSETS, 'darwin', 'x64').name, 'EMBER-Launcher-2.2.4-B-mac-x64.dmg');
  const onlyZip = ASSETS.filter(a => !a.name.includes('.dmg'));
  assert.strictEqual(pickAsset(onlyZip, 'darwin', 'arm64').name, 'EMBER-Launcher-2.2.4-B-mac-arm64.zip');
});

test('pickAsset: нет подходящего ассета — null', () => {
  assert.strictEqual(pickAsset(ASSETS.filter(a => a.name.includes('.exe')), 'linux', 'x64'), null);
  assert.strictEqual(pickAsset(null, 'win32', 'x64'), null);
  assert.strictEqual(pickAsset([], 'win32', 'x64'), null);
});

test('updateInfo: формирование информации об обновлении', () => {
  const rel = {
    tag_name: '2.2.4C',
    html_url: 'https://github.com/blddv/Ember-Launcher/releases/tag/2.2.4C',
    assets: ASSETS,
  };
  const info = updateInfo(rel, '2.2.4B', 'win32', 'x64');
  assert.strictEqual(info.available, true);
  assert.strictEqual(info.latest, '2.2.4C');
  assert.strictEqual(info.current, '2.2.4B');
  assert.strictEqual(info.asset.name, 'EMBER.Launcher.Setup.2.2.4-B.exe');
  assert.strictEqual(info.url, 'https://github.com/blddv/Ember-Launcher/releases/tag/2.2.4C');
  const same = updateInfo({ tag_name: '2.2.4B', assets: ASSETS }, '2.2.4B', 'win32', 'x64');
  assert.strictEqual(same.available, false);
});

test('verifyChecksum: поиск хэша по имени файла', () => {
  const ha = 'a'.repeat(64);
  const hb = 'b'.repeat(64);
  const text = [
    `${ha} EMBER-Launcher-2.2.4-B-linux-amd64.deb`,
    `${hb} EMBER.Launcher.Setup.2.2.4-B.exe`,
    '',
  ].join('\n');
  assert.strictEqual(verifyChecksum(text, 'EMBER-Launcher-2.2.4-B-linux-amd64.deb'), ha);
  assert.strictEqual(verifyChecksum(text, 'EMBER.Launcher.Setup.2.2.4-B.exe'), hb);
  assert.strictEqual(verifyChecksum(text, 'нет такого файла'), null);
  assert.strictEqual(verifyChecksum('', 'anything'), null);
  assert.strictEqual(verifyChecksum('не hash', 'EMBER.Launcher.Setup.2.2.4-B.exe'), null);
  assert.strictEqual(verifyChecksum('короткий-хэш EMBER.Launcher.Setup.2.2.4-B.exe', 'EMBER.Launcher.Setup.2.2.4-B.exe'), null);
});

test('planInstall: план установки по платформе', () => {
  assert.strictEqual(planInstall({ platform: 'win32', fileName: 'x.exe' }).method, 'nsis');
  assert.strictEqual(planInstall({ platform: 'linux', appImagePath: '/opt/app.AppImage', fileName: 'x.AppImage' }).method, 'appimage');
  assert.strictEqual(planInstall({ platform: 'linux', appImagePath: '', fileName: 'x.AppImage' }).method, 'manual');
  assert.strictEqual(planInstall({ platform: 'darwin', fileName: 'x.dmg' }).method, 'manual');
});

test('PlanInstall: .deb без прав root не превращается в «установщик», с ними — ставится', () => {
  const plain = planInstall({ platform: 'linux', fileName: 'EMBER-Launcher-2.2.4-B-linux-amd64.deb' });
  assert.strictEqual(plain.method, 'manual');
  assert.strictEqual(plain.auto, false);
  const elevated = planInstall({ platform: 'linux', fileName: 'EMBER-Launcher-2.2.4-B-linux-amd64.deb', canElevate: true });
  assert.strictEqual(elevated.method, 'deb');
  assert.strictEqual(elevated.auto, true);
});

test('planInstall: tar.gz распаковывается, а не «открывается установщиком»', () => {
  const p = planInstall({ platform: 'linux', fileName: 'EMBER-Launcher-2.2.4-B-linux-x64.tar.gz' });
  assert.strictEqual(p.method, 'tarball');
  assert.strictEqual(p.auto, true);
  assert.match(p.label, /Распаковать/);
});

test('неизвестный формат на Linux: ручной режим, без обещания установки', () => {
  const p = planInstall({ platform: 'linux', fileName: 'notes.txt' });
  assert.strictEqual(p.format, 'unknown');
  assert.strictEqual(p.method, 'manual');
});

test('assetFormat: форматы релизных файлов', () => {
  assert.strictEqual(assetFormat('EMBER-Launcher-2.2.4-B-linux-x86_64.AppImage'), 'appimage');
  assert.strictEqual(assetFormat('EMBER-Launcher-2.2.4-B-linux-amd64.deb'), 'deb');
  assert.strictEqual(assetFormat('EMBER-Launcher-2.2.4-B-linux-x64.tar.gz'), 'tarball');
  assert.strictEqual(assetFormat('EMBER.Launcher.Setup.2.2.4-B.exe'), 'exe');
  assert.strictEqual(assetFormat('EMBER-Launcher-2.2.4-B-mac-arm64.dmg'), 'dmg');
});

test('detectAppImage: только существующий файл, без призрачных путей', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ember-appimage-'));
  const image = path.join(dir, 'EMBER.AppImage');
  fs.writeFileSync(image, 'x');
  // APPIMAGE указывает на существующий файл
  assert.strictEqual(detectAppImage({ env: { APPIMAGE: image }, execPath: '/usr/bin/electron', exists: fs.existsSync }), image);
  // Переменная устарела / файл удалён — не возвращаем путь, иначе «установщик» несуществующий
  assert.strictEqual(detectAppImage({ env: { APPIMAGE: path.join(dir, 'gone.AppImage') }, execPath: '/usr/bin/electron', exists: fs.existsSync }), '');
  // Портативный запуск: процесс и есть AppImage
  assert.strictEqual(detectAppImage({ env: {}, execPath: image, exists: fs.existsSync }), image);
  // Обычная сборка (.deb / из исходников) — образа нет
  assert.strictEqual(detectAppImage({ env: {}, execPath: '/usr/bin/electron', exists: fs.existsSync }), '');
});

test('debCommand: ставит через pkexec, без него требует SUDO_ASKPASS', () => {
  const exists = p => p === '/usr/bin/pkexec' || p === '/usr/bin/apt-get';
  const cmd = debCommand('/tmp/app.deb', { exists, env: {} });
  assert.strictEqual(cmd.cmd, 'pkexec');
  assert.deepStrictEqual(cmd.args, ['apt-get', 'install', '-y', '/tmp/app.deb']);
  assert.strictEqual(debCommand('/tmp/app.deb', { exists: p => p === '/usr/bin/apt-get', env: {} }), null);
  const sudo = debCommand('/tmp/app.deb', { exists: p => p === '/usr/bin/apt-get', env: { SUDO_ASKPASS: '/x' } });
  assert.strictEqual(sudo.cmd, 'sudo');
});

test('installUpdate: AppImage заменяется с сохранением прав, без образа — честная ошибка', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ember-update-'));
  const target = path.join(dir, 'EMBER.AppImage');
  const file = path.join(dir, 'new.AppImage');
  fs.writeFileSync(target, 'old');
  fs.chmodSync(target, 0o755);
  fs.writeFileSync(file, 'new');
  assert.strictEqual(installUpdate({ platform: 'linux', appImagePath: target, assetName: 'x.AppImage' }, { file }).ok, true);
  assert.strictEqual(fs.readFileSync(target, 'utf8'), 'new');
  assert.ok(fs.statSync(target).mode & 0o100, 'иначе обновлённый AppImage не запустится');
  // Образа нет (.deb/исходники): не делаем вид, что установка автоматическая
  const none = installUpdate({ platform: 'linux', appImagePath: '', assetName: 'x.AppImage' }, { file });
  assert.strictEqual(none.ok, true);
  assert.strictEqual(none.method, 'manual');
  assert.match(none.message, /AppImage/);
  // Файл не скачан — ничего не запускаем
  assert.strictEqual(installUpdate({ platform: 'win32', assetName: 'x.exe' }, { file: '' }).ok, false);
});

test('tarballTarget: имя новой папки из имени архива', () => {
  const dest = tarballTarget('/tmp/EMBER-Launcher-2.2.4-B-linux-x64.tar.gz', { base: '/home/user/.local/opt' });
  assert.strictEqual(dest, '/home/user/.local/opt/EMBER-Launcher-2.2.4-B-linux-x64');
});

test('replaceAppImage: rename вместо копирования поверх занятого образа', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ember-replace-'));
  const target = path.join(dir, 'EMBER.AppImage');
  const file = path.join(dir, 'ember-update-EMBER-AppImage');
  fs.writeFileSync(target, 'old');
  fs.chmodSync(target, 0o755);
  fs.writeFileSync(file, 'new');
  const r = replaceAppImage(file, target);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(fs.readFileSync(target, 'utf8'), 'new');
  assert.ok(fs.statSync(target).mode & 0o100, 'обновлённый образ должен остаться исполняемым');
  assert.ok(!fs.existsSync(file), 'временный файл переименован, а не оставлен рядом');
});

test('replaceAppImage: ETXTBSY не превращается в «text file is busy»', () => {
  const fake = {
    statSync: () => ({ mode: 0o755 }),
    renameSync: () => { const e = new Error('ETXTBSY: text file is busy'); e.code = 'ETXTBSY'; throw e; },
    copyFileSync: () => { throw new Error('EBUSY'); },
    chmodSync: () => {},
    rmSync: () => {},
  };
  const r = replaceAppImage('/tmp/new.AppImage', '/opt/EMBER.AppImage', { fs: fake });
  assert.strictEqual(r.ok, false);
  assert.match(r.message, /AppImage не заменён автоматически/);
  assert.match(r.message, /\/opt\/EMBER\.AppImage/, 'путь подсказываем — файл искать не надо');
  assert.doesNotMatch(r.message, /text file is busy/);
});

test('replaceAppImage: перенос между разделами (EXDEV) оставляет рабочий образ', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ember-xdev-'));
  const target = path.join(dir, 'EMBER.AppImage');
  const file = path.join(dir, 'down.AppImage');
  fs.writeFileSync(target, 'old');
  fs.chmodSync(target, 0o755);
  fs.writeFileSync(file, 'new');
  let first = true;
  const fsImpl = {
    statSync: (...a) => fs.statSync(...a),
    chmodSync: (...a) => fs.chmodSync(...a),
    rmSync: (...a) => fs.rmSync(...a),
    copyFileSync: (...a) => fs.copyFileSync(...a),
    renameSync: (a, b) => {
      if (first) { first = false; const e = new Error('EXDEV'); e.code = 'EXDEV'; throw e; }
      return fs.renameSync(a, b);
    },
  };
  const r = replaceAppImage(file, target, { fs: fsImpl });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(fs.readFileSync(target, 'utf8'), 'new');
  assert.ok(fs.statSync(target).mode & 0o100);
});

test('скачанное обновление лежит в папке данных, а не в системном tmp', () => {
  // tmp чистится системой — пользователь должен найти образ, чтобы поставить вручную.
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'ipc-update.js'), 'utf8');
  assert.match(src, /dir:\s*path\.join\(dirs\.base, 'downloads'\)/);
  // «Показать файл» подсвечивает файл, а не запускает AppImage через openPath.
  assert.match(src, /showItemInFolder\(file\)/);
  const app = fs.readFileSync(path.join(__dirname, '..', 'src', 'ipc-app.js'), 'utf8');
  assert.match(app, /files:open[\s\S]{0,400}showItemInFolder\(target\)/);
});
