import { stickerTypes } from "./stickers/pack.mjs";

const people = {
  arch: { name: 'Arch', email: 'arch@ngplus-chat.example' },
  cc: { name: 'CC', email: 'cc@ngplus-chat.example' }
};
const firebaseConfig = {
  apiKey: 'AIzaSyB59clxAJP0X9pdxzkqQ4T_jq7YRzS2kFA',
  authDomain: 'tracker-478d0.firebaseapp.com',
  databaseURL: 'https://tracker-478d0-default-rtdb.firebaseio.com',
  projectId: 'tracker-478d0',
  storageBucket: 'tracker-478d0.firebasestorage.app',
  messagingSenderId: '462679487620',
  appId: '1:462679487620:web:69c4022eaacb5361307ed1'
};
const room = 'ngPlusChatV1';
const byId = (id) => document.getElementById(id);
const timeline = byId('timeline');
const messages = byId('messages');
const input = byId('message');
const send = byId('send');
const openStickers = byId('open-stickers');
const attach = byId('attach-photo');
const photoInput = byId('message-photo');
const photoDraft = byId('photo-draft');
const photoPreview = byId('photo-preview');
const removePhoto = byId('remove-photo');
const status = byId('status');
const profile = byId('profile');
const dialog = byId('avatar-dialog');
const fileInput = byId('avatar-file');
const reset = byId('avatar-reset');
const avatarStatus = byId('avatar-status');
const dayFormat = new Intl.DateTimeFormat('ru', { dateStyle: 'long' });
const timeFormat = new Intl.DateTimeFormat('ru', { hour: '2-digit', minute: '2-digit' });
const avatarPattern = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/;
const maxAvatarLength = 100000;
const maxPhotoLength = 600000;
const imageTypes = ['image/jpeg', 'image/png', 'image/webp'];

let role;
let avatars = {};
let connected = false;
let loaded = false;
let sending = false;
let preparingPhoto = false;
let attachedPhoto = '';
let avatarBusy = false;
let sendError = '';
let accessError = '';

function emptyState(title, copy) {
  byId('empty-title').textContent = title;
  byId('empty-copy').textContent = copy;
  byId('empty').hidden = messages.childElementCount > 0;
}

function setAvatar(element, name) {
  const value = avatars[name];
  if (typeof value === 'string' && value.length <= maxAvatarLength && avatarPattern.test(value)) {
    const photo = new Image();
    photo.alt = '';
    photo.addEventListener('error', () => {
      if (photo.parentNode === element) element.textContent = people[name].name[0];
    });
    photo.src = value;
    element.replaceChildren(photo);
  } else {
    element.textContent = people[name].name[0];
  }
}

function makeAvatar(name) {
  const element = document.createElement('span');
  element.className = 'avatar ' + name;
  element.dataset.avatar = name;
  element.setAttribute('aria-hidden', 'true');
  setAvatar(element, name);
  return element;
}

function updateComposer() {
  input.disabled = !role || !loaded || Boolean(accessError);
  attach.disabled = removePhoto.disabled = input.disabled || sending || preparingPhoto;
  openStickers.disabled = attach.disabled || !connected;
  send.disabled = attach.disabled || !connected || (!input.value.trim() && !attachedPhoto);
  status.textContent = accessError || sendError || (sending ? 'Отправляем…' :
    preparingPhoto ? 'Готовим фото…' :
    !connected ? 'Подключение к Firebase…' : loaded ? (role ? 'Подключено' : 'Гость · только просмотр') : 'Загружаем переписку…');
}

function fitInput() {
  input.style.height = 'auto';
  input.style.height = Math.min(135, input.scrollHeight + 2) + 'px';
}

