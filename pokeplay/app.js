/* PokePlay's interface. The emulator core is in gba/, save state storage in savestates.js. */

const $ = (id) => document.getElementById(id);
const all = (selector) => Array.from(document.querySelectorAll(selector));

let gba = null;           // The running machine, or null
let romBuffer = null;
let romName = '';
let romId = '';
let speed = 1;
let editing = false;

const biosReady = fetch('pokeplay/gba/bios.bin').then((res) => {
  if (!res.ok) throw new Error('BIOS: HTTP ' + res.status);
  return res.arrayBuffer();
});
biosReady.catch((e) => console.error('[PokePlay]', e));

function readJson(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch (e) { return fallback; }
}

function writeSetting(key, value) {
  try { localStorage.setItem(key, value); } catch (e) { console.warn('[PokePlay] Setting not saved:', e); }
}

// ─── Views ─────────────────────────────────────────────────────────

function showView(id) {
  all('.view').forEach((view) => view.classList.toggle('active', view.id === id));
  all('nav [data-view]').forEach((btn) => btn.classList.toggle('current', btn.dataset.view === id));
  const playing = id === 'view-emulator';
  document.body.classList.toggle('playing', playing);
  toggleDrawer(false);
  if (editing) setEditing(false);
  if (!playing && document.fullscreenElement) document.exitFullscreen();
  hold('away', !playing);
  window.scrollTo(0, 0);
}

function switchView(id) {
  if ($(id).classList.contains('active')) { toggleDrawer(false); return; }
  // An entry in the history, so that Back on a phone goes back a page instead of closing the game
  history.pushState({ view: id }, '');
  showView(id);
}

window.addEventListener('popstate', (e) => showView((e.state && e.state.view) || 'view-home'));

function renderLibrary() {
  $('library-grid').innerHTML = GAMES_DATA.map((game) => `
    <button class="game-card" onclick="launchGame('${game.id}')" title="${game.desc}">
      <img src="${game.poster}" loading="lazy" alt="">
      <span class="game-title">${game.title}</span>
      <span class="game-genre">${game.genre}</span>
    </button>`).join('');
  renderContinue();
}

// The game that was played last, one tap away
function renderContinue() {
  const game = GAMES_DATA.find((g) => g.id === localStorage.getItem('pokeplay_last_game'));
  const btn = $('btn-continue');
  btn.classList.toggle('hidden', !game);
  if (!game) return;
  btn.textContent = 'Continue ' + game.title;
  btn.onclick = () => (gba && romName === game.title ? switchView('view-emulator') : launchGame(game.id));
}

function toggleDrawer(open) {
  $('side-panel').classList.toggle('open', open);
  $('backdrop').classList.toggle('open', open);
  hold('menu', open && isHandheld());
}

// Touch screens and narrow windows get the console layout, everything else the desktop one
const handheldQuery = window.matchMedia('(pointer: coarse), (max-width: 900px)');
const isHandheld = () => handheldQuery.matches;

function deviceType() {
  if (!window.matchMedia('(pointer: coarse)').matches) return 'computer';
  return Math.min(screen.width, screen.height) >= 600 ? 'tablet' : 'phone';
}

function applyDeviceLayout() {
  document.body.classList.toggle('handheld', isHandheld());
  document.body.classList.toggle('desktop', !isHandheld());
  toggleDrawer(false);
  if (editing && !isHandheld()) setEditing(false);
}

// ─── Running games ─────────────────────────────────────────────────

let launchCount = 0;

