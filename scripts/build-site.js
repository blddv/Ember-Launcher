// Сборка статики мини-сайта: site/page.js -> dist/index.html.
//
// Разметка живёт в site/page.js: тот же файл отдаёт функция api/index.js, так
// что страница работает и без статики. Здесь она просто выгружается в dist/ для
// любого статического хостинга и для проверки локально.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const to = path.join(root, 'dist');

fs.rmSync(to, { recursive: true, force: true });
fs.mkdirSync(to, { recursive: true });
fs.writeFileSync(path.join(to, 'index.html'), require(path.join(root, 'site', 'page.js')));

console.log('Сайт собран в dist/:', fs.readdirSync(to).join(', '));
