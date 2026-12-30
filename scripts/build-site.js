// Сборка статики мини-сайта: site/index.html -> dist/index.html.
//
// Страница — один файл без сборщиков, поэтому «сборка» это копирование. Если
// site/ нет (например, в деплой приехал уже готовый dist/), скрипт ничего не
// трогает и завершается успешно — так настройки проекта одинаково годятся и
// для репозитория, и для ручной выкладки готовых файлов.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const source = path.join(root, 'site', 'index.html');
const to = path.join(root, 'dist');

if (!fs.existsSync(source)) {
  if (fs.existsSync(path.join(to, 'index.html'))) {
    console.log('site/ нет — оставляю готовый dist/ как есть');
    process.exit(0);
  }
  console.error('Нет ни site/index.html, ни dist/index.html — собирать нечего');
  process.exit(1);
}

fs.rmSync(to, { recursive: true, force: true });
fs.mkdirSync(to, { recursive: true });
fs.copyFileSync(source, path.join(to, 'index.html'));

console.log('Сайт собран в dist/:', fs.readdirSync(to).join(', '));
