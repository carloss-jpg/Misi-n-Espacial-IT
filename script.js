/* =============================================================
   MISIÓN ESPACIAL IT — script.js
   Lógica completa del juego. Sin dependencias externas.
   Organizado por módulos: Core, Sonido, Misión1, Misión2, Misión3, Final.
============================================================= */

'use strict';

/* =============================================================
   MÓDULO CORE — estado global y navegación entre pantallas
============================================================= */
const Game = {
  playerName: '',
  avatar: '🤖',       // emoji elegido en la pantalla de bienvenida
  currentMission: 0, // 0 = aún no inició, 1/2/3 = misión activa
  startTime: null,   // marca de tiempo al iniciar la Misión 1
  elapsedMs: 0,       // tiempo total al completar la Misión 5
  timerInterval: null,
};

function $(selector) { return document.querySelector(selector); }
function $all(selector) { return Array.from(document.querySelectorAll(selector)); }

/**
 * Muestra una pantalla por su id y oculta el resto.
 * Todas las secciones .screen comparten este sistema simple de vistas.
 */
function showScreen(id) {
  $all('.screen').forEach(s => {
    s.classList.remove('screen-active');
  });
  const target = document.getElementById(id);
  target.classList.add('screen-active');
}

/** Actualiza los puntos (dot) y líneas del rastreador de misiones superior. */
function updateTracker(missionNumber) {
  const tracker = $('#missionTracker');
  tracker.classList.add('tracker-visible');

  $all('.tracker-step').forEach(step => {
    const stepNum = parseInt(step.dataset.step, 10);
    step.classList.remove('active', 'done');
    if (stepNum < missionNumber) step.classList.add('done');
    else if (stepNum === missionNumber) step.classList.add('active');
  });
  $all('.tracker-line').forEach(line => {
    const lineNum = parseInt(line.dataset.line, 10);
    line.classList.toggle('done', lineNum < missionNumber);
  });
}

/* =============================================================
   MÓDULO TEMPORIZADOR
   Cuenta el tiempo desde que el jugador inicia la Misión 1 hasta
   que llega a la pantalla final. Ese tiempo es el que se usa
   para el ranking de jugadores más rápidos.
============================================================= */
function formatTime(ms) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function startTimer() {
  Game.startTime = Date.now();
  const badge = $('#timerBadge');
  badge.textContent = '⏱️ 00:00';
  badge.classList.add('timer-visible');

  clearInterval(Game.timerInterval);
  Game.timerInterval = setInterval(() => {
    badge.textContent = `⏱️ ${formatTime(Date.now() - Game.startTime)}`;
  }, 500);
}

/** Detiene el cronómetro y devuelve el tiempo total transcurrido en ms. */
function stopTimer() {
  clearInterval(Game.timerInterval);
  Game.timerInterval = null;
  const elapsed = Game.startTime ? Date.now() - Game.startTime : 0;
  $('#timerBadge').classList.remove('timer-visible');
  return elapsed;
}

/* =============================================================
   MÓDULO RANKING
   Guarda los tiempos de finalización en localStorage (persiste
   en el mismo navegador/dispositivo) y muestra el Top 10.
============================================================= */
const LEADERBOARD_KEY = 'misionEspacialIT_leaderboard';
const LEADERBOARD_MAX = 10;