async function launchGame(gameId) {
  const game = GAMES_DATA.find((g) => g.id === gameId);
  const launch = ++launchCount;
  if (isHandheld()) enterFullscreen();   // Only allowed directly in response to the tap
  showToast('Loading ' + game.title + '…', 'info', { duration: 60000 });
  try {
    const res = await fetch(encodeURI(game.file).replace(/#/g, '%23'));
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const buffer = await res.arrayBuffer();
    if (launch === launchCount) {   // Unless another was picked since
      if (await startGame(buffer, game.title)) {
        writeSetting('pokeplay_last_game', game.id);
        renderContinue();
      }
    }
  } catch (e) {
    console.error('[PokePlay]', e);
    if (launch === launchCount) showToast('Could not download ' + game.title, 'error');
  }
}

function chooseRom() {
  $('rom-input').click();
}

async function openRomFile(file) {
  if (!file) return;
  const launch = ++launchCount;
  try {
    const buffer = await file.arrayBuffer();
    if (launch === launchCount) await startGame(buffer, file.name.replace(/\.\w+$/, ''));
  } catch (e) {
    console.error('[PokePlay]', e);
    showToast('Could not read that file', 'error');
  }
}

/** Resolves to true once the game is running. */
async function startGame(buffer, name) {
  let bios;
  try {
    bios = await biosReady;
  } catch (e) {
    showToast('The emulator did not load completely. Refresh the page.', 'error');
    return;
  }

  const machine = new GameBoyAdvance();
  machine.setCanvas($('gba-canvas'));
  machine.setBios(bios);
  let valid = false;
  try { valid = machine.setRom(buffer); } catch (e) { console.error('[PokePlay]', e); }
  if (!valid) {
    closeAudio(machine);
    showToast('That is not a Game Boy Advance game', 'error');
    return;
  }

  if (gba) { gba.pause(); closeAudio(gba); }
  gba = machine;
  romBuffer = buffer;
  romName = name;
  romId = SaveStates.romId(buffer);
  undoState = null;
  gba.setSpeed(speed);
  gba.crashCallback = (e) => {
    console.error('[PokePlay] Game crashed:', e);
    hold('crash', true);
    showToast('The game crashed. Restart it or load a save state.', 'error', { duration: 8000 });
  };

  $('empty-state').classList.add('hidden');
  all('.needs-game').forEach((btn) => { btn.disabled = false; });
  holds.delete('user');
  holds.delete('crash');
  switchView('view-emulator');
  refreshPlayback();
  renderSaveSlots();
  // Newcomers see the controls for their device before their first game begins
  if (!localStorage.getItem('pokeplay_guide_' + deviceType())) toggleGuide(true);
  showToast(name, 'success');
  return true;
}

function closeAudio(machine) {
  if (machine.audio.context) machine.audio.context.close();
}

function resetGame() {
  if (gba) startGame(romBuffer, romName);
}

// The game is stopped for as long as there is at least one reason to: the player
// paused it, the menu is open, the page is in the background and so on.
const holds = new Set();

function hold(reason, on) {
  if (holds.has(reason) === on) return;
  if (on) holds.add(reason); else holds.delete(reason);
  refreshPlayback();
}

function refreshPlayback() {
  const paused = holds.has('user');
  all('.pause-btn').forEach((btn) => {
    btn.textContent = paused ? 'Resume' : 'Pause';
    btn.classList.toggle('on', paused);
  });
  $('paused-badge').classList.toggle('hidden', !gba || !paused);
  $('status-text').textContent = gba ? romName : 'No game loaded';
  if (!gba) return;
  if (holds.size) {
    gba.pause();
    releaseAllButtons();
  } else {
    gba.runStable();
  }
}

function togglePause() {
  if (gba) hold('user', !holds.has('user'));
}

function setSpeed(value) {
  speed = value;
  all('#speed-row .btn').forEach((btn) => btn.classList.toggle('on', Number(btn.dataset.speed) === value));
  $('ctrl-speed').textContent = value + '×';
  $('ctrl-speed').classList.toggle('on', value > 1);
  if (gba) gba.setSpeed(value);
}

function cycleSpeed() {
  setSpeed({ 1: 2, 2: 4, 4: 8, 8: 1 }[speed]);
}

function enterFullscreen() {
  const root = document.documentElement;
  if (root.requestFullscreen && !document.fullscreenElement) root.requestFullscreen().catch(() => {});
}

function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else enterFullscreen();
}

// ─── Save states ───────────────────────────────────────────────────

// The last three quick saves are kept, each new one takes the place of the oldest.
// The numbered slots only ever change when the player says so.
const QUICK_SLOTS = ['quick', 'quick2', 'quick3'];
const SLOTS = ['1', '2', '3', '4', '5', '6', '7'];
const slotName = (id) => (QUICK_SLOTS.includes(id) ? 'Quick save' : 'Slot ' + id);
const newestFirst = (used) => QUICK_SLOTS.filter((id) => used[id]).sort((a, b) => used[b].time - used[a].time);

let undoState = null;     // Where the game was before the last load
let slotRender = 0;
let lastSave = Promise.resolve();

async function saveState(slot) {
  if (!gba) return;
  if (holds.has('crash')) { showToast('The game has crashed, so it was not saved', 'error'); return; }
  try {
    // The snapshot is taken right here, the game can go on while it is being written
    const state = gba.freeze();
    const info = { rom: romId, slot: slot, time: Date.now(), thumb: $('gba-canvas').toDataURL('image/jpeg', 0.8) };
    // One after the other, so that two quick saves in a row don't pick the same place
    await (lastSave = lastSave.catch(() => {}).then(async () => {
      if (slot === 'quick') {
        const used = await SaveStates.list(info.rom);
        info.slot = QUICK_SLOTS.find((id) => !used[id]) || newestFirst(used).pop();
      }
      await SaveStates.save(info, state);
    }));
    showToast(slot === 'quick' ? 'Quick saved' : 'Saved to ' + slotName(slot), 'success');
    // Ask the browser not to clear our storage when the device runs low on space
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  } catch (e) {
    console.error('[PokePlay] Save state failed:', e);
    showToast(e && e.name === 'QuotaExceededError' ? 'Not saved: device storage is full' : 'Could not save the game', 'error');
  }
  renderSaveSlots();
}

/** Copies a quick save to the first empty slot, where it stays. */
async function keepState(quickSlot) {
  const rom = romId;
  try {
    const used = await SaveStates.list(rom);
    const slot = SLOTS.find((id) => !used[id]);
    if (!slot) {
      showToast('All 7 slots are in use. Delete one first.', 'info');
      return;
    }
    await SaveStates.save({ ...used[quickSlot], slot: slot }, await SaveStates.load(rom, quickSlot));
    showToast('Kept in ' + slotName(slot), 'success');
  } catch (e) {
    console.error('[PokePlay] Keep failed:', e);
    showToast(e && e.name === 'QuotaExceededError' ? 'Not kept: device storage is full' : 'Could not keep that save', 'error');
  }
  renderSaveSlots();
}

// Slot keys are easy to hit by accident, so replacing a save takes two presses
let replaceArmed = { slot: null, time: 0 };

async function saveToSlotByKey(slot) {
  const armed = replaceArmed.slot === slot && Date.now() - replaceArmed.time < 3000;
  replaceArmed = { slot: null, time: 0 };
  if (!armed) {
    const used = await SaveStates.list(romId).catch(() => ({}));
    if (used[slot]) {
      replaceArmed = { slot: slot, time: Date.now() };
      showToast(slotName(slot) + ' is in use. Press again to replace it.', 'info', { duration: 3000 });
      return;
    }
  }
  saveState(slot);
}

/** 'quick' loads the latest quick save. */
async function loadState(slot, quickSlot) {
  const machine = gba;
  if (!machine) return;
  try {
    if (slot === 'quick') {
      await lastSave.catch(() => {});
      quickSlot = quickSlot || newestFirst(await SaveStates.list(romId))[0];
    }
    const state = await SaveStates.load(romId, quickSlot || slot);
    if (machine !== gba) return;   // Another game was started in the meantime
    if (!state) {
      showToast(slot === 'quick' ? 'No quick save yet' : slotName(slot) + ' is empty', 'info');
      return;
    }
    const before = holds.has('crash') ? null : gba.freeze();
    applyState(state);
    undoState = before;
    showToast(slot === 'quick' ? 'Quick loaded' : 'Loaded ' + slotName(slot), 'success',
      before ? { action: 'Undo', onAction: undoLoad, duration: 6000 } : {});
  } catch (e) {
    console.error('[PokePlay] Load state failed:', e);
    showToast('Could not load that save state', 'error');
  }
}

function applyState(state) {
  gba.defrost(state);
  hold('crash', false);
  hold('user', false);
  toggleDrawer(false);
}

function undoLoad() {
  if (!gba || !undoState) return;
  applyState(undoState);
  undoState = null;
  showToast('Back to where you were', 'success');
}

async function deleteState(slot) {
  try {
    await SaveStates.remove(romId, slot);
  } catch (e) {
    console.error('[PokePlay] Delete failed:', e);
    showToast('Could not delete that save state', 'error');
  }
  renderSaveSlots();
}

async function renderSaveSlots() {
  const render = ++slotRender;
  let used = {};
  try {
    if (gba) used = await SaveStates.list(romId);
  } catch (e) {
    console.error('[PokePlay] Save states unavailable:', e);
  }
  if (render !== slotRender) return;   // A newer call is already on its way

  const row = (id, name, buttons) => {
    const info = used[id];
    const time = info && new Date(info.time).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
    return `
      <div class="slot" data-slot="${id}">
        ${info ? `<img class="slot-thumb" src="${info.thumb}" alt="">` : '<span class="slot-thumb"></span>'}
        <div>
          <div class="slot-name">${name}</div>
          <div class="slot-time">${time || 'Empty'}</div>
        </div>
        <div class="slot-actions">
          ${buttons}
          <button class="btn" aria-label="Delete ${name}" onclick="confirmTap(this, '?', () => deleteState('${id}'))" ${info ? '' : 'disabled'}>✕</button>
        </div>
      </div>`;
  };

  // Latest first, then the ones that are still empty
  const quick = newestFirst(used);
  quick.push(...QUICK_SLOTS.filter((id) => !used[id]));
  $('quick-slots').innerHTML = quick.map((id, i) => row(id, ['Latest quick save', '2nd latest', '3rd latest'][i], `
    <button class="btn" onclick="loadState('quick', '${id}')" ${used[id] ? '' : 'disabled'}>Load</button>
    <button class="btn" onclick="keepState('${id}')" ${used[id] ? '' : 'disabled'}>Keep</button>`)).join('');

  $('save-slots').innerHTML = SLOTS.map((id) => {
    const save = used[id] ? `confirmTap(this, 'Replace?', () => saveState('${id}'))` : `saveState('${id}')`;
    return row(id, slotName(id), `
      <button class="btn" onclick="${save}" ${gba ? '' : 'disabled'}>Save</button>
      <button class="btn" onclick="loadState('${id}')" ${used[id] ? '' : 'disabled'}>Load</button>`);
  }).join('');
}

// For actions that throw something away: the first tap asks, the second one does it
function confirmTap(btn, question, action) {
  const label = btn.dataset.label;
  const disarm = () => {
    clearTimeout(btn.disarmTimer);
    btn.textContent = btn.dataset.label;
    btn.classList.remove('armed');
    delete btn.dataset.label;
  };
  if (label) { disarm(); action(); return; }
  btn.dataset.label = btn.textContent;
  btn.textContent = question;
  btn.classList.add('armed');
  btn.disarmTimer = setTimeout(disarm, 3000);
}

// ─── Keyboard ──────────────────────────────────────────────────────

// Bits in the GBA's KEYINPUT register
const BUTTONS = { 6: 'Up', 7: 'Down', 5: 'Left', 4: 'Right', 0: 'A', 1: 'B', 9: 'L', 8: 'R', 3: 'Start', 2: 'Select' };
const ACTIONS = { quicksave: 'Quick save', quickload: 'Quick load', fullscreen: 'Fullscreen', playpause: 'Pause', reset: 'Restart' };

let keyMap = {
  arrowup: 6, arrowdown: 7, arrowleft: 5, arrowright: 4,
  z: 0, x: 1, a: 9, s: 8, enter: 3, backspace: 2
};
let actionKeys = { f5: 'quicksave', f8: 'quickload', f: 'fullscreen', p: 'playpause', r: 'reset' };
let rebinding = null;     // {type: 'button' | 'action', target} while waiting for a key
let resetArmed = 0;

function loadKeybinds() {
  const lower = (map) => Object.fromEntries(Object.entries(map).map(([key, value]) => [key.toLowerCase(), value]));
  const saved = readJson('pokeplay_keymap_v2', null);
  const old = readJson('pokeplay_keymap', null);
  if (saved) {
    keyMap = saved;
  } else if (old) {
    keyMap = lower(old);
    // The old defaults had L and R the wrong way round
    if (keyMap.a === 8 && keyMap.s === 9) { keyMap.a = 9; keyMap.s = 8; }
  }
  const savedActions = lower(readJson('pokeplay_global_keys', {}));
  // Add the default key of any action the saved bindings don't know about yet
  for (const [key, action] of Object.entries(actionKeys)) {
    if (!Object.values(savedActions).includes(action) && !(key in savedActions)) savedActions[key] = action;
  }
  actionKeys = savedActions;
  renderKeybinds();
}

const keyName = (key) => (!key ? '—' : key === ' ' ? 'Space' : key.replace('arrow', '').replace(/^./, (c) => c.toUpperCase()));

function renderKeybinds() {
  const keyFor = (map, target) => Object.keys(map).find((key) => String(map[key]) === String(target));
  const grid = $('key-grid');
  grid.textContent = '';
  const add = (type, map, target, name) => {
    const listening = rebinding && rebinding.type === type && rebinding.target === target;
    const row = document.createElement('div');
    row.className = 'key-row';
    row.append(name);
    const chip = document.createElement('button');
    chip.className = 'key-chip' + (listening ? ' listening' : '');
    chip.textContent = listening ? 'Press…' : keyName(keyFor(map, target));
    chip.setAttribute('aria-label', 'Change key for ' + name);
    chip.onclick = () => { rebinding = { type, target }; renderKeybinds(); };
    row.append(chip);
    grid.append(row);
  };
  for (const id of [6, 7, 5, 4, 0, 1, 9, 8, 3, 2]) add('button', keyMap, id, BUTTONS[id]);
  for (const id of Object.keys(ACTIONS)) add('action', actionKeys, id, ACTIONS[id]);
  renderKeyHints();
  all('[data-key-for]').forEach((el) => { el.textContent = keyName(keyFor(actionKeys, el.dataset.keyFor)); });
}

function finishRebinding(key) {
  const { type, target } = rebinding;
  rebinding = null;
  if (key !== 'escape') {
    const map = type === 'button' ? keyMap : actionKeys;
    Object.keys(map).forEach((k) => { if (map[k] === target) delete map[k]; });
    // A key does one thing only
    delete keyMap[key];
    delete actionKeys[key];
    map[key] = target;
    writeSetting('pokeplay_keymap_v2', JSON.stringify(keyMap));
    writeSetting('pokeplay_global_keys', JSON.stringify(actionKeys));
  }
  renderKeybinds();
}

// ─── How to play ───────────────────────────────────────────────────

const TIPS = {
  phone: 'Turn your phone sideways for a bigger screen.',
  tablet: 'Hold it by the sides. Buttons out of reach? Move them with Menu → Edit layout.'
};

const KEYBOARD = [
  ['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8', 'f9', 'f10', 'f11', 'f12'],
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', 'backspace'],
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p', '[', ']'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', ';', 'enter'],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm', ',', '.', '/', 'arrowup', ' '],
  ['arrowleft', 'arrowdown', 'arrowright']
];
const ARROWS = { arrowup: '↑', arrowdown: '↓', arrowleft: '←', arrowright: '→' };
const SHORT_ACTIONS = { quicksave: 'Save', quickload: 'Load', fullscreen: 'Full', playpause: 'Pause', reset: 'Restart' };

