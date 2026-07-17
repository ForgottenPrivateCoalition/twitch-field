const tmi = require('tmi.js');
const http = require('http');
const fs = require('fs');
const path = require('path');

// Загружаем .env
const envPath = path.join(__dirname, '.env');
if (fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, 'utf8');
  envContent.split('\n').forEach(line => {
    const [key, ...values] = line.split('=');
    if (key && values.length) {
      process.env[key.trim()] = values.join('=').trim();
    }
  });
}

const CHANNEL = process.env.CHANNEL || 'стримерша';
const PORT = process.env.PORT || 7444;

const messages = [];
const MAX_MESSAGES = 10000;
let hasNewMessages = false;
let lastUpdateTime = Date.now();
let deletedMessageIds = new Set(); // Храним ID удаленных сообщений

function logMessage(channel, username, message) {
  const now = new Date();
  const day = String(now.getDate()).padStart(2, '0');
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const seconds = String(now.getSeconds()).padStart(2, '0');
  
  console.log(`[${day}-${hours}-${minutes}-${seconds}] [${channel}] ${username}: ${message}`);
}

function logDeletion(channel, username, message, messageId) {
  const now = new Date();
  const day = String(now.getDate()).padStart(2, '0');
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const seconds = String(now.getSeconds()).padStart(2, '0');
  
  console.log(`[${day}-${hours}-${minutes}-${seconds}] [${channel}] 🗑️ УДАЛЕНО (${username}): ${message} [ID: ${messageId}]`);
}

// Подключение к Twitch
const client = new tmi.Client({ channels: [CHANNEL] });
client.connect().catch(err => {
  console.error('Ошибка подключения к Twitch:', err);
  process.exit(1);
});

// Debug function - set to true to enable test messages
const DEBUG_MODE = false;

function startDebugMessages() {
  if (!DEBUG_MODE) return;
  
  const debugUsers = ["John", "Ali", "Maria"];
  const debugMessages = [
    'Привет',
    'Hello world',
    'Что делаешь? у меня сегодня стрим совместно с тобой.'
  ];
  
  setInterval(() => {
    const randomUser = debugUsers[Math.floor(Math.random() * debugUsers.length)];
    const randomMessage = debugMessages[Math.floor(Math.random() * debugMessages.length)];
    
    messages.push({
      id: `debug-${Date.now()}-${Math.random()}`,
      username: randomUser,
      message: randomMessage,
      color: '#ffffff',
      badges: {},
      emotes: {},
      isFirstMessage: false,
      timestamp: new Date().toISOString()
    });
    
    if (messages.length > MAX_MESSAGES) {
      messages.shift();
    }
    
    hasNewMessages = true;
    lastUpdateTime = Date.now();
    
    logMessage(CHANNEL, randomUser, randomMessage);
  }, 1000);
}

startDebugMessages();

// Обработка новых сообщений
client.on('message', (channel, tags, message, self) => {
  if (self) return;

  const username = tags['display-name'] || tags.username;
  logMessage(channel.replace('#', ''), username, message);
  
  messages.push({
    id: tags.id,
    username: tags['display-name'] || tags.username,
    message: message,
    color: tags.color || '#ffffff',
    badges: tags.badges || {},
    emotes: tags.emotes || {},
    isFirstMessage: tags['first-msg'] || false,
    timestamp: new Date().toISOString()
  });
  
  if (messages.length > MAX_MESSAGES) {
    const removed = messages.shift();
    if (removed) {
      deletedMessageIds.add(removed.id);
      // Очищаем старые ID удаленных сообщений
      if (deletedMessageIds.size > 1000) {
        deletedMessageIds.clear();
      }
    }
  }
  
  hasNewMessages = true;
  lastUpdateTime = Date.now();
});

// Обработка удаления сообщений
client.on('messagedeleted', (channel, username, deletedMessage, userstate) => {
  const channelName = channel.replace('#', '');
  const messageId = userstate['target-msg-id'];
  
  logDeletion(channelName, username, deletedMessage, messageId);
  
  // Добавляем ID удаленного сообщения в список
  if (messageId) {
    deletedMessageIds.add(messageId);
    
    // Также удаляем сообщение из массива, если оно там есть
    const index = messages.findIndex(msg => msg.id === messageId);
    if (index !== -1) {
      messages.splice(index, 1);
      console.log(`[${channelName}] 🗑️ Сообщение удалено из чата (ID: ${messageId})`);
    }
  }
  
  hasNewMessages = true;
  lastUpdateTime = Date.now();
});