function render(snapshot, photoObserver) {
  const follow = !loaded || timeline.scrollHeight - timeline.scrollTop - timeline.clientHeight < 100;
  const existing = new Map([...messages.children].map((node) => [node.dataset.key, node]));
  const ordered = [];
  let previousDay;
  snapshot.forEach((child) => {
    const item = child.val();
    const sticker = Number.isInteger(item?.sticker) && stickerTypes[item.sticker - 1];
    if (!item || !Object.hasOwn(people, item.author) || (typeof item.text !== 'string' && item.hasPhoto !== true && !sticker) ||
        !Number.isFinite(item.createdAt)) return;
    const date = new Date(item.createdAt);
    if (Number.isNaN(date.getTime())) return;
    const day = date.toDateString();
    if (day !== previousDay) {
      const key = 'day:' + day;
      const divider = existing.get(key) || document.createElement('div');
      divider.className = 'day';
      divider.dataset.key = key;
      divider.textContent = dayFormat.format(date);
      ordered.push(divider);
      previousDay = day;
    }

    const key = 'message:' + child.key;
    let entry = existing.get(key);
    if (!entry) {
      entry = document.createElement('article');
      entry.dataset.key = key;
      entry.className = item.author === role ? 'entry mine' : 'entry';
      const bubble = document.createElement('div');
      bubble.className = 'bubble';
      const author = document.createElement('strong');
      author.className = 'by';
      author.textContent = people[item.author].name;
      bubble.append(author);
      if (sticker) {
        const image = makeSticker(item.sticker);
        image.className = "message-sticker";
        bubble.append(image);
      }
      if (item.hasPhoto === true) {
        const photo = document.createElement('button');
        photo.type = 'button';
        photo.className = 'message-photo';
        photo.disabled = true;
        photo.dataset.photo = child.key;
        photo.textContent = 'Загружаем фото…';
        bubble.append(photo);
        photoObserver.observe(photo);
      }
      if (item.text) {
        const body = document.createElement('p');
        body.className = 'text';
        body.textContent = item.text;
        bubble.append(body);
      }
      bubble.append(document.createElement('time'));
      entry.append(makeAvatar(item.author), bubble);
    }
    const time = entry.querySelector('time');
    time.dateTime = date.toISOString();
    time.textContent = timeFormat.format(date);
    ordered.push(entry);
  });

  const desired = new Set(ordered);
  for (const node of existing.values()) {
    if (!desired.has(node)) {
      const photo = node.querySelector('.message-photo');
      if (photo) photoObserver.unobserve(photo);
      node.remove();
    }
  }
  ordered.forEach((node, index) => {
    const current = messages.children[index];
    if (current !== node) messages.insertBefore(node, current || null);
  });
  emptyState('Здесь пока тихо', 'Отправьте первое сообщение.');
  if (follow) timeline.scrollTop = timeline.scrollHeight;
}

async function resizeAvatar(file) {
  const bitmap = await createImageBitmap(file);
  try {
    const size = Math.min(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 192;
    const context = canvas.getContext('2d');
    context.fillStyle = '#202827';
    context.fillRect(0, 0, 192, 192);
    context.drawImage(bitmap, (bitmap.width - size) / 2, (bitmap.height - size) / 2, size, size, 0, 0, 192, 192);
    const value = canvas.toDataURL('image/jpeg', .85);
    if (value.length > maxAvatarLength || !avatarPattern.test(value)) throw new Error('avatar format');
    return value;
  } finally {
    bitmap.close();
  }
}

async function preparePhoto(file) {
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    for (const maxSide of [1200, 900, 640]) {
      const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const value = canvas.toDataURL('image/jpeg', .8);
      if (value.length <= maxPhotoLength && avatarPattern.test(value)) return value;
    }
    throw new Error('Photo too large');
  } finally {
    bitmap.close();
  }
}

function setAttachment(value) {
  attachedPhoto = value;
  photoDraft.hidden = !value;
  if (value) photoPreview.src = value;
  else photoPreview.removeAttribute('src');
}

function makeSticker(id) {
  const image = new Image();
  image.loading = 'lazy';
  image.src = './stickers/' + id + '.' + stickerTypes[id - 1];
  image.alt = 'Стикер ' + id;
  return image;
}