function renderKeyHints() {
  const keyFor = (target) => Object.keys(keyMap).find((key) => keyMap[key] === target);
  const label = (key) => ARROWS[key] || keyName(key);

  // The drawing of a keyboard, with only the keys that do something lit up
  $('keyboard').innerHTML = KEYBOARD.map((row) => '<div>' + row.map((key) => {
    const button = key in keyMap && BUTTONS[keyMap[key]];
    const action = key in actionKeys && SHORT_ACTIONS[actionKeys[key]];
    const slot = !button && !action && SLOTS.includes(key) && 'Slot ' + key;
    const does = button || action || slot;
    const wide = ['backspace', 'enter'].includes(key) ? ' wide' : '';
    return `<span class="${button ? 'button' : does ? 'action' : ''}${wide}">${label(key)}${does ? `<b>${does}</b>` : ''}</span>`;
  }).join('') + '</div>').join('');

  // The reminder below the screen
  const hints = [[[6, 7, 5, 4], 'Move'], ...[0, 1, 9, 8, 3, 2].map((id) => [[id], BUTTONS[id]])];
  $('key-strip').innerHTML = hints.map(([ids, name]) =>
    `<span>${ids.map((id) => `<kbd>${label(keyFor(id))}</kbd>`).join('')} ${name}</span>`).join('');
}

