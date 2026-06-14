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
const MAX_MESSAGES = 100;

// Подключение к Twitch
const client = new tmi.Client({ channels: [CHANNEL] });
client.connect().catch(err => {
  console.error('Ошибка подключения к Twitch:', err);
  process.exit(1);
});

client.on('message', (channel, tags, message, self) => {
  if (self) return;
  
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
    messages.shift();
  }
});

console.log(`Подключен к каналу: ${CHANNEL}`);

// Сервер
const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  
  // raw.html - чистый чат для iframe
  if (url.pathname === '/raw.html') {
    let chatHTML = '';
    
    for (const msg of messages) {
    let badges = '';

    // URL оригинальных бейджей Twitch
    const badgeUrls = {
      broadcaster: 'https://static-cdn.jtvnw.net/badges/v1/5527c58c-fb7d-422d-b71b-f309dcb85cc1/1',
      moderator: 'https://static-cdn.jtvnw.net/badges/v1/3267646d-33f0-4b17-b3df-f923a41db1d0/1',
      vip: 'https://static-cdn.jtvnw.net/badges/v1/b817aba4-fad8-49e2-b88a-7cc744dfa6ec/1',
      subscriber: 'https://static-cdn.jtvnw.net/badges/v1/5d9f2208-5dd8-11e9-8cf2-c7f8d15e4c1a/1',
      founder: 'https://static-cdn.jtvnw.net/badges/v1/511b78a9-ab37-472f-9569-457753bbe7d3/1',
      turbo: 'https://static-cdn.jtvnw.net/badges/v1/bd444ec6-8f34-4bf8-91f4-af1e3428d80f/1'
    };

    if (msg.badges.broadcaster) badges += `<img class="badge" src="${badgeUrls.broadcaster}" alt="👑">`;
    if (msg.badges.moderator) badges += `<img class="badge" src="${badgeUrls.moderator}" alt="⚔️">`;
    if (msg.badges.vip) badges += `<img class="badge" src="${badgeUrls.vip}" alt="💎">`;
    if (msg.badges.founder) badges += `<img class="badge" src="${badgeUrls.founder}" alt="🔨">`;
    if (msg.badges.subscriber) {
      // Если есть количество месяцев саба
      const months = msg.badges.subscriber;
      if (months > 0 && months < 3) {
        badges += `<img class="badge" src="https://static-cdn.jtvnw.net/badges/v1/5d9f2208-5dd8-11e9-8cf2-c7f8d15e4c1a/1" alt="⭐">`;
      } else if (months >= 3 && months < 6) {
        badges += `<img class="badge" src="https://static-cdn.jtvnw.net/badges/v1/5d9f2208-5dd8-11e9-8cf2-c7f8d15e4c1a/2" alt="⭐">`;
      } else if (months >= 6 && months < 12) {
        badges += `<img class="badge" src="https://static-cdn.jtvnw.net/badges/v1/5d9f2208-5dd8-11e9-8cf2-c7f8d15e4c1a/3" alt="⭐">`;
      } else {
        badges += `<img class="badge" src="https://static-cdn.jtvnw.net/badges/v1/5d9f2208-5dd8-11e9-8cf2-c7f8d15e4c1a/3" alt="⭐">`;
      }
    }
    if (msg.badges.turbo) badges += `<img class="badge" src="${badgeUrls.turbo}" alt="🚀">`;
    if (msg.isFirstMessage) badges += `<span class="badge first">🆕</span>`;
      
      const emotedMessage = parseEmotes(msg.message, msg.emotes);
      
      chatHTML += `
        <div class="msg" data-id="${msg.id}">
          <span class="badges">${badges}</span>
          <span class="name" style="color:${msg.color}">${escapeHtml(msg.username)}</span>
          <span class="sep">:</span>
          <span class="text">${emotedMessage}</span>
        </div>`;
    }
    
    const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>
*{margin:0;padding:0;box-sizing:border-box}
body{
  background:transparent;
  font-family:Arial,sans-serif;
  font-size:16px;
  line-height:1.4;
  overflow:hidden;
  color:#fff;
}
#chat{
  position:fixed;
  top:0;
  left:0;
  right:0;
  padding:4px;
  display:flex;
  flex-direction:column;
}
.msg{
  word-wrap:break-word;
  padding:2px 0;
  order:1;
}
.name{font-weight:bold}
.sep{color:#aaa;margin:0 3px}
.badge{width:18px;height:18px;vertical-align:middle;margin-right:2px}
.emote{height:1.2em;vertical-align:middle;margin:0 1px}
</style>
</head>
<body>
<div id="chat">${chatHTML}</div>
<script>
setInterval(()=>location.reload(),2000);
</script>
</body>
</html>`;
    
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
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
    result += `<img class="emote" src="${pos.url}" alt="">`;
    last = pos.end + 1;
  }
  result += escapeHtml(message.slice(last));
  
  return result;
}