function bindActions(db, database) {
  const roomRef = database.ref(db, room);
  const chatRef = database.ref(db, room + '/messages');
  const avatarRef = role ? database.ref(db, room + '/avatars/' + role) : null;
  if (role) {
    profile.append(makeAvatar(role), ' ' + people[role].name);
    profile.setAttribute('aria-label', 'Настроить аватарку ' + people[role].name);
    profile.hidden = false;
  }
  profile.addEventListener('click', () => {
    byId('avatar-preview').replaceChildren(makeAvatar(role));
    if (!avatarBusy) avatarStatus.textContent = '';
    dialog.showModal();
  });

  const photoViewer = byId('photo-viewer');
  const fullPhoto = byId('full-photo');
  photoViewer.addEventListener('close', () => fullPhoto.removeAttribute('src'));

  async function loadPhoto(button) {
    try {
      const snapshot = await database.get(database.child(roomRef, 'photos/' + button.dataset.photo));
      const value = snapshot.val();
      if (typeof value !== 'string' || value.length > maxPhotoLength || !avatarPattern.test(value)) throw new Error('Invalid photo');
      const image = new Image();
      image.alt = 'Открыть фото';
      image.src = value;
      await image.decode();
      if (!button.isConnected) return;
      const scale = Math.min(1, 320 / Math.max(image.naturalWidth, image.naturalHeight));
      button.style.width = Math.max(1, Math.round(image.naturalWidth * scale)) + 'px';
      button.classList.add('photo-ready');
      button.replaceChildren(image);
      button.disabled = false;
      button.addEventListener('click', () => {
        fullPhoto.src = value;
        photoViewer.showModal();
      });
    } catch {
      button.textContent = 'Повторить загрузку фото';
      button.disabled = false;
      button.addEventListener('click', () => {
        button.disabled = true;
        button.textContent = 'Загружаем фото…';
        void loadPhoto(button);
      }, { once: true });
    }
  }

  const photoObserver = new IntersectionObserver((entries, observer) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer.unobserve(entry.target);
      void loadPhoto(entry.target);
    }
  }, { root: timeline, rootMargin: '160px' });

  const stickerPicker = byId('sticker-picker');
  const stickerGrid = byId('sticker-grid');
  openStickers.addEventListener('click', () => {
    if (!stickerGrid.childElementCount) {
      stickerTypes.forEach((_, index) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.sticker = index + 1;
        button.append(makeSticker(index + 1));
        stickerGrid.append(button);
      });
    }
    stickerPicker.showModal();
  });
  stickerGrid.addEventListener('click', async (event) => {
    const button = event.target.closest('button[data-sticker]');
    if (!button || openStickers.disabled) return;
    stickerPicker.close();
    sending = true;
    sendError = '';
    updateComposer();
    try {
      await database.set(database.push(chatRef), {
        author: role,
        sticker: Number(button.dataset.sticker),
        createdAt: database.serverTimestamp()
      });
      timeline.scrollTop = timeline.scrollHeight;
    } catch {
      sendError = 'Стикер не отправился. Попробуйте ещё раз.';
    } finally {
      sending = false;
      updateComposer();
    }
  });

  attach.addEventListener('click', () => photoInput.click());
  removePhoto.addEventListener('click', () => {
    setAttachment('');
    sendError = '';
    updateComposer();
    attach.focus();
  });
  photoInput.addEventListener('change', async () => {
    const [file] = photoInput.files;
    photoInput.value = '';
    if (!file || attach.disabled) return;
    if (!imageTypes.includes(file.type) || file.size > 15 * 1024 * 1024) {
      sendError = 'Выберите JPEG, PNG или WebP до 15 МБ.';
      updateComposer();
      return;
    }
    preparingPhoto = true;
    sendError = '';
    updateComposer();
    try {
      setAttachment(await preparePhoto(file));
    } catch {
      sendError = 'Не удалось открыть фото. Попробуйте другой файл.';
    } finally {
      preparingPhoto = false;
      updateComposer();
    }
  });

  input.addEventListener('input', () => {
    fitInput();
    sendError = '';
    updateComposer();
  });
  input.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing || event.keyCode === 229 ||
        !matchMedia('(pointer: fine)').matches) return;
    event.preventDefault();
    if (!send.disabled) byId('composer').requestSubmit();
  });
  byId('composer').addEventListener('submit', async (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (send.disabled) return;
    const draft = input.value;
    sending = true;
    sendError = '';
    updateComposer();
    try {
      const key = database.push(chatRef).key;
      const message = { author: role, createdAt: database.serverTimestamp() };
      if (text) message.text = text;
      if (attachedPhoto) message.hasPhoto = true;
      const updates = { ['messages/' + key]: message };
      if (attachedPhoto) updates['photos/' + key] = attachedPhoto;
      await database.update(roomRef, updates);
      setAttachment('');
      if (input.value === draft) input.value = '';
      fitInput();
      timeline.scrollTop = timeline.scrollHeight;
    } catch {
      sendError = 'Сообщение не отправилось. Попробуйте ещё раз.';
    } finally {
      sending = false;
      updateComposer();
    }
  });

  async function saveAvatar(file) {
    if (avatarBusy) return;
    if (!connected || accessError) {
      avatarStatus.textContent = 'Дождитесь подключения к чату.';
      return;
    }
    avatarBusy = true;
    fileInput.disabled = reset.disabled = true;
    fileInput.closest('label').classList.add('busy');
    avatarStatus.textContent = 'Сохраняем…';
    try {
      await database.set(avatarRef, file ? await resizeAvatar(file) : null);
      avatarStatus.textContent = file ? 'Аватарка сохранена.' : 'Аватарка сброшена.';
    } catch {
      avatarStatus.textContent = 'Не удалось сохранить аватарку.';
    } finally {
      avatarBusy = false;
      fileInput.disabled = reset.disabled = false;
      fileInput.closest('label').classList.remove('busy');
    }
  }

  fileInput.addEventListener('change', () => {
    const [file] = fileInput.files;
    fileInput.value = '';
    if (!file) return;
    if (!imageTypes.includes(file.type) || file.size > 10 * 1024 * 1024) {
      avatarStatus.textContent = 'Выберите JPEG, PNG или WebP до 10 МБ.';
      return;
    }
    void saveAvatar(file);
  });
  reset.addEventListener('click', () => void saveAvatar(null));

  function denied() {
    accessError = 'Нет доступа к чату. Проверьте настройки Firebase.';
    emptyState('Чат недоступен', accessError);
    updateComposer();
  }

  database.onValue(database.ref(db, '.info/connected'), (snapshot) => {
    connected = snapshot.val() === true;
    updateComposer();
  });
  database.onValue(database.ref(db, room + '/avatars'), (snapshot) => {
    avatars = snapshot.val() || {};
    for (const element of document.querySelectorAll('[data-avatar]')) setAvatar(element, element.dataset.avatar);
  }, denied);
  database.onValue(database.query(chatRef, database.orderByChild('createdAt'), database.limitToLast(200)), (snapshot) => {
    render(snapshot, photoObserver);
    loaded = true;
    updateComposer();
  }, denied);
}

