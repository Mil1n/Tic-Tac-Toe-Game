const boardEl = document.getElementById('board');
const winLineEl = document.getElementById('winLine');
const statusText = document.getElementById('statusText');
const timerPill = document.getElementById('timerPill');
const scoreXEl = document.getElementById('scoreX');
const scoreOEl = document.getElementById('scoreO');
const scoreDrawEl = document.getElementById('scoreDraw');
const xLabel = document.getElementById('xLabel');
const oLabel = document.getElementById('oLabel');
const restartBtn = document.getElementById('restartBtn');
const newMatchBtn = document.getElementById('newMatchBtn');
const toastEl = document.getElementById('toast');
const reactionBurst = document.getElementById('reactionBurst');
const opponentSelect = document.getElementById('opponentSelect');
const difficultySelect = document.getElementById('difficultySelect');
const timerSelect = document.getElementById('timerSelect');
const themeSelect = document.getElementById('themeSelect');
const soundBtn = document.getElementById('soundBtn');
const powerPanel = document.getElementById('powerPanel');
const roomCode = document.getElementById('roomCode');
const copyRoomBtn = document.getElementById('copyRoomBtn');
const xpText = document.getElementById('xpText');
const xpBar = document.getElementById('xpBar');
const rankText = document.getElementById('rankText');
const ratingText = document.getElementById('ratingText');
const hintBtn = document.getElementById('hintBtn');
const replayBtn = document.getElementById('replayBtn');
const winRateText = document.getElementById('winRateText');
const streakText = document.getElementById('streakText');
const fastestWinText = document.getElementById('fastestWinText');
const favoriteModeText = document.getElementById('favoriteModeText');
const achievementList = document.getElementById('achievementList');
const historyList = document.getElementById('historyList');
const onlineStatus = document.getElementById('onlineStatus');

const WIN_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];
const LINE_STYLES = {
  '0,1,2': { top: '16.66%', left: '8%', width: '84%', rotate: '0deg' },
  '3,4,5': { top: '50%', left: '8%', width: '84%', rotate: '0deg' },
  '6,7,8': { top: '83.33%', left: '8%', width: '84%', rotate: '0deg' },
  '0,3,6': { top: '50%', left: '-25.34%', width: '84%', rotate: '90deg' },
  '1,4,7': { top: '50%', left: '8%', width: '84%', rotate: '90deg' },
  '2,5,8': { top: '50%', left: '41.33%', width: '84%', rotate: '90deg' },
  '0,4,8': { top: '50%', left: '-11%', width: '122%', rotate: '45deg' },
  '2,4,6': { top: '50%', left: '-11%', width: '122%', rotate: '-45deg' },
};
const STORAGE_KEY = 'neotac-2025-state-v1';
const AI_PLAYER = 'O';
const HUMAN_PLAYER = 'X';
const RANKS = [
  { name: 'Bronze I', xp: 0 },
  { name: 'Silver III', xp: 5 },
  { name: 'Gold II', xp: 12 },
  { name: 'Platinum I', xp: 24 },
  { name: 'Neon Master', xp: 40 },
];
const ACHIEVEMENTS = [
  { id: 'first-win', title: 'First Spark', description: 'Win your first round.' },
  { id: 'three-move', title: 'Clean Line', description: 'Win with only three marks.' },
  { id: 'master-slayer', title: 'Master Slayer', description: 'Beat Master AI.' },
  { id: 'power-user', title: 'Power User', description: 'Win a Power-Ups round.' },
  { id: 'speed-runner', title: 'Speed Runner', description: 'Win a timed round with 20+ seconds left.' },
];

