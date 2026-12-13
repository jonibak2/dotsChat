import { randomBytes } from 'node:crypto';

const address = process.argv[2];
let url;
try {
  url = new URL(address);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname))) {
    throw new Error('Invalid protocol');
  }
  if (url.username || url.password || url.search || url.hash) throw new Error('Invalid URL');
} catch {
  console.error('Использование: node make-links.mjs https://USERNAME.github.io/REPO/');
  process.exit(1);
}

for (const role of ['arch', 'cc']) {
  const password = randomBytes(24).toString('base64url');
  url.hash = new URLSearchParams({ as: role, key: password }).toString();
  console.log(role === 'arch' ? 'Arch' : 'CC');
  console.log('Email: ' + role + '@ngplus-chat.example');
  console.log('Пароль: ' + password);
  console.log('Ссылка: ' + url.href + '\n');
}