async function start() {
  if (location.protocol === 'file:') {
    emptyState('Откройте чат через сайт', 'Персональные ссылки будут работать на GitHub Pages или локальном веб-сервере.');
    status.textContent = 'Локальный файл';
    return;
  }

  const params = new URLSearchParams(location.hash.slice(1));
  const requested = params.get('as');
  const key = params.get('key');
  if (location.hash && (!Object.hasOwn(people, requested) || !key)) {
    emptyState('Ссылка неполная', 'Откройте полную персональную ссылку Arch или CC.');
    status.textContent = 'Требуется ссылка';
    return;
  }

  if (requested) emptyState('Подключаемся…', 'Входим как ' + people[requested].name + '.');

  try {
    const [appSdk, authSdk, database] = await Promise.all([
      import('https://www.gstatic.com/firebasejs/12.7.0/firebase-app.js'),
      import('https://www.gstatic.com/firebasejs/12.7.0/firebase-auth.js'),
      import('https://www.gstatic.com/firebasejs/12.7.0/firebase-database.js')
    ]);
    const app = appSdk.initializeApp(firebaseConfig);
    const auth = authSdk.getAuth(app);
    await authSdk.setPersistence(auth, authSdk.browserSessionPersistence);
    await auth.authStateReady();
    let user = auth.currentUser;
    if (requested) {
      ({ user } = await authSdk.signInWithEmailAndPassword(auth, people[requested].email, key));
      history.replaceState(null, '', location.pathname + location.search);
    }
    role = Object.keys(people).find((name) => people[name].email === user?.email);
    byId('composer').classList.toggle('read-only', !role);
    emptyState('Подключаемся…', 'Загружаем переписку.');
    updateComposer();
    bindActions(database.getDatabase(app), database);
  } catch (error) {
    const invalid = ['auth/invalid-credential', 'auth/invalid-login-credentials', 'auth/user-disabled', 'auth/wrong-password'].includes(error?.code);
    emptyState('Не удалось войти', invalid ? 'Проверьте персональную ссылку.' : 'Проверьте подключение и настройки Firebase, затем обновите страницу.');
    status.textContent = 'Ошибка входа';
  }
}

void start();