let cells = Array(9).fill('');
let blockedCells = new Set();
let turn = HUMAN_PLAYER;
let gameOver = false;
let selectedPower = '';
let doubleMovesRemaining = 0;
let lastMove = -1;
let timerId = 0;
let roundStartedAt = Date.now();
let moveLog = [];
let replayTimerId = 0;
let hintIndex = -1;
let focusedCell = 0;
let secondsLeft = Number(timerSelect.value);
let state = {
  mode: 'classic',
  opponent: 'ai',
  difficulty: 'adaptive',
  timerLength: 60,
  theme: 'cosmic',
  symbols: ['X', 'O'],
  scores: { X: 0, O: 0, draw: 0 },
  usedPowers: { X: [], O: [] },
  sound: true,
  xp: 0,
  rating: 1000,
  stats: { wins: 0, losses: 0, draws: 0, streak: 0, fastestWin: null, modes: { classic: 0, timed: 0, powerups: 0, online: 0 } },
  history: [],
  achievements: [],
};

const audio = {
  move: createTone(520, 0.06, 'triangle'),
  power: createTone(310, 0.08, 'sawtooth'),
  win: createTone(780, 0.18, 'sine'),
  draw: createTone(220, 0.18, 'triangle'),
};

function createTone(freq, duration, type) {
  return () => {
    if (!state.sound) return;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = freq;
    osc.type = type;
    gain.gain.setValueAtTime(0.025, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  };
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function loadState() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return;
  const stored = JSON.parse(raw);
  state = {
    ...state,
    ...stored,
    scores: { ...state.scores, ...stored.scores },
    stats: { ...state.stats, ...stored.stats, modes: { ...state.stats.modes, ...stored.stats?.modes } },
    usedPowers: { X: [], O: [] },
    history: stored.history || [],
    achievements: stored.achievements || [],
  };
}

function currentSymbol(player = turn) {
  return player === 'X' ? state.symbols[0] : state.symbols[1];
}

function isAiTurn() {
  return state.opponent === 'ai' && turn === AI_PLAYER && !gameOver;
}

function renderBoard(highlight = []) {
  boardEl.innerHTML = '';
  cells.forEach((value, index) => {
    const btn = document.createElement('button');
    const classes = ['cell'];
    if (value) classes.push(value.toLowerCase());
    if (blockedCells.has(index)) classes.push('blocked');
    if (highlight.includes(index)) classes.push('win');
    if (index === lastMove) classes.push('pop');
    if (index === hintIndex) classes.push('hint');

    btn.className = classes.join(' ');
    btn.type = 'button';
    btn.textContent = blockedCells.has(index) ? '✕' : (value ? currentSymbol(value) : '');
    btn.ariaLabel = `Cell ${index + 1}${value ? ` occupied by ${value}` : blockedCells.has(index) ? ' blocked' : ' empty'}`;
    btn.tabIndex = index === focusedCell ? 0 : -1;
    btn.disabled = gameOver || isAiTurn() || (Boolean(value) && selectedPower !== 'swap') || (blockedCells.has(index) && selectedPower !== 'swap');
    btn.addEventListener('click', () => handleCellClick(index));
    boardEl.appendChild(btn);
  });

  document.querySelectorAll('.mode-card').forEach((button) => button.classList.toggle('active', button.dataset.mode === state.mode));
  scoreXEl.textContent = state.scores.X;
  scoreOEl.textContent = state.scores.O;
  scoreDrawEl.textContent = state.scores.draw;
  xLabel.textContent = `Player ${state.symbols[0]}`;
  oLabel.textContent = state.opponent === 'ai' ? `AI ${state.symbols[1]}` : `Player ${state.symbols[1]}`;
  powerPanel.hidden = state.mode !== 'powerups';
  document.body.dataset.theme = state.theme;
  themeSelect.value = state.theme;
  opponentSelect.value = state.opponent;
  difficultySelect.value = state.difficulty;
  timerSelect.value = String(state.timerLength);
  soundBtn.textContent = state.sound ? '🔊' : '🔇';
  soundBtn.setAttribute('aria-pressed', String(state.sound));
  updateStatus();
  updatePowerButtons();
  updateSeason();
  updateIntel();
  replayBtn.disabled = state.history.length === 0;
}


function updateStatus() {
  if (gameOver) return;
  if (selectedPower === 'swap') statusText.textContent = `${currentSymbol()} Swap: tap an enemy mark to convert it.`;
  else if (selectedPower === 'block') statusText.textContent = `${currentSymbol()} Block: tap an empty cell to lock it.`;
  else if (doubleMovesRemaining > 0) statusText.textContent = `${currentSymbol()} double move armed — play again.`;
  else if (isAiTurn()) statusText.textContent = 'Adaptive AI is calculating the cleanest line...';
  else statusText.textContent = `${state.mode === 'online' ? 'Online room' : 'Your move'}, Player ${currentSymbol()}`;

  if (state.mode === 'timed') {
    timerPill.textContent = `${secondsLeft}s`;
    timerPill.classList.toggle('danger', secondsLeft <= 10);
  } else {
    timerPill.textContent = state.mode === 'online' ? 'PvP' : '∞';
    timerPill.classList.remove('danger');
  }
}

function updatePowerButtons() {
  document.querySelectorAll('.power-card').forEach((button) => {
    const power = button.dataset.power;
    const used = state.usedPowers[turn]?.includes(power);
    button.disabled = gameOver || state.mode !== 'powerups' || isAiTurn() || used;
    button.classList.toggle('armed', selectedPower === power);
  });
}

function updateSeason() {
  const nextRank = RANKS.find((rank) => rank.xp > state.xp) || RANKS[RANKS.length - 1];
  const currentRank = [...RANKS].reverse().find((rank) => state.xp >= rank.xp) || RANKS[0];
  const previousXp = currentRank.xp;
  const span = Math.max(1, nextRank.xp - previousXp);
  const progress = Math.min(1, (state.xp - previousXp) / span);
  xpText.textContent = nextRank === currentRank ? `${state.xp} XP` : `${state.xp} / ${nextRank.xp}`;
  xpBar.style.width = `${progress * 100}%`;
  ratingText.textContent = state.rating;
  rankText.textContent = currentRank.name;
}

function updateIntel() {
  const totalFinished = state.stats.wins + state.stats.losses + state.stats.draws;
  winRateText.textContent = totalFinished ? `${Math.round((state.stats.wins / totalFinished) * 100)}%` : '0%';
  streakText.textContent = state.stats.streak;
  fastestWinText.textContent = state.stats.fastestWin ? `${state.stats.fastestWin}s` : '—';
  const favorite = Object.entries(state.stats.modes).sort((a, b) => b[1] - a[1])[0]?.[0] || 'classic';
  favoriteModeText.textContent = favorite[0].toUpperCase() + favorite.slice(1);

  achievementList.innerHTML = ACHIEVEMENTS.map((achievement) => {
    const unlocked = state.achievements.includes(achievement.id);
    return `<li class="${unlocked ? 'unlocked' : ''}"><strong>${unlocked ? '🏆' : '🔒'} ${achievement.title}</strong>${achievement.description}</li>`;
  }).join('');

  historyList.innerHTML = state.history.length
    ? state.history.slice(0, 6).map((entry) => `<li><strong>${entry.result} · ${entry.mode}</strong><small>${entry.moves} moves · ${entry.duration}s · ${entry.when}</small></li>`).join('')
    : '<li>No completed rounds yet.</li>';

  onlineStatus.textContent = state.mode === 'online'
    ? `Room ${roomCode.textContent} is staged for friend-code PvP. Local sync is active; connect a realtime backend next.`
    : 'Friend-room demo is ready. Copy a code, invite a friend, and sync the room in a future backend.';
}

function unlockAchievement(id) {
  if (state.achievements.includes(id)) return;
  state.achievements.push(id);
  const achievement = ACHIEVEMENTS.find((item) => item.id === id);
  if (achievement) showToast(`Achievement unlocked: ${achievement.title}`);
}

function recordRound(result, winner = '') {
  const duration = Math.max(1, Math.round((Date.now() - roundStartedAt) / 1000));
  state.stats.modes[state.mode] = (state.stats.modes[state.mode] || 0) + 1;
  if (result === 'win') {
    state.stats.wins += 1;
    state.stats.streak += 1;
    state.stats.fastestWin = state.stats.fastestWin ? Math.min(state.stats.fastestWin, duration) : duration;
    unlockAchievement('first-win');
    if (cells.filter((cell) => cell === HUMAN_PLAYER).length === 3) unlockAchievement('three-move');
    if (state.difficulty === 'master' && state.opponent === 'ai') unlockAchievement('master-slayer');
    if (state.mode === 'powerups') unlockAchievement('power-user');
    if (state.mode === 'timed' && secondsLeft >= 20) unlockAchievement('speed-runner');
  } else if (result === 'loss') {
    state.stats.losses += 1;
    state.stats.streak = 0;
  } else {
    state.stats.draws += 1;
  }

  state.history.unshift({
    result: winner ? `Player ${currentSymbol(winner)} ${result}` : result,
    mode: state.mode,
    moves: moveLog.length,
    duration,
    when: new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
    replay: [...moveLog],
  });
  state.history = state.history.slice(0, 20);
}

function showHint() {
  if (gameOver || isAiTurn()) return;
  const move = findTacticalMove(turn) ?? findTacticalMove(turn === 'X' ? 'O' : 'X') ?? chooseStrategicMove(turn);
  if (move == null || move === -1) return showToast('No useful hint available.');
  hintIndex = move;
  renderBoard();
  showToast(`Hint: try cell ${move + 1}.`);
  window.clearTimeout(showHint.timeoutId);
  showHint.timeoutId = window.setTimeout(() => { hintIndex = -1; renderBoard(); }, 2200);
}

function chooseStrategicMove(player) {
  const available = cells.map((value, index) => (!value && !blockedCells.has(index) ? index : -1)).filter((index) => index !== -1);
  if (!available.length) return -1;
  if (available.includes(4)) return 4;
  return available.find((index) => [0, 2, 6, 8].includes(index)) ?? available[0];
}

function replayLastRound() {
  const last = state.history[0];
  if (!last?.replay?.length) return;
  window.clearInterval(replayTimerId);
  const snapshot = { cells: [...cells], blocked: new Set(blockedCells), turn, gameOver, lastMove };
  cells = Array(9).fill('');
  blockedCells = new Set();
  roundStartedAt = Date.now();
  moveLog = [];
  hintIndex = -1;
  gameOver = true;
  lastMove = -1;
  winLineEl.classList.remove('show');
  let step = 0;
  renderBoard();
  showToast('Replaying last round...');
  replayTimerId = window.setInterval(() => {
    const move = last.replay[step];
    if (!move) {
      window.clearInterval(replayTimerId);
      cells = snapshot.cells;
      blockedCells = snapshot.blocked;
      turn = snapshot.turn;
      gameOver = snapshot.gameOver;
      lastMove = snapshot.lastMove;
      renderBoard();
      showToast('Replay finished.');
      return;
    }
    if (move.type === 'block') blockedCells.add(move.index);
    else if (move.type !== 'double') cells[move.index] = move.player;
    lastMove = move.index;
    renderBoard();
    step += 1;
  }, 520);
}

function handleCellClick(index) {
  if (gameOver || isAiTurn()) return;
  if (selectedPower) {
    usePower(index);
    return;
  }
  placeMark(index);
}

function placeMark(index) {
  if (cells[index] || blockedCells.has(index)) return;
  cells[index] = turn;
  moveLog.push({ player: turn, index, type: 'mark' });
  lastMove = index;
  vibrate(14);
  audio.move();

  if (checkRoundEnd()) return;

  if (doubleMovesRemaining > 0) {
    doubleMovesRemaining -= 1;
    showToast('Double Move: take your bonus tap.');
    renderBoard();
    if (isAiTurn()) window.setTimeout(aiMove, 430);
    return;
  }

  switchTurn();
}

function switchTurn() {
  turn = turn === 'X' ? 'O' : 'X';
  selectedPower = '';
  renderBoard();
  if (isAiTurn()) window.setTimeout(aiMove, 430);
}

function usePower(index) {
  if (!selectedPower || state.usedPowers[turn].includes(selectedPower)) return;

  if (selectedPower === 'swap') {
    const enemy = turn === 'X' ? 'O' : 'X';
    if (cells[index] !== enemy) return showToast('Swap can only target an enemy mark.');
    cells[index] = turn;
    moveLog.push({ player: turn, index, type: 'swap' });
    lastMove = index;
  }

  if (selectedPower === 'block') {
    if (cells[index] || blockedCells.has(index)) return showToast('Block needs an empty cell.');
    blockedCells.add(index);
    moveLog.push({ player: turn, index, type: 'block' });
    lastMove = index;
  }

  if (selectedPower === 'double') {
    doubleMovesRemaining = 1;
    showToast('Double Move armed — place your first mark.');
  } else {
    audio.power();
    vibrate(24);
  }

  state.usedPowers[turn].push(selectedPower);
  if (selectedPower === 'double') moveLog.push({ player: turn, index, type: 'double' });
  const consumedPower = selectedPower;
  selectedPower = '';
  saveState();

  if (consumedPower !== 'double' && checkRoundEnd()) return;
  renderBoard();
  if (consumedPower !== 'double') switchTurn();
}

function findWin(board = cells) {
  for (const line of WIN_LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[b] === board[c]) return { winner: board[a], line };
  }
  return null;
}