console.log(`Подключен к каналу: ${CHANNEL}`);
console.log('Слежение за удалением сообщений активно');

// Функция для генерации HTML с учетом удаленных сообщений
function generateRawHTML() {
  let chatHTML = '';
  
  const displayMessages = messages.slice(-100);
  
  for (const msg of displayMessages) {
    let badges = '';

    const badgeUrls = {
      broadcaster: 'https://static-cdn.jtvnw.net/badges/v1/5527c58c-fb7d-422d-b71b-f309dcb85cc1/1',
      moderator: 'https://static-cdn.jtvnw.net/badges/v1/3267646d-33f0-4b17-b3df-f923a41db1d0/1',
      vip: 'https://static-cdn.jtvnw.net/badges/v1/b817aba4-fad8-49e2-b88a-7cc744dfa6ec/1',
      subscriber: 'https://static-cdn.jtvnw.net/badges/v1/5d9f2208-5dd8-11e9-8cf2-c7f8d15e4c1a/1',
      founder: 'https://static-cdn.jtvnw.net/badges/v1/511b78a9-ab37-472f-9569-457753bbe7d3/1',
      turbo: 'https://static-cdn.jtvnw.net/badges/v1/bd444ec6-8f34-4bf8-91f4-af1e3428d80f/1'
    };

    if (msg.badges.broadcaster) badges += `<img class="raw-badge" src="${badgeUrls.broadcaster}" alt="👑">`;
    if (msg.badges.moderator) badges += `<img class="raw-badge" src="${badgeUrls.moderator}" alt="⚔️">`;
    if (msg.badges.vip) badges += `<img class="raw-badge" src="${badgeUrls.vip}" alt="💎">`;
    if (msg.badges.founder) badges += `<img class="raw-badge" src="${badgeUrls.founder}" alt="🔨">`;
    if (msg.badges.subscriber) {
      const months = msg.badges.subscriber;
      if (months > 0 && months < 3) {
        badges += `<img class="raw-badge" src="https://static-cdn.jtvnw.net/badges/v1/5d9f2208-5dd8-11e9-8cf2-c7f8d15e4c1a/1" alt="⭐">`;
      } else if (months >= 3 && months < 6) {
        badges += `<img class="raw-badge" src="https://static-cdn.jtvnw.net/badges/v1/5d9f2208-5dd8-11e9-8cf2-c7f8d15e4c1a/2" alt="⭐">`;
      } else if (months >= 6 && months < 12) {
        badges += `<img class="raw-badge" src="https://static-cdn.jtvnw.net/badges/v1/5d9f2208-5dd8-11e9-8cf2-c7f8d15e4c1a/3" alt="⭐">`;
      } else {
        badges += `<img class="raw-badge" src="https://static-cdn.jtvnw.net/badges/v1/5d9f2208-5dd8-11e9-8cf2-c7f8d15e4c1a/3" alt="⭐">`;
      }
    }
    if (msg.badges.turbo) badges += `<img class="raw-badge" src="${badgeUrls.turbo}" alt="🚀">`;
    if (msg.isFirstMessage) badges += `<span class="raw-badge raw-first">🆕</span>`;
    
    const emotedMessage = parseEmotes(msg.message, msg.emotes);
    
    chatHTML += `
      <div class="raw-msg" data-id="${msg.id}">
        <span class="raw-badges">${badges}</span>
        <span class="raw-name" style="color:${msg.color}">${escapeHtml(msg.username)}</span>
        <span class="raw-sep">:</span>
        <span class="raw-text">${emotedMessage}</span>
      </div>`;
  }
  
  return chatHTML;
}

// Сервер
const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  
  // API для получения новых сообщений (с учетом удаленных)
