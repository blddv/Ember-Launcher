// Сборка статики мини-сайта: site/index.html -> dist/index.html.
//
// Страница — один файл без сборщиков. Скрипт нужен, чтобы положить её в dist/
// для локальной проверки и для статических хостингов.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const to = path.join(root, 'dist');

fs.rmSync(to, { recursive: true, force: true });
fs.mkdirSync(to, { recursive: true });
fs.copyFileSync(path.join(root, 'site', 'index.html'), path.join(to, 'index.html'));

console.log('Сайт собран в dist/:', fs.readdirSync(to).join(', '));