function checkRoundEnd() {
  const winData = findWin();
  if (winData) {
    gameOver = true;
    state.scores[winData.winner] += 1;
    if (winData.winner === HUMAN_PLAYER) {
      state.xp += 1;
      state.rating += 18;
    } else {
      state.rating = Math.max(800, state.rating - 8);
    }
    recordRound(winData.winner === HUMAN_PLAYER ? 'win' : 'loss', winData.winner);
    stopTimer();
    renderBoard(winData.line);
    drawWinLine(winData.line);
    statusText.textContent = `${winData.winner === HUMAN_PLAYER ? 'Victory' : 'Round won'} for Player ${currentSymbol(winData.winner)}.`;
    showToast(`Player ${currentSymbol(winData.winner)} wins!`);
    audio.win();
    saveState();
    return true;
  }

  if (cells.every(Boolean) || cells.filter(Boolean).length + blockedCells.size === 9) {
    gameOver = true;
    state.scores.draw += 1;
    state.xp += 0.5;
    recordRound('draw');
    stopTimer();
    renderBoard();
    statusText.textContent = 'Draw — the grid is perfectly balanced.';
    showToast('Draw! No clean line survived.');
    audio.draw();
    saveState();
    return true;
  }
  return false;
}

function drawWinLine(line) {
  const style = LINE_STYLES[line.join(',')];
  if (!style) return;
  Object.assign(winLineEl.style, {
    top: style.top,
    left: style.left,
    width: style.width,
    transform: `rotate(${style.rotate})`,
  });
  winLineEl.classList.add('show');
}

