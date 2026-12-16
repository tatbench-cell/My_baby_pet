document.addEventListener('DOMContentLoaded', () => {
const socket = io();
let currentRoom = null;
let currentUser = 'Родитель';

try {
if (window.Telegram && window.Telegram.WebApp) {
window.Telegram.WebApp.ready();
if (window.Telegram.WebApp.initDataUnsafe && window.Telegram.WebApp.initDataUnsafe.user) {
currentUser = window.Telegram.WebApp.initDataUnsafe.user.first_name || 'Родитель';
}
}
} catch (e) {}

const lobbyScreen = document.getElementById('lobbyScreen');
const gameScreen = document.getElementById('gameScreen');
const petChoices = document.querySelectorAll('.pet-choice');
const inputPetName = document.getElementById('inputPetName');
const btnCreate = document.getElementById('btnCreate');
const inputCode = document.getElementById('inputCode');
const btnJoin = document.getElementById('btnJoin');
const lobbyError = document.getElementById('lobbyError');
const meLabel = document.getElementById('meLabel');
const roomCodeDisplay = document.getElementById('roomCodeDisplay');
const petBadge = document.getElementById('petBadge');
const petAvatar = document.getElementById('petAvatar');
const gfAvatar = document.getElementById('gfAvatar');
const awayBanner = document.getElementById('awayBanner');
const awayText = document.getElementById('awayText');
const btnFastReturn = document.getElementById('btnFastReturn');
const barHunger = document.getElementById('barHunger');
const barHappiness = document.getElementById('barHappiness');
const barEnergy = document.getElementById('barEnergy');
const foodBtns = document.querySelectorAll('.food-btn');
const btnPlay = document.getElementById('btnPlay');
const btnSleep = document.getElementById('btnSleep');
const btnGrow = document.getElementById('btnGrow');
const logList = document.getElementById('logList');
const btnLeave = document.getElementById('btnLeave');

if (meLabel) meLabel.textContent = 'Вы: ' + currentUser;

let selectedType = 'cat';
const typeEmojis = { cat: '🐱', dog: '🐶', capy: '🦫', dragon: '🐲' };

petChoices.forEach(btn => {
btn.addEventListener('click', () => {
petChoices.forEach(b => b.classList.remove('active'));
btn.classList.add('active');
selectedType = btn.dataset.type;
});
});

function showError(msg) {
lobbyError.textContent = msg;
lobbyError.classList.remove('hidden');
}

btnCreate.addEventListener('click', () => {
const petName = inputPetName.value.trim() || 'Барсик';
socket.emit('createRoom', { petName, petType: selectedType, userName: currentUser }, (res) => {
if (res.ok) {
currentRoom = res.room;
updateUI();
lobbyScreen.classList.add('hidden');
gameScreen.classList.remove('hidden');
}
});
});

btnJoin.addEventListener('click', () => {
const code = inputCode.value.trim();
if (!code) return showError('Введите 6-значный код');
socket.emit('joinRoom', { code, userName: currentUser }, (res) => {
if (res.ok) {
currentRoom = res.room;
updateUI();
lobbyScreen.classList.add('hidden');
gameScreen.classList.remove('hidden');
} else {
showError(res.error);
}
});
});

roomCodeDisplay.parentElement.addEventListener('click', () => {
if (!currentRoom) return;
navigator.clipboard?.writeText(currentRoom.code);
const hint = document.getElementById('copyHint');
if (hint) {
hint.textContent = '(скопировано!)';
setTimeout(() => { hint.textContent = '(копировать)'; }, 1500);
}
});

function updateUI() {
if (!currentRoom) return;
roomCodeDisplay.textContent = currentRoom.code;


const age = currentRoom.age || 1;
const mod10 = age % 10;
const mod100 = age % 100;
const ageLabel = (mod10 === 1 && mod100 !== 11) ? 'год' : (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) ? 'года' : 'лет';
const titlePrefix = currentRoom.hasGirlfriend && currentRoom.gfName ? (currentRoom.petName + ' и ' + currentRoom.gfName) : currentRoom.petName;
petBadge.textContent = titlePrefix + ' • ' + age + ' ' + ageLabel;

const emoji = typeEmojis[currentRoom.petType] || '🐱';
petAvatar.textContent = emoji;
const stageClass = age < 6 ? 'baby' : age < 18 ? 'teen' : 'adult';
const sleepClass = currentRoom.isSleeping ? ' sleeping' : '';
petAvatar.className = 'pet-avatar ' + stageClass + sleepClass;

if (currentRoom.hasGirlfriend) {
  gfAvatar.textContent = emoji;
  gfAvatar.className = 'pet-avatar gf adult';
} else {
  gfAvatar.classList.add('hidden');
}

if (currentRoom.isAway) {
  awayBanner.classList.remove('hidden');
  awayText.textContent = currentRoom.petName + ' исполнилось 18 лет! Ушёл гулять во взрослую жизнь на 2 дня и скоро вернётся с сюрпризом...';
} else {
  awayBanner.classList.add('hidden');
}

barHunger.style.width = currentRoom.hunger + '%';
barHappiness.style.width = currentRoom.happiness + '%';
barEnergy.style.width = currentRoom.energy + '%';

logList.innerHTML = '';
(currentRoom.log || []).slice(0, 10).forEach(entry => {
  const li = document.createElement('li');
  const timeStr = new Date(entry.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  li.textContent = '[' + timeStr + '] ' + entry.text;
  logList.appendChild(li);
});

foodBtns.forEach(btn => {
btn.addEventListener('click', () => {
if (!currentRoom) return;
socket.emit('action', { code: currentRoom.code, type: 'feed', item: btn.dataset.food, userName: currentUser });
});
});

btnPlay.addEventListener('click', () => {
if (!currentRoom) return;
socket.emit('action', { code: currentRoom.code, type: 'play', userName: currentUser });
});

btnSleep.addEventListener('click', () => {
if (!currentRoom) return;
socket.emit('action', { code: currentRoom.code, type: 'sleep', userName: currentUser });
});

btnGrow.addEventListener('click', () => {
if (!currentRoom) return;
socket.emit('action', { code: currentRoom.code, type: 'growDay', userName: currentUser });
});

btnFastReturn.addEventListener('click', () => {
if (!currentRoom) return;
socket.emit('action', { code: currentRoom.code, type: 'fastForwardReturn', userName: currentUser });
});

socket.on('roomUpdated', (updatedRoom) => {
currentRoom = updatedRoom;
updateUI();
});

btnLeave.addEventListener('click', () => {
currentRoom = null;
gameScreen.classList.add('hidden');
lobbyScreen.classList.remove('hidden');
});
});