function getLeaderboard() {
  try {
    const raw = localStorage.getItem(LEADERBOARD_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

/** Guarda un nuevo puntaje y devuelve su posición (índice) en el Top 10, o -1 si no entró. */
function saveScore(name, timeMs, avatar) {
  const board = getLeaderboard();
  const entry = { name: name || 'Explorador/a', timeMs, avatar: avatar || '🤖', date: Date.now() };
  board.push(entry);
  board.sort((a, b) => a.timeMs - b.timeMs);
  const trimmed = board.slice(0, LEADERBOARD_MAX);

  try { localStorage.setItem(LEADERBOARD_KEY, JSON.stringify(trimmed)); } catch (e) { /* almacenamiento no disponible */ }

  return trimmed.indexOf(entry);
}

/** Elimina una entrada del ranking por su marca de tiempo única y vuelve a dibujar la lista. */
function deleteScore(date) {
  const board = getLeaderboard().filter(entry => entry.date !== date);
  try { localStorage.setItem(LEADERBOARD_KEY, JSON.stringify(board)); } catch (e) { /* almacenamiento no disponible */ }
  renderRanking(-1);
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function renderRanking(highlightIndex) {
  const list = $('#rankingList');
  const board = getLeaderboard();
  list.innerHTML = '';

  if (board.length === 0) {
    list.innerHTML = '<li class="ranking-empty">Aún no hay misiones completadas. ¡Sé el primero!</li>';
    return;
  }

  const medals = ['🥇', '🥈', '🥉'];
  board.forEach((entry, i) => {
    const li = document.createElement('li');
    li.className = 'ranking-item' + (i === highlightIndex ? ' ranking-me' : '');
    const rankLabel = medals[i] || `${i + 1}º`;
    li.innerHTML = `
      <span class="ranking-rank">${rankLabel}</span>
      <span class="ranking-name">${entry.avatar ? escapeHtml(entry.avatar) + ' ' : ''}${escapeHtml(entry.name)}</span>
      <span class="ranking-time">${formatTime(entry.timeMs)}</span>
      <button type="button" class="ranking-delete" data-date="${entry.date}" title="Eliminar del ranking" aria-label="Eliminar a ${escapeHtml(entry.name)} del ranking">✕</button>
    `;
    list.appendChild(li);
  });
}

/* Delegación de eventos: un solo listener detecta clics en cualquier
   botón de eliminar, incluso tras volver a dibujar la lista. */
$('#rankingList').addEventListener('click', (e) => {
  const btn = e.target.closest('.ranking-delete');
  if (!btn) return;
  playSfx('sfx-click');
  deleteScore(Number(btn.dataset.date));
});

/* =============================================================
   MÓDULO SONIDO
   Los <audio> ya están declarados en index.html apuntando a
   assets/sounds/*.mp3. Si el archivo no existe, play() falla
   silenciosamente (capturado abajo) y el juego sigue funcionando
   sin sonido — así el diseñador puede añadir los audios después.
============================================================= */
function playSfx(id) {
  const el = document.getElementById(id);
  if (!el) return;
  try {
    el.currentTime = 0;
    const p = el.play();
    if (p && p.catch) p.catch(() => { /* archivo de audio no disponible: se ignora */ });
  } catch (e) { /* silencioso */ }
}

/* =============================================================
   PANTALLA DE BIENVENIDA
============================================================= */
/* Selector de avatar: el jugador elige un emoji que lo representa
   en el mascot animado, en la historia y como pieza en la Misión 1. */
const avatarButtons = $all('.avatar-option');
avatarButtons.forEach(btn => {
  btn.addEventListener('click', () => {
    Game.avatar = btn.dataset.avatar;
    avatarButtons.forEach(b => {
      b.classList.toggle('selected', b === btn);
      b.setAttribute('aria-checked', b === btn ? 'true' : 'false');
    });
    $('#mascot').textContent = Game.avatar;
    playSfx('sfx-click');
  });
});

const nameInput = $('#playerName');
const btnStart = $('#btnStart');

nameInput.addEventListener('input', () => {
  const value = nameInput.value.trim();
  btnStart.disabled = value.length === 0;
});

nameInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !btnStart.disabled) btnStart.click();
});

btnStart.addEventListener('click', () => {
  Game.playerName = nameInput.value.trim() || 'Explorador/a';
  playSfx('sfx-click');

  $('#storyGreeting').textContent = `Hola, ${Game.playerName}.`;
  $('#storyMascot').textContent = Game.avatar;
  showScreen('screen-story');
});

$('#btnGoMission1').addEventListener('click', () => {
  playSfx('sfx-click');
  Game.currentMission = 1;
  updateTracker(1);
  showScreen('screen-mission1');
  Mission1.init();
  startTimer();
});

/* =============================================================
   MISIÓN 1 — PROGRAMA EL ROBOT
   Tablero de 6x5. El jugador mueve al robot con el D-Pad
   evitando obstáculos (asteroides) hasta llegar al cohete.
============================================================= */
const Mission1 = {
  cols: 6,
  rows: 5,
  robotPos: { x: 0, y: 2 },
  goalPos: { x: 5, y: 2 },
  obstacles: [
    { x: 2, y: 1 }, { x: 2, y: 3 },
    { x: 4, y: 0 }, { x: 4, y: 4 },
    { x: 3, y: 2 },
  ],

  init() {
    this.robotPos = { x: 0, y: 2 };
    this.render();
    this.bindControls();
  },

  render() {
    const board = $('#gridBoard');
    board.innerHTML = '';

    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        const cell = document.createElement('div');
        cell.className = 'grid-cell';
        cell.dataset.x = x;
        cell.dataset.y = y;

        if (this.isObstacle(x, y)) {
          cell.classList.add('obstacle');
          cell.textContent = '☄️';
        } else if (x === this.goalPos.x && y === this.goalPos.y) {
          cell.classList.add('goal');
          cell.textContent = '🚀';
        }
        board.appendChild(cell);
      }
    }

    // Robot como elemento posicionado sobre el tablero
    const robot = document.createElement('div');
    robot.className = 'robot-piece';
    robot.id = 'robotPiece';
    robot.textContent = Game.avatar;
    board.appendChild(robot);
    this.positionRobot();
  },

  isObstacle(x, y) {
    return this.obstacles.some(o => o.x === x && o.y === y);
  },

  positionRobot() {
    const robot = $('#robotPiece');
    const cellSize = 50; // 46px celda + 4px gap
    robot.style.transform = `translate(${this.robotPos.x * cellSize}px, ${this.robotPos.y * cellSize}px)`;
  },

  bindControls() {
    $all('.dpad-btn').forEach(btn => {
      // Se reemplaza el nodo para evitar listeners duplicados si init() se llama de nuevo
      const clone = btn.cloneNode(true);
      btn.parentNode.replaceChild(clone, btn);
    });
    $all('.dpad-btn').forEach(btn => {
      btn.addEventListener('click', () => this.move(btn.dataset.dir));
    });
  },

  move(dir) {
    let { x, y } = this.robotPos;
    if (dir === 'up') y -= 1;
    if (dir === 'down') y += 1;
    if (dir === 'left') x -= 1;
    if (dir === 'right') x += 1;

    const outOfBounds = x < 0 || x >= this.cols || y < 0 || y >= this.rows;
    const blocked = this.isObstacle(x, y);

    if (outOfBounds || blocked) {
      const robot = $('#robotPiece');
      robot.classList.remove('bump');
      void robot.offsetWidth; // reinicia animación
      robot.classList.add('bump');
      return;
    }

    this.robotPos = { x, y };
    playSfx('sfx-move');
    this.positionRobot();

    if (x === this.goalPos.x && y === this.goalPos.y) {
      setTimeout(() => this.complete(), 300);
    }
  },

  complete() {
    playSfx('sfx-success');
    $('#success1Text').textContent = `Excelente trabajo, ${Game.playerName}.`;
    $('#success1').classList.add('show');
  },
};