function aiMove() {
  if (!isAiTurn()) return;
  if (state.mode === 'powerups' && tryAiPower()) return;
  const move = chooseAiMove();
  if (move === -1) return;
  placeMark(move);
}

function tryAiPower() {
  const enemyThreat = findTacticalMove(HUMAN_PLAYER);
  if (enemyThreat != null && !state.usedPowers.O.includes('block')) {
    selectedPower = 'block';
    usePower(enemyThreat);
    return true;
  }
  const winMove = findTacticalMove(AI_PLAYER);
  if (winMove != null && !state.usedPowers.O.includes('double')) {
    selectedPower = 'double';
    usePower(-1);
    return false;
  }
  return false;
}

function chooseAiMove() {
  const available = cells.map((value, index) => (!value && !blockedCells.has(index) ? index : -1)).filter((index) => index !== -1);
  if (!available.length) return -1;

  const difficulty = state.difficulty === 'adaptive' ? adaptiveDifficulty() : state.difficulty;
  if (difficulty === 'rookie') return available[Math.floor(Math.random() * available.length)];
  if (difficulty === 'master') return minimax([...cells], AI_PLAYER).index ?? available[0];

  const tactical = findTacticalMove(AI_PLAYER) ?? findTacticalMove(HUMAN_PLAYER);
  return tactical ?? available[Math.floor(Math.random() * available.length)];
}

