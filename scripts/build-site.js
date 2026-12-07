// Сборка статики мини-сайта: разметка из api/index.js -> dist/index.html.
//
// Страницу отдаёт функция api/index.js; здесь та же разметка выгружается в dist/
// для статического хостинга и локальной проверки.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const to = path.join(root, 'dist');

fs.rmSync(to, { recursive: true, force: true });
fs.mkdirSync(to, { recursive: true });
fs.writeFileSync(path.join(to, 'index.html'), require(path.join(root, 'api', 'index.js')).PAGE);

console.log('Сайт собран в dist/:', fs.readdirSync(to).join(', '));