$('#btnGoMission2').addEventListener('click', () => {
  playSfx('sfx-click');
  $('#success1').classList.remove('show');
  Game.currentMission = 2;
  updateTracker(2);
  showScreen('screen-mission2');
  Mission2.init();
});

/* =============================================================
   MISIÓN 2 — CONECTA LA NAVE
   4 cables de colores que se arrastran (mouse y touch) desde
   la columna central hacia el conector del mismo color.
============================================================= */
const Mission2 = {
  colors: [
    { id: 'red', hex: '#FF4F4F' },
    { id: 'yellow', hex: '#FFD23F' },
    { id: 'cyan', hex: '#35E6E1' },
    { id: 'pink', hex: '#FF4FA0' },
  ],
  connectedCount: 0,
  dragState: null,

  init() {
    this.connectedCount = 0;
    this.renderPorts();
    this.renderCables();
  },

  renderPorts() {
    const ports = $('#ports');
    const connectors = $('#connectors');
    ports.innerHTML = '';
    connectors.innerHTML = '';

    // Mezclar el orden de los conectores (destino) para que no coincida
    // visualmente con el orden de los puertos (origen), sin afectar la lógica.
    const shuffledConnectors = [...this.colors].sort(() => Math.random() - 0.5);

    this.colors.forEach(color => {
      const port = document.createElement('div');
      port.className = 'port-dot';
      port.style.background = color.hex;
      port.dataset.color = color.id;
      ports.appendChild(port);
    });

    shuffledConnectors.forEach(color => {
      const connector = document.createElement('div');
      connector.className = 'connector-dot';
      connector.style.background = 'rgba(255,255,255,0.08)';
      connector.style.color = color.hex; // usado por el glow (currentColor) al conectar
      connector.style.borderColor = color.hex;
      connector.dataset.color = color.id;
      connectors.appendChild(connector);
    });
  },

  renderCables() {
    const col = $('#cablesColumn');
    col.innerHTML = '';
    const shuffled = [...this.colors].sort(() => Math.random() - 0.5);

    shuffled.forEach(color => {
      const cable = document.createElement('div');
      cable.className = 'cable';
      cable.style.background = color.hex;
      cable.dataset.color = color.id;
      col.appendChild(cable);
      this.bindCableDrag(cable);
    });
  },

  bindCableDrag(cable) {
    const start = (clientX, clientY) => {
      if (cable.classList.contains('connected')) return;
      cable.classList.add('dragging');
      this.dragState = { cable, offsetX: clientX, offsetY: clientY, origLeft: cable.offsetLeft, origTop: cable.offsetTop };
    };

    // Devuelve el elemento bajo el cursor ignorando el propio cable que se
    // está arrastrando (si no, el cable siempre se detecta a sí mismo porque
    // queda por encima de todo con z-index alto mientras se mueve).
    const elementUnderPointer = (clientX, clientY) => {
      const prevPointerEvents = cable.style.pointerEvents;
      cable.style.pointerEvents = 'none';
      const el = document.elementFromPoint(clientX, clientY);
      cable.style.pointerEvents = prevPointerEvents;
      return el;
    };

    const move = (clientX, clientY) => {
      if (!this.dragState || this.dragState.cable !== cable) return;
      const dx = clientX - this.dragState.offsetX;
      const dy = clientY - this.dragState.offsetY;
      cable.style.position = 'relative';
      cable.style.left = dx + 'px';
      cable.style.top = dy + 'px';

      // resaltar conector bajo el cursor
      $all('.connector-dot').forEach(c => c.classList.remove('drag-over'));
      const el = elementUnderPointer(clientX, clientY);
      if (el && el.classList.contains('connector-dot')) el.classList.add('drag-over');
    };

    const end = (clientX, clientY) => {
      if (!this.dragState || this.dragState.cable !== cable) return;
      const el = elementUnderPointer(clientX, clientY);
      $all('.connector-dot').forEach(c => c.classList.remove('drag-over'));

      if (el && el.classList.contains('connector-dot')) {
        if (el.dataset.color === cable.dataset.color && !el.classList.contains('connected')) {
          this.connectCable(cable, el);
        } else {
          this.resetCablePosition(cable);
        }
      } else {
        this.resetCablePosition(cable);
      }
      cable.classList.remove('dragging');
      this.dragState = null;
    };

    // Mouse
    cable.addEventListener('mousedown', (e) => { e.preventDefault(); start(e.clientX, e.clientY); });
    window.addEventListener('mousemove', (e) => move(e.clientX, e.clientY));
    window.addEventListener('mouseup', (e) => end(e.clientX, e.clientY));

    // Touch
    cable.addEventListener('touchstart', (e) => {
      const t = e.touches[0];
      start(t.clientX, t.clientY);
    }, { passive: true });
    window.addEventListener('touchmove', (e) => {
      if (!this.dragState) return;
      const t = e.touches[0];
      move(t.clientX, t.clientY);
    }, { passive: true });
    window.addEventListener('touchend', (e) => {
      if (!this.dragState) return;
      const t = e.changedTouches[0];
      end(t.clientX, t.clientY);
    });
  },

  resetCablePosition(cable) {
    cable.style.left = '0px';
    cable.style.top = '0px';
  },

  connectCable(cable, connector) {
    cable.classList.add('connected');
    connector.classList.add('connected');
    connector.style.background = connector.style.color;
    playSfx('sfx-cable');
    this.connectedCount++;

    if (this.connectedCount === this.colors.length) {
      setTimeout(() => this.complete(), 400);
    }
  },

  complete() {
    playSfx('sfx-success');
    $('#success2Text').textContent = `Excelente trabajo, ${Game.playerName}.`;
    $('#success2').classList.add('show');
  },
};

