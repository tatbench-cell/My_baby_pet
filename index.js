const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const PORT = process.env.PORT || 3000;
const REDIS_URL = process.env.UPSTASH_REDIS_REST_URL || '';
const REDIS_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || '';

const memoryRooms = new Map();

async function getRoom(code) {
if (REDIS_URL && REDIS_TOKEN) {
try {
const res = await fetch(REDIS_URL + '/get/pet_room_' + code, {
headers: { Authorization: 'Bearer ' + REDIS_TOKEN }
});
const data = await res.json();
if (data && data.result) return JSON.parse(data.result);
} catch (e) {
console.error('Redis get error:', e);
}
}
return memoryRooms.get(code) || null;
}

async function saveRoom(code, room) {
memoryRooms.set(code, room);
if (REDIS_URL && REDIS_TOKEN) {
try {
await fetch(REDIS_URL + '/set/pet_room_' + code, {
method: 'POST',
headers: {
Authorization: 'Bearer ' + REDIS_TOKEN,
'Content-Type': 'application/json'
},
body: JSON.stringify(room)
});
} catch (e) {
console.error('Redis set error:', e);
}
}
}

function recalcState(room) {
const now = Date.now();
const elapsedHours = (now - room.lastTick) / (1000 * 60 * 60);

if (elapsedHours > 0) {
room.hunger = Math.max(0, Math.min(100, room.hunger - elapsedHours * 4));
room.happiness = Math.max(0, Math.min(100, room.happiness - elapsedHours * 3));
room.energy = Math.max(0, Math.min(100, room.energy + (room.isSleeping ? elapsedHours * 15 : -elapsedHours * 2.5)));
if (room.energy >= 100 && room.isSleeping) room.isSleeping = false;
room.lastTick = now;
}

// Взросление: 2 реальных дня  = +1 год жизни (плюс бонусные дни от ускорения)
const ageDays = Math.floor((now - room.bornAt) / (1000 * 60 * 60 * 48)) + (room.bonusYears || 0);
room.age = Math.max(1, 1 + ageDays);

// Сюжетная арка 18-летия: уходит на 2 дня (48 часов), затем возвращается с девушкой
if (room.age >= 18 && !room.storyTriggered) {
room.storyTriggered = true;
room.awayUntil = now + 48 * 60 * 60 * 1000;
room.hasGirlfriend = false;
room.log.unshift({
text: room.petName + ' исполнилось 18! Ушёл гулять во взрослую жизнь на 2 дня...',
time: now
});
}

if (room.storyTriggered && !room.hasGirlfriend && now >= room.awayUntil) {
room.hasGirlfriend = true;
const gfNames = ['Луна', 'Мия', 'Белла', 'Хлоя', 'Ася', 'Кира'];
room.gfName = gfNames[Math.floor(Math.random() * gfNames.length)];
room.log.unshift({
text: room.petName + ' вернулся домой не один! Знакомьтесь, его девушка — ' + room.gfName + ' ❤️',
time: now
});
}

room.isAway = Boolean(room.storyTriggered && !room.hasGirlfriend && now < room.awayUntil);
room.log = room.log.slice(0, 20);
return room;
}

function generateCode() {
return String(Math.floor(100000 + Math.random() * 900000));
}

io.on('connection', (socket) => {
socket.on('createRoom', async ({ petName, petType, userName }, cb) => {
const code = generateCode();
const now = Date.now();
const room = {
code,
petName: (petName || 'Барсик').trim().slice(0, 18),
petType: petType || 'cat',
bornAt: now,
lastTick: now,
bonusYears: 0,
age: 1,
hunger: 85,
happiness: 90,
energy: 95,
isSleeping: false,
storyTriggered: false,
awayUntil: 0,
isAway: false,
hasGirlfriend: false,
gfName: '',
log: [{ text: (userName || 'Родитель') + ' приютил(а) малыша!', time: now }]
};
await saveRoom(code, room);
socket.join(code);
cb({ ok: true, room });
});

socket.on('joinRoom', async ({ code, userName }, cb) => {
const cleanCode = String(code || '').trim();
const room = await getRoom(cleanCode);
if (!room) return cb({ ok: false, error: 'Комната не найдена' });
recalcState(room);
await saveRoom(cleanCode, room);
socket.join(cleanCode);
cb({ ok: true, room });
});

socket.on('action', async ({ code, type, item, userName }) => {
const room = await getRoom(code);
if (!room) return;
recalcState(room);
const now = Date.now();
const actor = userName || 'Кто-то из родителей';

if (room.isAway && type !== 'fastForwardReturn') return;
[16.12.2026 9:24] Prizrak: if (type === 'feed') {
  room.isSleeping = false;
  room.hunger = Math.min(100, room.hunger + 22);
  room.happiness = Math.min(100, room.happiness + 5);
  room.log.unshift({ text: actor + ' покормил(а): ' + (item || 'вкусняшка'), time: now });
} else if (type === 'play') {
  room.isSleeping = false;
  room.happiness = Math.min(100, room.happiness + 20);
  room.energy = Math.max(0, room.energy - 10);
  room.hunger = Math.max(0, room.hunger - 5);
  room.log.unshift({ text: actor + ' поиграл(а) с питомцем', time: now });
} else if (type === 'sleep') {
  room.isSleeping = !room.isSleeping;
  room.log.unshift({ text: actor + (room.isSleeping ? ' уложил(а) спать' : ' разбудил(а)'), time: now });
} else if (type === 'growDay') {
  room.bonusYears = (room.bonusYears || 0) + 1;
  room.log.unshift({ text: actor + ' ускорил(а) время (+1 год)', time: now });
} else if (type === 'fastForwardReturn') {
  room.awayUntil = now - 1000;
}

recalcState(room);
await saveRoom(code, room);
io.to(code).emit('roomUpdated', room);
});
});

server.listen(PORT, () => {
console.log('My baby pet running on port ' + PORT);
});
