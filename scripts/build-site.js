// Сборка статики мини-сайта: site/ -> dist/.
//
// На Vercel проект собран «без фреймворка»: скрипт только копирует страницу в
// dist/, никаких зависимостей не нужно. Так же его можно запустить локально —
// получится папка, которую можно отдать любым статическим сервером.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const from = path.join(root, 'site');
const to = path.join(root, 'dist');

fs.rmSync(to, { recursive: true, force: true });
fs.mkdirSync(to, { recursive: true });

for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
  if (!entry.isFile()) continue;
  fs.copyFileSync(path.join(from, entry.name), path.join(to, entry.name));
}

console.log('Сайт собран в dist/:', fs.readdirSync(to).join(', '));
