document.addEventListener('DOMContentLoaded', () => {
  const socket = io();
  let currentRoom = null;
  let currentUser = 'Родитель';

  try {
    if (window.Telegram && window.Telegram.WebApp) {
      window.Telegram.WebApp.ready();
      window.Telegram.WebApp.expand();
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
  const canvas = document.getElementById('petCanvas');
  const ctx = canvas ? canvas.getContext('2d') : null;

  if (meLabel) meLabel.textContent = 'Вы: ' + currentUser;

  let selectedType = 'cat';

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

  function openGame() {
    lobbyScreen.classList.add('hidden');
    lobbyScreen.style.display = 'none';
    gameScreen.classList.remove('hidden');
    gameScreen.style.display = 'block';
  }

  function openLobby() {
    gameScreen.classList.add('hidden');
    gameScreen.style.display = 'none';
    lobbyScreen.classList.remove('hidden');
    lobbyScreen.style.display = 'block';
  }

  let petState = {
    x: 190,
    targetX: 190,
    facing: 1,
    action: 'idle',
    actionTimer: 0,
    particles: [],
    blinkTimer: 0,
    cloudX: 40
  };

  function triggerAnim(act, emoji) {
    petState.action = act;
    petState.actionTimer = 110;
    if (act === 'eat') petState.targetX = 88;
    if (act === 'play') petState.targetX = 275;
    if (act === 'sleep') petState.targetX = 315;
    for (let i = 0; i < 6; i++) {
      petState.particles.push({
        x: petState.x + (Math.random() * 44 - 22),
        y: 132,
        vy: -0.9 - Math.random() * 1.1,
        life: 65 + Math.random() * 25,
        emoji: emoji
      });
    }
  }

  btnCreate.addEventListener('click', () => {
    const petName = inputPetName.value.trim() || 'Мася';
    socket.emit('createRoom', { petName, petType: selectedType, userName: currentUser }, (res) => {
      if (res && res.ok) {
        currentRoom = res.room;
        updateUI();
        openGame();
        triggerAnim('play', '💖');
      }
    });
  });

  btnJoin.addEventListener('click', () => {
    const code = inputCode.value.trim();
    if (!code) return showError('Введите 6-значный код');
    socket.emit('joinRoom', { code, userName: currentUser }, (res) => {
      if (res && res.ok) {
        currentRoom = res.room;
        updateUI();
        openGame();
        triggerAnim('play', '💖');
      } else {
        showError((res && res.error) || 'Комната не найдена');
      }
    });
  });

  roomCodeDisplay.parentElement.addEventListener('click', () => {
    if (!currentRoom) return;
    if (navigator.clipboard) navigator.clipboard.writeText(currentRoom.code);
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
  }

  foodBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      if (!currentRoom) return;
      socket.emit('action', { code: currentRoom.code, type: 'feed', item: btn.dataset.food, userName: currentUser });
      triggerAnim('eat', '🍎');
    });
  });

  btnPlay.addEventListener('click', () => {
    if (!currentRoom) return;
    socket.emit('action', { code: currentRoom.code, type: 'play', userName: currentUser });
    triggerAnim('play', '🎾');
  });

  btnSleep.addEventListener('click', () => {
    if (!currentRoom) return;
    socket.emit('action', { code: currentRoom.code, type: 'sleep', userName: currentUser });
    triggerAnim('sleep', '💤');
  });

  btnGrow.addEventListener('click', () => {
    if (!currentRoom) return;
    socket.emit('action', { code: currentRoom.code, type: 'growDay', userName: currentUser });
    triggerAnim('play', '🎂');
  });

  btnFastReturn.addEventListener('click', () => {
    if (!currentRoom) return;
    socket.emit('action', { code: currentRoom.code, type: 'fastForwardReturn', userName: currentUser });
    triggerAnim('play', '💕');
  });

  socket.on('roomUpdated', (updatedRoom) => {
    currentRoom = updatedRoom;
    updateUI();
  });

  btnLeave.addEventListener('click', () => {
    currentRoom = null;
    openLobby();
  });

  function drawRoom(isSleeping) {
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;

    ctx.fillStyle = isSleeping ? '#232942' : '#fcebd5';
    ctx.fillRect(0, 0, w, 155);

    ctx.fillStyle = isSleeping ? 'rgba(255,255,255,0.03)' : 'rgba(230,190,150,0.28)';
    for (let x = 0; x < w; x += 28) {
      ctx.fillRect(x, 0, 10, 155);
    }

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(142, 24, 96, 82);
    ctx.fillStyle = isSleeping ? '#182038' : '#9ad8ff';
    ctx.fillRect(147, 29, 86, 72);

    if (isSleeping) {
      ctx.fillStyle = '#ffeaa7';
      ctx.beginPath();
      ctx.arc(206, 52, 11, 0, Math.PI * 2);
      ctx.fill();
    } else {
      petState.cloudX += 0.15;
      if (petState.cloudX > 225) petState.cloudX = 152;
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.arc(petState.cloudX, 55, 9, 0, Math.PI * 2);
      ctx.arc(petState.cloudX + 10, 53, 11, 0, Math.PI * 2);
      ctx.arc(petState.cloudX + 20, 56, 8, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.strokeStyle = '#d9a066';
    ctx.lineWidth = 4;
    ctx.strokeRect(145, 27, 90, 76);
    ctx.beginPath();
    ctx.moveTo(190, 27);
    ctx.lineTo(190, 103);
    ctx.moveTo(145, 65);
    ctx.lineTo(235, 65);
    ctx.stroke();

    ctx.fillStyle = isSleeping ? '#3b2e2a' : '#d69e66';
    ctx.fillRect(0, 155, w, h - 155);
    ctx.fillStyle = isSleeping ? '#2b211e' : '#b87d46';
    ctx.fillRect(0, 155, w, 5);

    ctx.fillStyle = isSleeping ? '#4c4f7a' : '#ff9aa2';
    ctx.beginPath();
    ctx.ellipse(190, 192, 95, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = isSleeping ? '#606496' : '#ffb7b2';
    ctx.beginPath();
    ctx.ellipse(190, 192, 74, 15, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ff6b6b';
    ctx.beginPath();
    ctx.moveTo(46, 192);
    ctx.lineTo(84, 192);
    ctx.lineTo(78, 178);
    ctx.lineTo(52, 178);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffe66d';
    ctx.beginPath();
    ctx.ellipse(65, 178, 13, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#74b9ff';
    ctx.beginPath();
    ctx.ellipse(322, 190, 42, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#dfe6e9';
    ctx.beginPath();
    ctx.ellipse(322, 188, 30, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    const ballBounce = petState.action === 'play' ? Math.abs(Math.sin(Date.now() * 0.012)) * 22 : 0;
    ctx.fillStyle = '#55efc4';
    ctx.beginPath();
    ctx.arc(255, 190 - ballBounce, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(255, 190 - ballBounce, 6, 0.3, 2.2);
    ctx.stroke();
  }

function drawCreature(type, x, y, scale, isSleeping, isGirl, time) {
ctx.save();
const bob = isSleeping ? 0 : Math.abs(Math.sin(time * 0.006)) * 4;
const eatNod = petState.action === 'eat' ? Math.sin(time * 0.025) * 4 : 0;
ctx.translate(x, y - bob + eatNod);
ctx.scale(scale, scale);
ctx.fillStyle = 'rgba(0,0,0,0.16)';
ctx.beginPath();
ctx.ellipse(0, 26 + bob, 26, 7, 0, 0, Math.PI * 2);
ctx.fill();
const palettes = {
cat: { body: isGirl ? '#ffd1dc' : '#ffb347', ear: '#ff8b94', belly: '#fff5e4' },
dog: { body: isGirl ? '#f5cba7' : '#d49a6a', ear: '#8d5524', belly: '#faedcd' },
capy: { body: isGirl ? '#c89d7c' : '#a67b5b', ear: '#5c4033', belly: '#deb887' },
dragon: { body: isGirl ? '#a8e6cf' : '#6bcb77', ear: '#ffd93d', belly: '#f6f5ae' }
};
const pal = palettes[type] || palettes.cat;
ctx.strokeStyle = pal.body;
ctx.lineWidth = 7;
ctx.lineCap = 'round';
ctx.beginPath();
const tailWag = Math.sin(time * 0.012) * 8;
ctx.moveTo(-20, 12);
ctx.quadraticCurveTo(-36, 2 + tailWag, -32, -10 + tailWag);
ctx.stroke();
ctx.fillStyle = pal.ear;
if (type === 'cat') {
ctx.beginPath();
ctx.moveTo(-22, -16);
ctx.lineTo(-15, -36);
ctx.lineTo(-4, -20);
ctx.fill();
ctx.beginPath();
ctx.moveTo(22, -16);
ctx.lineTo(15, -36);
ctx.lineTo(4, -20);
ctx.fill();
} else if (type === 'dog') {
ctx.beginPath();
ctx.ellipse(-24, -10, 7, 15, 0.35, 0, Math.PI * 2);
ctx.fill();
ctx.beginPath();
ctx.ellipse(24, -10, 7, 15, -0.35, 0, Math.PI * 2);
ctx.fill();
} else if (type === 'capy') {
ctx.beginPath();
ctx.arc(-18, -24, 6, 0, Math.PI * 2);
ctx.arc(18, -24, 6, 0, Math.PI * 2);
ctx.fill();
} else if (type === 'dragon') {
ctx.beginPath();
ctx.moveTo(-6, -26);
ctx.lineTo(0, -38);
ctx.lineTo(6, -26);
ctx.fill();
}
ctx.fillStyle = pal.body;
ctx.beginPath();
ctx.ellipse(0, 0, 26, 25, 0, 0, Math.PI * 2);
ctx.fill();
ctx.fillStyle = pal.belly;
ctx.beginPath();
ctx.ellipse(0, 10, 16, 12, 0, 0, Math.PI * 2);
ctx.fill();
ctx.fillStyle = pal.body;
ctx.beginPath();
ctx.ellipse(-12, 23, 7, 5, 0, 0, Math.PI * 2);
ctx.ellipse(12, 23, 7, 5, 0, 0, Math.PI * 2);
ctx.fill();
if (isGirl) {
ctx.fillStyle = '#ff4d6d';
ctx.beginPath();
ctx.moveTo(0, -26);
ctx.lineTo(-9, -32);
ctx.lineTo(-9, -20);
ctx.closePath();
ctx.fill();
ctx.beginPath();
ctx.moveTo(0, -26);
ctx.lineTo(9, -32);
ctx.lineTo(9, -20);
ctx.closePath();
ctx.fill();
}
const isBlinking = petState.blinkTimer > 140;
if (isSleeping || isBlinking) {
ctx.strokeStyle = '#2d3436';
ctx.lineWidth = 2.2;
ctx.beginPath();
ctx.arc(-10, -4, 4, 0.1, Math.PI - 0.1);
ctx.stroke();
ctx.beginPath();
ctx.arc(10, -4, 4, 0.1, Math.PI - 0.1);
ctx.stroke();
} else {
ctx.fillStyle = '#2d3436';
ctx.beginPath();
ctx.arc(-10, -4, 3.6, 0, Math.PI * 2);
ctx.arc(10, -4, 3.6, 0, Math.PI * 2);
ctx.fill();
ctx.fillStyle = '#ffffff';
ctx.beginPath();
ctx.arc(-11, -5.5, 1.4, 0, Math.PI * 2);
ctx.arc(9, -5.5, 1.4, 0, Math.PI * 2);
ctx.fill();
}
ctx.fillStyle = 'rgba(255, 118, 117, 0.55)';
ctx.beginPath();
ctx.ellipse(-16, 2, 4.5, 2.8, 0, 0, Math.PI * 2);
ctx.ellipse(16, 2, 4.5, 2.8, 0, 0, Math.PI * 2);
ctx.fill();
ctx.fillStyle = '#ff7675';
ctx.beginPath();
ctx.arc(0, 1, 2.5, 0, Math.PI * 2);
ctx.fill();
ctx.strokeStyle = '#2d3436';
ctx.lineWidth = 1.8;
ctx.beginPath();
ctx.arc(-3, 3, 3, 0, Math.PI * 0.85);
ctx.stroke();
ctx.beginPath();
ctx.arc(3, 3, 3, Math.PI * 0.15, Math.PI);
ctx.stroke();
ctx.restore();
}
function renderLoop() {
if (ctx && currentRoom) {
const now = Date.now();
const isSleeping = Boolean(currentRoom.isSleeping);
drawRoom(isSleeping);
petState.blinkTimer = (petState.blinkTimer + 1) % 155;
if (petState.actionTimer > 0) {
petState.actionTimer--;
if (petState.actionTimer === 0) petState.action = 'idle';
} else if (!isSleeping && Math.random() < 0.012) {
petState.targetX = 110 + Math.random() * 160;
}
if (isSleeping) petState.targetX = 320;
const dx = petState.targetX - petState.x;
if (Math.abs(dx) > 1.5) {
petState.x += Math.sign(dx) * 1.4;
}
if (currentRoom.isAway) {
ctx.fillStyle = 'rgba(20, 24, 36, 0.55)';
ctx.fillRect(0, 0, canvas.width, canvas.height);
ctx.fillStyle = '#ffffff';
ctx.font = 'bold 15px sans-serif';
ctx.textAlign = 'center';
ctx.fillText('🎒 Ушёл гулять во взрослую жизнь...', canvas.width / 2, 115);
} else {
const age = currentRoom.age || 1;
const scale = age < 6 ? 0.85 : age < 18 ? 1.05 : 1.22;
const pType = currentRoom.petType || 'cat';
drawCreature(pType, petState.x, 162, scale, isSleeping, false, now);
if (currentRoom.hasGirlfriend) {
drawCreature(pType, petState.x + 56, 162, scale, isSleeping, true, now + 400);
}
}
ctx.font = '18px serif';
ctx.textAlign = 'center';
petState.particles = petState.particles.filter(p => p.life > 0);
petState.particles.forEach(p => {
p.y += p.vy;
p.life--;
ctx.globalAlpha = Math.max(0, p.life / 70);
ctx.fillText(p.emoji, p.x, p.y);
});
ctx.globalAlpha = 1;
}
requestAnimationFrame(renderLoop);
}
requestAnimationFrame(renderLoop);
});