$('#btnGoMission3').addEventListener('click', () => {
  playSfx('sfx-click');
  $('#success2').classList.remove('show');
  Game.currentMission = 3;
  updateTracker(3);
  showScreen('screen-mission3');
  Mission3.init();
});

/* =============================================================
   MISIÓN 3 — ELIMINA LOS VIRUS
   Virus aparecen en posiciones aleatorias dentro del área de
   juego. Al hacer clic, explotan, suman puntos y desaparecen.
   Meta: destruir 10 virus.
============================================================= */
const Mission3 = {
  target: 10,
  destroyed: 0,
  spawnInterval: null,
  maxOnScreen: 4,

  init() {
    this.destroyed = 0;
    $('#virusCount').textContent = '0';
    const area = $('#virusArea');
    area.innerHTML = '';

    clearInterval(this.spawnInterval);
    this.spawnBatch();
    this.spawnInterval = setInterval(() => this.spawnBatch(), 1200);
  },

  spawnBatch() {
    if (this.destroyed >= this.target) { clearInterval(this.spawnInterval); return; }
    const area = $('#virusArea');
    const onScreen = area.querySelectorAll('.virus').length;
    const toSpawn = Math.min(this.maxOnScreen - onScreen, this.target - this.destroyed);

    for (let i = 0; i < toSpawn; i++) this.spawnVirus();
  },

  spawnVirus() {
    const area = $('#virusArea');
    const rect = area.getBoundingClientRect();
    const size = 40;
    const maxX = Math.max(rect.width - size, 20);
    const maxY = Math.max(rect.height - size, 20);

    const virus = document.createElement('div');
    virus.className = 'virus';
    virus.textContent = '🦠';
    virus.style.left = Math.random() * maxX + 'px';
    virus.style.top = Math.random() * maxY + 'px';
    virus.style.animationDelay = (Math.random() * 1.5) + 's';

    virus.addEventListener('click', () => this.popVirus(virus));
    area.appendChild(virus);
  },

  popVirus(virus) {
    const area = $('#virusArea');
    const left = virus.style.left;
    const top = virus.style.top;
    virus.remove();

    const pop = document.createElement('div');
    pop.className = 'virus-pop';
    pop.textContent = '💥';
    pop.style.left = left;
    pop.style.top = top;
    area.appendChild(pop);
    setTimeout(() => pop.remove(), 500);

    const score = document.createElement('div');
    score.className = 'score-float';
    score.textContent = '+10';
    score.style.left = left;
    score.style.top = top;
    area.appendChild(score);
    setTimeout(() => score.remove(), 700);

    playSfx('sfx-explosion');
    this.destroyed++;
    $('#virusCount').textContent = String(this.destroyed);

    if (this.destroyed < this.target) {
      this.spawnBatch();
    } else {
      clearInterval(this.spawnInterval);
      setTimeout(() => this.complete(), 500);
    }
  },

  complete() {
    playSfx('sfx-success');
    $('#success3').classList.add('show');
  },
};