function showGuide(device) {
  all('.tabs [data-device]').forEach((tab) => tab.setAttribute('aria-selected', tab.dataset.device === device));
  $('guide-touch').classList.toggle('hidden', device === 'computer');
  $('guide-computer').classList.toggle('hidden', device !== 'computer');
  $('guide-tip').textContent = TIPS[device] || '';
}

function toggleGuide(open) {
  rebinding = null;
  renderKeybinds();
  if (open) {
    showGuide(deviceType());
    toggleDrawer(false);
    $('guide-done').textContent = gba ? 'Start playing' : 'Got it';
  } else {
    writeSetting('pokeplay_guide_' + deviceType(), 'seen');
  }
  $('guide').classList.toggle('active', open);
  hold('guide', open);
  if (open) $('guide-done').focus({ preventScroll: true });
}

function runAction(action) {
  switch (action) {
  case 'quicksave': saveState('quick'); break;
  case 'quickload': loadState('quick'); break;
  case 'fullscreen': toggleFullscreen(); break;
  case 'playpause': togglePause(); break;
  case 'reset':
    // Easy to hit by accident, so it takes two presses
    if (Date.now() - resetArmed < 3000) { resetArmed = 0; resetGame(); return; }
    resetArmed = Date.now();
    showToast('Press ' + keyName(Object.keys(actionKeys).find((k) => actionKeys[k] === 'reset')) + ' again to restart the game', 'info', { duration: 3000 });
  }
}