function adaptiveDifficulty() {
  const delta = state.scores.X - state.scores.O;
  if (delta >= 2) return 'master';
  if (delta <= -2) return 'rookie';
  return 'balanced';
}

function findTacticalMove(player) {
  for (let i = 0; i < cells.length; i += 1) {
    if (cells[i] || blockedCells.has(i)) continue;
    const test = [...cells];
    test[i] = player;
    if (findWin(test)) return i;
  }
  return null;
}

function minimax(board, currentTurn) {
  const result = findWin(board);
  if (result?.winner === AI_PLAYER) return { score: 10 };
  if (result?.winner === HUMAN_PLAYER) return { score: -10 };

  const available = board.map((value, index) => (!value && !blockedCells.has(index) ? index : -1)).filter((index) => index !== -1);
  if (!available.length) return { score: 0 };

  const moves = available.map((index) => {
    board[index] = currentTurn;
    const nextTurn = currentTurn === 'O' ? 'X' : 'O';
    const score = minimax(board, nextTurn).score;
    board[index] = '';
    return { index, score };
  });

  return currentTurn === AI_PLAYER
    ? moves.reduce((best, move) => (move.score > best.score ? move : best), { score: -Infinity })
    : moves.reduce((best, move) => (move.score < best.score ? move : best), { score: Infinity });
}