$('#btnGoMission4').addEventListener('click', () => {
  playSfx('sfx-click');
  $('#success3').classList.remove('show');
  Game.currentMission = 4;
  updateTracker(4);
  showScreen('screen-mission4');
  Mission4.init();
});

/* =============================================================
   MISIÓN 4 — CENTRO DE DATOS ESPACIAL
   Cuadrícula de servidores con 3 estados (encendido / apagado /
   error). El jugador repara haciendo clic en los que no estén en
   verde. Algunos servidores fallan aleatoriamente por un tiempo
   limitado para simular una avería real, y luego se detiene para
   garantizar que la misión sea siempre completable a tiempo.
============================================================= */
const Mission4 = {
  total: 14,
  servers: [],
  repairedCount: 0,
  degradeTimer: null,
  degradeTicksLeft: 5,

  init() {
    this.servers = [];
    this.repairedCount = 0;
    this.degradeTicksLeft = 5;
    clearInterval(this.degradeTimer);

    for (let i = 0; i < this.total; i++) {
      // Al iniciar, la mayoría están apagados o con error (según lo pedido)
      const roll = Math.random();
      let state = 'off';
      if (roll < 0.45) state = 'off';
      else if (roll < 0.85) state = 'error';
      else state = 'on';
      this.servers.push({ id: i, state });
    }

    this.recalcStability();
    this.render();

    this.degradeTimer = setInterval(() => this.degradeTick(), 2400);
  },

  render() {
    const grid = $('#serverGrid');
    grid.innerHTML = '';
    this.servers.forEach(server => {
      const unit = document.createElement('div');
      unit.className = `server-unit state-${server.state}`;
      unit.dataset.id = server.id;
      unit.innerHTML = `<span class="server-light"></span><span>🖴</span>`;
      unit.addEventListener('click', () => this.repair(server.id));
      grid.appendChild(unit);
    });
  },

  updateServerEl(server) {
    const unit = $(`.server-unit[data-id="${server.id}"]`);
    if (!unit) return;
    unit.className = `server-unit state-${server.state}`;
    unit.classList.add('repaired-pop');
    setTimeout(() => unit.classList.remove('repaired-pop'), 400);
  },

  repair(id) {
    const server = this.servers.find(s => s.id === id);
    if (!server || server.state === 'on') return;

    server.state = 'on';
    this.updateServerEl(server);
    playSfx('sfx-repair');
    this.recalcStability();

    if (this.repairedCount >= this.total) {
      clearInterval(this.degradeTimer);
      this.runSweepAndComplete();
    }
  },

  degradeTick() {
    if (this.degradeTicksLeft <= 0) { clearInterval(this.degradeTimer); return; }
    this.degradeTicksLeft--;

    // Selecciona hasta 2 servidores encendidos al azar y los hace fallar,
    // simulando una avería en curso sin bloquear el progreso del jugador.
    const onServers = this.servers.filter(s => s.state === 'on');
    const shuffled = onServers.sort(() => Math.random() - 0.5).slice(0, 2);
    shuffled.forEach(server => {
      server.state = Math.random() < 0.5 ? 'error' : 'off';
      this.updateServerEl(server);
    });
    this.recalcStability();
  },

  recalcStability() {
    this.repairedCount = this.servers.filter(s => s.state === 'on').length;
    const pct = Math.round((this.repairedCount / this.total) * 100);
    $('#stabilityFill').style.width = pct + '%';
    $('#stabilityPct').textContent = pct + '%';
  },

  runSweepAndComplete() {
    const sweep = $('#dataSweep');
    sweep.classList.remove('sweep-run');
    void sweep.offsetWidth;
    sweep.classList.add('sweep-run');
    setTimeout(() => this.complete(), 700);
  },

  complete() {
    playSfx('sfx-success');
    $('#success4Text').textContent = `Excelente trabajo, ${Game.playerName}. Todos los servidores están funcionando correctamente.`;
    $('#success4').classList.add('show');
  },
};