function initKeyboard() {
  document.addEventListener('keydown', (e) => {
    const key = e.key.toLowerCase();
    if (rebinding) {
      if (['shift', 'control', 'alt', 'meta'].includes(key)) return;
      e.preventDefault();
      finishRebinding(key);
      return;
    }
    if (key === 'escape') {
      if (holds.has('guide')) toggleGuide(false);
      else toggleDrawer(false);
      return;
    }
    // Leave browser shortcuts such as Ctrl+R alone, and all keys on other pages
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (!gba || holds.has('away') || holds.has('guide') || editing) return;

    // By position, because Shift turns the number into another character
    const slot = (/^Digit([1-7])$/.exec(e.code) || [])[1];
    if (slot && !(key in actionKeys) && !(slot in actionKeys) && !(key in keyMap) && !(slot in keyMap)) {
      e.preventDefault();
      if (!e.repeat) (e.shiftKey ? saveToSlotByKey : loadState)(slot);
    } else if (key in actionKeys) {
      e.preventDefault();
      if (!e.repeat) runAction(actionKeys[key]);
    } else if (key in keyMap && !holds.size) {
      e.preventDefault();
      gba.keyDown(keyMap[key]);
    }
  });

  document.addEventListener('keyup', (e) => {
    const key = e.key.toLowerCase();
    if (gba && key in keyMap) gba.keyUp(keyMap[key]);
  });

  // Otherwise a key that is released in another window stays pressed
  window.addEventListener('blur', releaseAllButtons);
}