function restartRound(message = 'Round rebooted') {
  cells = Array(9).fill('');
  blockedCells = new Set();
  roundStartedAt = Date.now();
  moveLog = [];
  hintIndex = -1;
  turn = HUMAN_PLAYER;
  gameOver = false;
  selectedPower = '';
  doubleMovesRemaining = 0;
  lastMove = -1;
  state.usedPowers = { X: [], O: [] };
  winLineEl.classList.remove('show');
  resetTimer();
  renderBoard();
  showToast(message);
}

function newMatch() {
  state.scores = { X: 0, O: 0, draw: 0 };
  state.xp = 0;
  state.rating = 1000;
  restartRound('New season match started');
  saveState();
}

function resetTimer() {
  stopTimer();
  secondsLeft = Number(state.timerLength);
  if (state.mode === 'timed') {
    timerId = window.setInterval(() => {
      secondsLeft -= 1;
      updateStatus();
      if (secondsLeft <= 0) finishByTimer();
    }, 1000);
  }
}

function stopTimer() {
  window.clearInterval(timerId);
  timerId = 0;
}

function finishByTimer() {
  stopTimer();
  gameOver = true;
  const xCount = cells.filter((cell) => cell === 'X').length;
  const oCount = cells.filter((cell) => cell === 'O').length;
  if (xCount === oCount) {
    state.scores.draw += 1;
    recordRound('draw');
  } else {
    const winner = xCount > oCount ? 'X' : 'O';
    state.scores[winner] += 1;
    recordRound(winner === HUMAN_PLAYER ? 'win' : 'loss', winner);
  }
  statusText.textContent = xCount === oCount ? 'Time! Draw by equal control.' : 'Time! Territory advantage decides the round.';
  showToast(statusText.textContent);
  audio.draw();
  renderBoard();
  saveState();
}

function showToast(message) {
  toastEl.textContent = message;
  toastEl.classList.add('show');
  window.clearTimeout(showToast.timeoutId);
  showToast.timeoutId = window.setTimeout(() => toastEl.classList.remove('show'), 1900);
}