$('#btnGoMission5').addEventListener('click', () => {
  playSfx('sfx-click');
  $('#success4').classList.remove('show');
  Game.currentMission = 5;
  updateTracker(5);
  showScreen('screen-mission5');
  Mission5.init();
});

/* =============================================================
   MISIÓN 5 — ORGANIZA LA BASE DE DATOS ESPACIAL
   Objetos flotantes que el jugador arrastra (mouse y touch) hacia
   uno de los dos portales según su categoría. Reutiliza la misma
   técnica de arrastre validada en la Misión 2 (Conecta la Nave).
============================================================= */
const Mission5 = {
  techItems: [
    { icon: '💻', name: 'Laptop' },
    { icon: '🖱️', name: 'Mouse' },
    { icon: '⌨️', name: 'Teclado' },
    { icon: '🖥️', name: 'Monitor' },
    { icon: '🖲️', name: 'CPU' },
    { icon: '💳', name: 'Memoria RAM' },
    { icon: '💾', name: 'Disco SSD' },
    { icon: '🔌', name: 'USB' },
    { icon: '📡', name: 'Router' },
    { icon: '🗄️', name: 'Servidor' },
  ],
  spaceItems: [
    { icon: '🚀', name: 'Cohete' },
    { icon: '👨‍🚀', name: 'Astronauta' },
    { icon: '🪐', name: 'Planeta' },
    { icon: '🛰️', name: 'Satélite' },
    { icon: '⭐', name: 'Estrella' },
    { icon: '🌠', name: 'Meteorito' },
    { icon: '🌙', name: 'Luna' },
    { icon: '🛸', name: 'Nave espacial' },
    { icon: '🔭', name: 'Telescopio' },
    { icon: '☄️', name: 'Cometa' },
  ],
  pool: [],
  totalToSort: 10,
  sortedCount: 0,
  maxOnScreen: 4,
  spawnInterval: null,

  init() {
    this.sortedCount = 0;
    $('#sortFill').style.width = '0%';
    $('#sortPct').textContent = '0%';
    $('#sortStage').querySelectorAll('.floating-object').forEach(el => el.remove());

    // Elige 5 objetos de tecnología y 5 del espacio, en orden aleatorio
    const tech = [...this.techItems].sort(() => Math.random() - 0.5).slice(0, 5).map(o => ({ ...o, category: 'tech' }));
    const space = [...this.spaceItems].sort(() => Math.random() - 0.5).slice(0, 5).map(o => ({ ...o, category: 'space' }));
    this.pool = [...tech, ...space].sort(() => Math.random() - 0.5);
    this.totalToSort = this.pool.length;

    clearInterval(this.spawnInterval);
    this.spawnBatch();
    this.spawnInterval = setInterval(() => this.spawnBatch(), 1100);
  },

  spawnBatch() {
    const stage = $('#sortStage');
    const onScreen = stage.querySelectorAll('.floating-object').length;
    let toSpawn = Math.min(this.maxOnScreen - onScreen, this.pool.length);

    for (let i = 0; i < toSpawn; i++) {
      const data = this.pool.shift();
      if (data) this.spawnObject(data);
    }

    if (this.pool.length === 0 && stage.querySelectorAll('.floating-object').length === 0) {
      clearInterval(this.spawnInterval);
    }
  },

  spawnObject(data) {
    const stage = $('#sortStage');
    const stageRect = stage.getBoundingClientRect();
    const size = 70;
    const maxX = Math.max(stageRect.width - size, 20);
    const maxY = Math.max(stageRect.height - 140, 20); // deja espacio libre sobre los portales

    const el = document.createElement('div');
    el.className = 'floating-object';
    el.dataset.category = data.category;
    el.innerHTML = `<span>${data.icon}</span><span class="fo-label">${data.name}</span>`;

    const left = Math.random() * maxX;
    const top = Math.random() * maxY;
    el.style.left = left + 'px';
    el.style.top = top + 'px';
    el.dataset.origLeft = left;
    el.dataset.origTop = top;

    stage.appendChild(el);
    this.bindDrag(el);
  },

  bindDrag(el) {
    let dragging = null;

    const pointInPortal = (portalEl, x, y) => {
      const r = portalEl.getBoundingClientRect();
      return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    };

    const start = (clientX, clientY) => {
      const stage = $('#sortStage');
      const stageRect = stage.getBoundingClientRect();
      const elRect = el.getBoundingClientRect();
      dragging = {
        offsetX: clientX - elRect.left,
        offsetY: clientY - elRect.top,
      };
      el.classList.add('dragging');
    };

    const move = (clientX, clientY) => {
      if (!dragging) return;
      const stage = $('#sortStage');
      const stageRect = stage.getBoundingClientRect();
      const newLeft = clientX - stageRect.left - dragging.offsetX;
      const newTop = clientY - stageRect.top - dragging.offsetY;
      el.style.left = newLeft + 'px';
      el.style.top = newTop + 'px';

      const tech = $('#portalTech');
      const space = $('#portalSpace');
      tech.classList.toggle('portal-hover', pointInPortal(tech, clientX, clientY));
      space.classList.toggle('portal-hover', pointInPortal(space, clientX, clientY));
    };

    const end = (clientX, clientY) => {
      if (!dragging) return;
      const tech = $('#portalTech');
      const space = $('#portalSpace');
      tech.classList.remove('portal-hover');
      space.classList.remove('portal-hover');
      el.classList.remove('dragging');

      let droppedCategory = null;
      if (pointInPortal(tech, clientX, clientY)) droppedCategory = 'tech';
      else if (pointInPortal(space, clientX, clientY)) droppedCategory = 'space';

      if (droppedCategory && droppedCategory === el.dataset.category) {
        this.correctDrop(el);
      } else if (droppedCategory) {
        this.wrongDrop(el);
      } else {
        this.returnToOrigin(el);
      }
      dragging = null;
    };

    el.addEventListener('mousedown', (e) => { e.preventDefault(); start(e.clientX, e.clientY); });
    window.addEventListener('mousemove', (e) => move(e.clientX, e.clientY));
    window.addEventListener('mouseup', (e) => end(e.clientX, e.clientY));

    el.addEventListener('touchstart', (e) => {
      const t = e.touches[0];
      start(t.clientX, t.clientY);
    }, { passive: true });
    window.addEventListener('touchmove', (e) => {
      if (!dragging) return;
      const t = e.touches[0];
      move(t.clientX, t.clientY);
    }, { passive: true });
    window.addEventListener('touchend', (e) => {
      if (!dragging) return;
      const t = e.changedTouches[0];
      end(t.clientX, t.clientY);
    });
  },

  returnToOrigin(el) {
    el.style.left = el.dataset.origLeft + 'px';
    el.style.top = el.dataset.origTop + 'px';
  },

  wrongDrop(el) {
    playSfx('sfx-error');
    el.classList.add('wrong-shake');
    setTimeout(() => el.classList.remove('wrong-shake'), 300);
    this.returnToOrigin(el);
    this.showToast('Inténtalo nuevamente.');
  },

  showToast(msg) {
    const toast = $('#sortToast');
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => toast.classList.remove('show'), 1400);
  },

  correctDrop(el) {
    playSfx('sfx-sort');
    el.classList.add('correct-pop');
    setTimeout(() => el.remove(), 400);

    this.sortedCount++;
    const pct = Math.round((this.sortedCount / this.totalToSort) * 100);
    $('#sortFill').style.width = pct + '%';
    $('#sortPct').textContent = pct + '%';

    if (this.sortedCount >= this.totalToSort) {
      clearInterval(this.spawnInterval);
      setTimeout(() => this.complete(), 500);
    } else {
      this.spawnBatch();
    }
  },

  complete() {
    playSfx('sfx-success');
    $('#success5Text').textContent = `Excelente trabajo, ${Game.playerName}.`;
    $('#success5').classList.add('show');
  },
};