// API для получения новых сообщений (с учетом удаленных)
if (url.pathname === '/messages') {
    const since = parseInt(url.searchParams.get('since')) || 0;
    const newMessages = messages.slice(since);
    
    const formattedMessages = newMessages
      .filter(msg => !deletedMessageIds.has(msg.id)) // Фильтруем удаленные
      .map(msg => {
        let badges = '';
        
        const badgeUrls = {
          broadcaster: 'https://static-cdn.jtvnw.net/badges/v1/5527c58c-fb7d-422d-b71b-f309dcb85cc1/1',
          moderator: 'https://static-cdn.jtvnw.net/badges/v1/3267646d-33f0-4b17-b3df-f923a41db1d0/1',
          vip: 'https://static-cdn.jtvnw.net/badges/v1/b817aba4-fad8-49e2-b88a-7cc744dfa6ec/1',
          subscriber: 'https://static-cdn.jtvnw.net/badges/v1/5d9f2208-5dd8-11e9-8cf2-c7f8d15e4c1a/1',
          founder: 'https://static-cdn.jtvnw.net/badges/v1/511b78a9-ab37-472f-9569-457753bbe7d3/1',
          turbo: 'https://static-cdn.jtvnw.net/badges/v1/bd444ec6-8f34-4bf8-91f4-af1e3428d80f/1'
        };
        
        if (msg.badges.broadcaster) badges += `<img class="raw-badge" src="${badgeUrls.broadcaster}" alt="👑">`;
        if (msg.badges.moderator) badges += `<img class="raw-badge" src="${badgeUrls.moderator}" alt="⚔️">`;
        if (msg.badges.vip) badges += `<img class="raw-badge" src="${badgeUrls.vip}" alt="💎">`;
        if (msg.badges.founder) badges += `<img class="raw-badge" src="${badgeUrls.founder}" alt="🔨">`;
        if (msg.badges.subscriber) {
          const months = msg.badges.subscriber;
          if (months > 0 && months < 3) {
            badges += `<img class="raw-badge" src="https://static-cdn.jtvnw.net/badges/v1/5d9f2208-5dd8-11e9-8cf2-c7f8d15e4c1a/1" alt="⭐">`;
          } else if (months >= 3 && months < 6) {
            badges += `<img class="raw-badge" src="https://static-cdn.jtvnw.net/badges/v1/5d9f2208-5dd8-11e9-8cf2-c7f8d15e4c1a/2" alt="⭐">`;
          } else if (months >= 6 && months < 12) {
            badges += `<img class="raw-badge" src="https://static-cdn.jtvnw.net/badges/v1/5d9f2208-5dd8-11e9-8cf2-c7f8d15e4c1a/3" alt="⭐">`;
          } else {
            badges += `<img class="raw-badge" src="https://static-cdn.jtvnw.net/badges/v1/5d9f2208-5dd8-11e9-8cf2-c7f8d15e4c1a/3" alt="⭐">`;
          }
        }
        if (msg.badges.turbo) badges += `<img class="raw-badge" src="${badgeUrls.turbo}" alt="🚀">`;
        if (msg.isFirstMessage) badges += `<span class="raw-badge raw-first">🆕</span>`;
        
        const emotedMessage = parseEmotes(msg.message, msg.emotes);
        
        return {
          id: msg.id,
          html: `<span class="raw-badges">${badges}</span>
                 <span class="raw-name" style="color:${msg.color}">${escapeHtml(msg.username)}</span>
                 <span class="raw-sep">:</span>
                 <span class="raw-text">${emotedMessage}</span>`
        };
      });
    
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ 
      messages: formattedMessages,
      deletedIds: Array.from(deletedMessageIds), // Отправляем список удаленных ID
      totalMessages: messages.length // Добавляем общее количество сообщений
    }));
    return;
  }
  
  // raw.html - чистый чат для iframe