// ─── Touch controls ────────────────────────────────────────────────

let directions = [];      // Directions currently held on the D-pad or stick

function releaseAllButtons() {
  if (gba) Object.keys(BUTTONS).forEach((id) => gba.keyUp(Number(id)));
  all('.ctrl.pressed, .dpad .pressed').forEach((el) => el.classList.remove('pressed'));
  $('stick-knob').style.transform = '';
  directions = [];
}

function setDirections(next) {
  if (gba) {
    directions.filter((d) => !next.includes(d)).forEach((d) => gba.keyUp(d));
    next.filter((d) => !directions.includes(d)).forEach((d) => gba.keyDown(d));
  }
  if (next.length && String(next) !== String(directions)) buzz();
  directions = next;
  all('.dpad [data-dir]').forEach((el) => el.classList.toggle('pressed', next.includes(Number(el.dataset.dir))));
}

function buzz() {
  if (navigator.vibrate) navigator.vibrate(10);
}

function initTouchControls() {
  all('.ctrl[data-btn]').forEach((el) => {
    const id = Number(el.dataset.btn);
    el.addEventListener('pointerdown', (e) => {
      if (editing || !gba || holds.size) return;
      e.preventDefault();
      el.setPointerCapture(e.pointerId);   // Still held if the thumb slides off
      el.classList.add('pressed');
      gba.keyDown(id);
      buzz();
    });
    const release = () => {
      el.classList.remove('pressed');
      if (gba) gba.keyUp(id);
    };
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
  });

  // One handler for the whole D-pad, so a thumb can roll from one direction to the next
  const pad = $('ctrl-dpad');
  const knob = $('stick-knob');
  const [RIGHT, LEFT, UP, DOWN] = [4, 5, 6, 7];
  const steer = (e) => {
    const box = pad.getBoundingClientRect();
    const dx = e.clientX - (box.left + box.width / 2);
    const dy = e.clientY - (box.top + box.height / 2);
    const distance = Math.hypot(dx, dy);
    const stick = document.body.classList.contains('joystick');
    if (stick) {
      const reach = Math.min(1, (box.width * 0.3) / (distance || 1));
      knob.style.transform = `translate(${dx * reach}px, ${dy * reach}px)`;
    }
    if (distance < box.width * 0.12) { setDirections([]); return; }
    // sin and cos of the edge between straight and diagonal. Diagonals are narrower
    // on the D-pad, where most games want you to walk in a straight line.
    const edge = Math.sin((stick ? 22.5 : 30) * Math.PI / 180);
    const next = [];
    if (dx > distance * edge) next.push(RIGHT);
    if (dx < -distance * edge) next.push(LEFT);
    if (dy < -distance * edge) next.push(UP);
    if (dy > distance * edge) next.push(DOWN);
    setDirections(next);
  };
  pad.addEventListener('pointerdown', (e) => {
    if (editing || !gba || holds.size) return;
    e.preventDefault();
    pad.setPointerCapture(e.pointerId);
    steer(e);
  });
  pad.addEventListener('pointermove', (e) => {
    if (!editing && !holds.size && pad.hasPointerCapture(e.pointerId)) steer(e);
  });
  const stop = () => { setDirections([]); knob.style.transform = ''; };
  pad.addEventListener('pointerup', stop);
  pad.addEventListener('pointercancel', stop);

  // Without this the browser sees a swipe in every quick movement on the controls, and
  // swallows the next tap, on Save for example, to stop the scrolling it expects
  $('gba-shell').addEventListener('touchstart', (e) => {
    const onControl = e.target.closest('[data-btn], #ctrl-dpad');
    if (onControl || (editing && !e.target.closest('#edit-hud'))) e.preventDefault();
  }, { passive: false });

  $('gba-shell').addEventListener('contextmenu', (e) => { if (isHandheld()) e.preventDefault(); });
}