$('#btnGoFinal').addEventListener('click', () => {
  playSfx('sfx-click');
  $('#success5').classList.remove('show');
  $('#missionTracker').classList.remove('tracker-visible');
  showScreen('screen-final');
  Final.init();
});

/* =============================================================
   PANTALLA FINAL — animación de la estación + certificado
============================================================= */
const Final = {
  init() {
    playSfx('sfx-fanfare');
    $('#certName').textContent = Game.playerName;
    Game.elapsedMs = stopTimer();

    // Reinicia la animación del cohete cada vez que se entra a esta pantalla
    const rocket = $('#finalRocket');
    rocket.style.animation = 'none';
    void rocket.offsetWidth;
    rocket.style.animation = '';

    // Muestra el certificado tras disfrutar la animación de la estación
    setTimeout(() => {
      $('#certificate').classList.add('show');
    }, 2600);
  },
};

$('#btnClaimBadge').addEventListener('click', () => {
  playSfx('sfx-click');
  // El personal de IT entrega la insignia física (sticker) al niño en
  // persona; en pantalla, cerramos el certificado y mostramos el ranking.
  $('#certificate').classList.remove('show');

  const highlightIndex = saveScore(Game.playerName, Game.elapsedMs, Game.avatar);
  renderRanking(highlightIndex);
  showScreen('screen-ranking');
  startRestartCountdown();
});