function vibrate(ms) {
  if (navigator.vibrate) navigator.vibrate(ms);
}

function applyMode(nextMode) {
  state.mode = nextMode;
  if (nextMode === 'online') state.opponent = 'human';
  document.querySelectorAll('.mode-card').forEach((button) => button.classList.toggle('active', button.dataset.mode === nextMode));
  restartRound(`${nextMode[0].toUpperCase()}${nextMode.slice(1)} mode online`);
  saveState();
}

function applySymbols(symbolString) {
  state.symbols = [...symbolString];
  document.querySelectorAll('.symbol-option').forEach((button) => button.classList.toggle('active', button.dataset.symbols === symbolString));
  renderBoard();
  saveState();
}

function wireEvents() {
  document.querySelectorAll('.mode-card').forEach((button) => button.addEventListener('click', () => applyMode(button.dataset.mode)));
  document.querySelectorAll('.symbol-option').forEach((button) => button.addEventListener('click', () => applySymbols(button.dataset.symbols)));
  document.querySelectorAll('.power-card').forEach((button) => button.addEventListener('click', () => {
    if (button.disabled) return;
    selectedPower = selectedPower === button.dataset.power ? '' : button.dataset.power;
    audio.power();
    renderBoard();
  }));
  document.querySelectorAll('[data-reaction]').forEach((button) => button.addEventListener('click', () => showReaction(button.dataset.reaction)));

  opponentSelect.addEventListener('change', (event) => {
    state.opponent = event.target.value;
    if (state.mode === 'online' && state.opponent === 'ai') state.mode = 'classic';
    restartRound(state.opponent === 'ai' ? 'Adaptive AI connected' : 'Local PvP ready');
    saveState();
  });
  difficultySelect.addEventListener('change', (event) => { state.difficulty = event.target.value; saveState(); renderBoard(); });
  timerSelect.addEventListener('change', (event) => { state.timerLength = Number(event.target.value); restartRound(`${state.timerLength}s timer set`); saveState(); });
  themeSelect.addEventListener('change', (event) => { state.theme = event.target.value; renderBoard(); saveState(); });
  soundBtn.addEventListener('click', () => { state.sound = !state.sound; renderBoard(); saveState(); });
  restartBtn.addEventListener('click', () => restartRound());
  newMatchBtn.addEventListener('click', newMatch);
  hintBtn.addEventListener('click', showHint);
  replayBtn.addEventListener('click', replayLastRound);
  copyRoomBtn.addEventListener('click', () => {
    navigator.clipboard?.writeText(roomCode.textContent);
    showToast('Friend code copied for Online PvP.');
  });
  boardEl.addEventListener('keydown', handleBoardKeys);
  window.addEventListener('keydown', handleGlobalKeys);
}

function handleBoardKeys(event) {
  const deltas = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 3, ArrowUp: -3 };
  if (event.key in deltas) {
    event.preventDefault();
    focusedCell = (focusedCell + deltas[event.key] + 9) % 9;
    renderBoard();
    boardEl.children[focusedCell]?.focus();
  }
}

function handleGlobalKeys(event) {
  if (event.target.matches('input, select, textarea')) return;
  if (event.key.toLowerCase() === 'h') showHint();
  if (event.key.toLowerCase() === 'r') replayLastRound();
}

function showReaction(reaction) {
  reactionBurst.textContent = reaction;
  reactionBurst.classList.remove('show');
  window.requestAnimationFrame(() => reactionBurst.classList.add('show'));
  audio.power();
}

function boot() {
  loadState();
  roomCode.textContent = `NEO-${Math.floor(1000 + Math.random() * 9000)}`;
  wireEvents();
  document.querySelectorAll('.mode-card').forEach((button) => button.classList.toggle('active', button.dataset.mode === state.mode));
  document.querySelectorAll('.symbol-option').forEach((button) => button.classList.toggle('active', button.dataset.symbols === state.symbols.join('')));
  resetTimer();
  registerServiceWorker();
  renderBoard();
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}

boot();