function setStick(on) {
  document.body.classList.toggle('joystick', on);
  $('btn-stick').textContent = on ? 'Use D-pad' : 'Use joystick';
}

function toggleStick() {
  const on = !document.body.classList.contains('joystick');
  setStick(on);
  writeSetting('pokeplay_control_mode', on ? 'mode-joystick' : 'mode-dpad');
}

// ─── Layout editor ─────────────────────────────────────────────────
// Stores how far each part was moved from its normal place, as a fraction of the
// window, and how much it was resized. Portrait and landscape are kept apart.

let layout = {};
let layoutKey = '';
let selected = null;
const parts = () => all('[data-move]');

function applyLayout() {
  const shell = $('gba-shell');
  const { clientWidth: w, clientHeight: h } = shell;
  const key = 'pokeplay_layout_v2_' + (window.innerWidth > window.innerHeight ? 'landscape' : 'portrait');
  if (key !== layoutKey) {
    layoutKey = key;
    layout = readJson(key, {});
  }
  parts().forEach((el) => {
    const p = isHandheld() && layout[el.id];
    const set = (name, value) => (p ? el.style.setProperty(name, value) : el.style.removeProperty(name));
    set('--dx', p && p.x * w + 'px');
    set('--dy', p && p.y * h + 'px');
    set('--sx', p && p.sx);
    set('--sy', p && p.sy);
  });
}

function setEditing(on) {
  if (on === editing) return;
  editing = on;
  document.body.classList.toggle('editing', on);
  $('edit-hud').classList.toggle('hidden', !on);
  selectPart(null);
  if (on) { toggleDrawer(false); $('toast').className = ''; }   // The toast would cover the editor
  else writeSetting(layoutKey, JSON.stringify(layout));
  hold('edit', on);
}

function resetLayout() {
  layout = {};
  selectPart(null);
  applyLayout();
}

function partLayout(el) {
  return layout[el.id] || (layout[el.id] = { x: 0, y: 0, sx: 1, sy: 1 });
}

function selectPart(el) {
  if (selected) selected.classList.remove('selected');
  selected = el;
  const isScreen = !!el && el.id === 'game-display';
  $('edit-label').textContent = el ? el.dataset.move : 'Drag anything to move it. Tap it to change its size.';
  $('edit-row-x').classList.toggle('hidden', !el);
  $('edit-row-y').classList.toggle('hidden', !isScreen);
  $('edit-name-x').textContent = isScreen ? 'Width' : 'Size';
  if (!el) return;
  el.classList.add('selected');
  const p = layout[el.id] || { sx: 1, sy: 1 };
  $('edit-x').value = p.sx;
  $('edit-y').value = p.sy;
}