/* =============================================================
   PANTALLA RANKING — reinicio automático
   Muestra el Top 10 y regresa solo a la pantalla de bienvenida
   tras unos segundos, dejando el kiosko listo para el siguiente
   jugador. El botón permite saltarse la espera.
============================================================= */
const RESTART_SECONDS = 15;
let restartCountdownInterval = null;

function startRestartCountdown() {
  let secondsLeft = RESTART_SECONDS;
  const span = $('#restartCountdown');
  span.textContent = secondsLeft;

  clearInterval(restartCountdownInterval);
  restartCountdownInterval = setInterval(() => {
    secondsLeft--;
    span.textContent = Math.max(secondsLeft, 0);
    if (secondsLeft <= 0) {
      clearInterval(restartCountdownInterval);
      resetGame();
    }
  }, 1000);
}

$('#btnRankingRestart').addEventListener('click', () => {
  playSfx('sfx-click');
  clearInterval(restartCountdownInterval);
  resetGame();
});

/** Reinicia todo el estado del juego y vuelve a la pantalla de bienvenida. */
function resetGame() {
  clearInterval(restartCountdownInterval);
  clearInterval(Game.timerInterval);
  clearInterval(Mission3.spawnInterval);
  clearInterval(Mission4.degradeTimer);
  clearInterval(Mission5.spawnInterval);

  Game.playerName = '';
  Game.avatar = '🤖';
  Game.currentMission = 0;
  Game.startTime = null;
  Game.elapsedMs = 0;

  $('#playerName').value = '';
  $('#btnStart').disabled = true;
  $('#mascot').textContent = Game.avatar;
  avatarButtons.forEach(b => {
    const isDefault = b.dataset.avatar === Game.avatar;
    b.classList.toggle('selected', isDefault);
    b.setAttribute('aria-checked', isDefault ? 'true' : 'false');
  });
  $('#missionTracker').classList.remove('tracker-visible');
  $('#timerBadge').classList.remove('timer-visible');
  $('#timerBadge').textContent = '⏱️ 00:00';

  ['success1', 'success2', 'success3', 'success4', 'success5', 'certificate'].forEach(id => {
    $('#' + id).classList.remove('show');
  });

  showScreen('screen-welcome');
}