// raw.html - чистый чат для iframe
if (url.pathname === '/raw.html') {
    const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<link rel="stylesheet" href="/styles.css">
</head>
<body>
<div id="raw-chat"></div>
<script>
const chatContainer = document.getElementById('raw-chat');
let lastMessageCount = 0;
let deletedIds = new Set();
let receivedMessageIds = new Set(); // Храним ID всех полученных сообщений

async function checkForUpdates() {
  try {
    const response = await fetch('/messages?since=' + lastMessageCount);
    const data = await response.json();
    
    // Обновляем список удаленных ID
    if (data.deletedIds) {
      for (const id of data.deletedIds) {
        deletedIds.add(id);
      }
    }
    
    // Удаляем сообщения с известными удаленными ID
    const messagesToRemove = chatContainer.querySelectorAll('[data-id]');
    messagesToRemove.forEach(msgDiv => {
      const msgId = msgDiv.getAttribute('data-id');
      if (deletedIds.has(msgId)) {
        msgDiv.style.animation = 'fadeOut 0.3s ease-out';
        receivedMessageIds.delete(msgId); // Убираем из полученных
        setTimeout(() => {
          if (msgDiv.parentNode) {
            msgDiv.remove();
          }
        }, 300);
      }
    });
    
    if (data.messages && data.messages.length > 0) {
      for (const msg of data.messages) {
        // Проверяем, не удалено ли уже это сообщение
        if (deletedIds.has(msg.id)) continue;
        // Проверяем, не показывали ли мы уже это сообщение
        if (receivedMessageIds.has(msg.id)) continue;
        
        receivedMessageIds.add(msg.id);
        
        const div = document.createElement('div');
        div.className = 'raw-msg raw-msg-new pulse';
        div.setAttribute('data-id', msg.id);
        div.innerHTML = msg.html;
        chatContainer.appendChild(div);
        
        // Запускаем анимацию выезда
        requestAnimationFrame(() => {
          div.classList.add('show');
        });
        
        // Убираем класс pulse после окончания анимации
        setTimeout(() => {
          div.classList.remove('pulse');
        }, 500);
        
        // Удаляем старые сообщения если больше 100
        while (chatContainer.children.length > 100) {
          const oldestMsg = chatContainer.firstChild;
          const oldestId = oldestMsg.getAttribute('data-id');
          if (oldestId) {
            receivedMessageIds.delete(oldestId);
          }
          oldestMsg.remove();
        }
      }
      
      // Плавная прокрутка вниз
      chatContainer.scrollTo({
        top: chatContainer.scrollHeight,
        behavior: 'smooth'
      });
    }
    
    // Обновляем счетчик на общее количество сообщений на сервере
    // Вместо простого увеличения, используем общее количество из ответа
    if (data.totalMessages !== undefined) {
      lastMessageCount = data.totalMessages;
    } else {
      // Запасной вариант: увеличиваем на количество новых сообщений
      lastMessageCount += (data.messages ? data.messages.length : 0);
    }
    
  } catch (err) {
    console.error('Ошибка получения обновлений:', err);
    setTimeout(() => location.reload(), 5000);
  }
}

// Первая загрузка
checkForUpdates();

setInterval(checkForUpdates, 100);
</script>
</body>
</html>`;
    
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
    return;
  }
  
  // API для проверки новых сообщений
  if (url.pathname === '/raw-check') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ 
      hasNew: hasNewMessages,
      lastUpdate: lastUpdateTime,
      deletedCount: deletedMessageIds.size
    }));
    return;
  }
  
  // settings/index.html
  if (url.pathname === '/index.html' || url.pathname === '/display.html' || url.pathname === '/') {
    const filePath = path.join(__dirname, 'settings', 'index.html');
    if (fs.existsSync(filePath)) {
      const html = fs.readFileSync(filePath, 'utf8');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
      return;
    }
  }
  
  // settings/styles.css
  if (url.pathname === '/styles.css') {
    const filePath = path.join(__dirname, 'settings', 'styles.css');
    if (fs.existsSync(filePath)) {
      const css = fs.readFileSync(filePath, 'utf8');
      res.writeHead(200, { 'Content-Type': 'text/css; charset=utf-8' });
      res.end(css);
      return;
    }
  }
  
  // 404
  res.writeHead(404);
  res.end('Not found');
});

server.listen(PORT, () => {
  console.log(`Сервер: http://localhost:${PORT}`);
  console.log(`Чат: http://localhost:${PORT}/raw.html`);
  console.log(`OBS: http://localhost:${PORT}/display.html`);
});

// Функции
function escapeHtml(text) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function parseEmotes(message, emotes) {
  if (!emotes || !Object.keys(emotes).length) return escapeHtml(message);
  
  const positions = [];
  for (const [id, ranges] of Object.entries(emotes)) {
    for (const range of ranges) {
      const [start, end] = range.split('-').map(Number);
      positions.push({
        start, end,
        url: `https://static-cdn.jtvnw.net/emoticons/v2/${id}/default/dark/1.0`
      });
    }
  }
  
  positions.sort((a, b) => a.start - b.start);
  
  let result = '';
  let last = 0;
  for (const pos of positions) {
    result += escapeHtml(message.slice(last, pos.start));
    result += `<img class="raw-emote" src="${pos.url}" alt="">`;
    last = pos.end + 1;
  }
  result += escapeHtml(message.slice(last));
  
  return result;
}