function initLayoutEditor() {
  const shell = $('gba-shell');
  let drag = null;

  // Capturing, so the buttons themselves don't react while they are being moved
  shell.addEventListener('pointerdown', (e) => {
    if (!editing || drag || e.target.closest('#edit-hud')) return;
    const el = e.target.closest('[data-move]');
    selectPart(el);
    if (!el) return;
    e.preventDefault();
    const p = partLayout(el);
    drag = { el, id: e.pointerId, startX: e.clientX, startY: e.clientY, x: p.x, y: p.y, box: el.getBoundingClientRect() };
    shell.setPointerCapture(e.pointerId);
  }, true);

  shell.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    // Keep the middle of the part inside the window, so it can always be picked up again
    const { box } = drag;
    const midX = box.left + box.width / 2;
    const midY = box.top + box.height / 2;
    const dx = Math.min(Math.max(e.clientX - drag.startX, -midX), shell.clientWidth - midX);
    const dy = Math.min(Math.max(e.clientY - drag.startY, -midY), shell.clientHeight - midY);
    const p = partLayout(drag.el);
    p.x = drag.x + dx / shell.clientWidth;
    p.y = drag.y + dy / shell.clientHeight;
    applyLayout();
  });
  const drop = (e) => { if (drag && e.pointerId === drag.id) drag = null; };
  shell.addEventListener('pointerup', drop);
  shell.addEventListener('pointercancel', drop);
  shell.addEventListener('click', (e) => {
    if (editing && !e.target.closest('#edit-hud')) { e.preventDefault(); e.stopPropagation(); }
  }, true);

  $('edit-x').addEventListener('input', () => {
    if (!selected) return;
    const p = partLayout(selected);
    p.sx = Number($('edit-x').value);
    if (selected.id !== 'game-display') p.sy = p.sx;   // Buttons keep their shape
    applyLayout();
  });
  $('edit-y').addEventListener('input', () => {
    if (!selected) return;
    partLayout(selected).sy = Number($('edit-y').value);
    applyLayout();
  });

  const onResize = () => {
    // Turning the device while editing: save this layout and carry on with the other one
    if (editing) writeSetting(layoutKey, JSON.stringify(layout));
    applyLayout();
    if (editing) selectPart(null);
  };
  window.addEventListener('resize', onResize);
}

// ─── Toast ─────────────────────────────────────────────────────────

let toastTimer;

/** @param type 'success', 'error' or 'info' */
function showToast(message, type, { duration = 2500, action, onAction } = {}) {
  const el = $('toast');
  el.textContent = message;
  if (action) {
    const btn = document.createElement('button');
    btn.textContent = action;
    btn.onclick = () => { el.className = ''; onAction(); };
    el.append(btn);
  }
  el.className = 'show ' + type;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = ''; }, duration);
}

// ─── Start ─────────────────────────────────────────────────────────

all('.needs-game').forEach((btn) => { btn.disabled = true; });
if (!document.documentElement.requestFullscreen) {
  all('.fullscreen-btn').forEach((btn) => btn.classList.add('hidden'));   // iPhones
}
renderLibrary();
loadKeybinds();
initKeyboard();
initTouchControls();
initLayoutEditor();
setStick(localStorage.getItem('pokeplay_control_mode') === 'mode-joystick');
setSpeed(1);
renderSaveSlots();
applyDeviceLayout();
history.replaceState({ view: 'view-home' }, '');
showView('view-home');
applyLayout();

handheldQuery.addEventListener('change', () => { applyDeviceLayout(); applyLayout(); });
$('rom-input').addEventListener('change', (e) => {
  openRomFile(e.target.files[0]);
  e.target.value = '';   // So that choosing the same file again works
});
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => { e.preventDefault(); openRomFile(e.dataTransfer.files[0]); });
document.addEventListener('visibilitychange', () => hold('hidden', document.hidden));

// A focused button would otherwise be pressed again by Enter, which is Start in games
document.addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (btn && e.detail > 0) btn.blur();
});
// Browsers only allow sound after the player has touched the page
['pointerdown', 'click', 'keydown'].forEach((type) => document.addEventListener(type, () => {
  const context = gba && gba.audio.context;
  if (context && context.state !== 'running' && context.state !== 'closed') context.resume();
}));
