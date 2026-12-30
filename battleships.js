(function () {
  'use strict';

  var SIZE = 10;
  var LETTERS = 'ABCDEFGHIJ';
  var SHIPS = [
    { id: 'carrier', name: 'Carrier', len: 5 },
    { id: 'battleship', name: 'Battleship', len: 4 },
    { id: 'cruiser', name: 'Cruiser', len: 3 },
    { id: 'submarine', name: 'Submarine', len: 3 },
    { id: 'destroyer', name: 'Destroyer', len: 2 }
  ];

  var root = document.getElementById('game');
  if (!root) return;

  var els = {
    status: document.getElementById('status'),
    statusText: document.getElementById('status-text'),
    playerGrid: document.getElementById('player-grid'),
    enemyGrid: document.getElementById('enemy-grid'),
    enemyBoard: document.getElementById('enemy-board'),
    enemyHint: document.getElementById('enemy-hint'),
    playerHint: document.getElementById('player-hint'),
    statShots: document.getElementById('stat-shots'),
    statHits: document.getElementById('stat-hits'),
    statFleet: document.getElementById('stat-fleet'),
    shipList: document.getElementById('ship-list'),
    shipLabel: document.getElementById('ship-label'),
    btnRotate: document.getElementById('btn-rotate'),
    btnRandom: document.getElementById('btn-random'),
    btnNew: document.getElementById('btn-new'),
    result: document.getElementById('result'),
    resultTitle: document.getElementById('result-title'),
    resultText: document.getElementById('result-text'),
    btnAgain: document.getElementById('btn-again'),
    btnView: document.getElementById('btn-view')
  };

  var playerGrid, enemyGrid;
  var phase = 'placing';   // placing | playing | over
  var turn = 'player';     // player | enemy
  var selected = SHIPS[0].id;
  var horizontal = true;
  var shots = 0, hits = 0;
  var aiQueue = [];
  var ghost = [];
  var playerCells = [], enemyCells = [], chipEls = [];
  var timer = null;
  // difficulty: how often the computer chases a hit, and whether it hunts on a checkerboard
  var LEVELS = {
    easy: { follow: 0, parity: false },
    normal: { follow: 0.65, parity: false },
    hard: { follow: 1, parity: true }
  };
  var level = 'normal';

  function idx(r, c) { return r * SIZE + c; }
  function rowOf(i) { return Math.floor(i / SIZE); }
  function colOf(i) { return i % SIZE; }
  function nameOf(i) { return LETTERS[colOf(i)] + (rowOf(i) + 1); }
  function shipById(id) {
    for (var s = 0; s < SHIPS.length; s++) if (SHIPS[s].id === id) return SHIPS[s];
    return null;
  }

  function emptyGrid() {
    var g = new Array(SIZE * SIZE);
    for (var i = 0; i < g.length; i++) g[i] = { ship: null, hit: false };
    return g;
  }

  function fits(grid, start, len, horiz) {
    var r = rowOf(start), c = colOf(start);
    for (var k = 0; k < len; k++) {
      var rr = r + (horiz ? 0 : k);
      var cc = c + (horiz ? k : 0);
      if (rr >= SIZE || cc >= SIZE) return false;
      if (grid[idx(rr, cc)].ship) return false;
    }
    return true;
  }

  function put(grid, id, start, len, horiz) {
    var r = rowOf(start), c = colOf(start);
    for (var k = 0; k < len; k++) {
      var rr = r + (horiz ? 0 : k);
      var cc = c + (horiz ? k : 0);
      grid[idx(rr, cc)].ship = id;
    }
  }

  function removeShip(grid, id) {
    for (var i = 0; i < grid.length; i++) if (grid[i].ship === id) grid[i].ship = null;
  }

  function shipCells(grid, id) {
    var out = [];
    for (var i = 0; i < grid.length; i++) if (grid[i].ship === id) out.push(i);
    return out;
  }

  function isSunk(grid, id) {
    var cells = shipCells(grid, id);
    if (!cells.length) return false;
    for (var k = 0; k < cells.length; k++) if (!grid[cells[k]].hit) return false;
    return true;
  }

  function fleetSunk(grid) {
    for (var s = 0; s < SHIPS.length; s++) if (!isSunk(grid, SHIPS[s].id)) return false;
    return true;
  }

  function shipsAfloat(grid) {
    var n = 0;
    for (var s = 0; s < SHIPS.length; s++) if (!isSunk(grid, SHIPS[s].id)) n++;
    return n;
  }

  function randomFleet() {
    var g = emptyGrid();
    for (var s = 0; s < SHIPS.length; s++) {
      var ship = SHIPS[s], placed = false, guard = 0;
      while (!placed && guard < 4000) {
        guard++;
        var horiz = Math.random() < 0.5;
        var start = Math.floor(Math.random() * SIZE * SIZE);
        if (fits(g, start, ship.len, horiz)) { put(g, ship.id, start, ship.len, horiz); placed = true; }
      }
    }
    return g;
  }

  /* ---------- board construction ---------- */

  function buildGrid(container, side) {
    container.textContent = '';
    var frag = document.createDocumentFragment();
    var corner = document.createElement('span');
    corner.className = 'glabel corner';
    corner.setAttribute('aria-hidden', 'true');
    frag.appendChild(corner);

    for (var c = 0; c < SIZE; c++) {
      var top = document.createElement('span');
      top.className = 'glabel';
      top.textContent = LETTERS[c];
      top.setAttribute('aria-hidden', 'true');
      frag.appendChild(top);
    }

    var cells = [];
    for (var r = 0; r < SIZE; r++) {
      var sideLabel = document.createElement('span');
      sideLabel.className = 'glabel';
      sideLabel.textContent = String(r + 1);
      sideLabel.setAttribute('aria-hidden', 'true');
      frag.appendChild(sideLabel);

      for (var cc = 0; cc < SIZE; cc++) {
        var i = idx(r, cc);
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'cell';
        b.dataset.index = String(i);
        if (side === 'enemy') {
          b.addEventListener('click', onEnemyClick);
        } else {
          b.addEventListener('click', onPlayerClick);
          b.addEventListener('pointerenter', onPlayerHover);
          b.addEventListener('pointerleave', clearGhost);
          b.addEventListener('focus', onPlayerHover);
          b.addEventListener('blur', clearGhost);
        }
        cells.push(b);
        frag.appendChild(b);
      }
    }
    container.appendChild(frag);
    return cells;
  }

  /* ---------- rendering ---------- */

  function playerLabel(i) {
    var cell = playerGrid[i];
    if (cell.hit && cell.ship) return nameOf(i) + ': your ship, hit';
    if (cell.hit) return nameOf(i) + ': miss';
    if (cell.ship) return nameOf(i) + ': your ' + shipById(cell.ship).name;
    return nameOf(i) + ': empty water';
  }

  function enemyLabel(i) {
    var cell = enemyGrid[i];
    if (cell.hit && cell.ship) return nameOf(i) + ': hit, enemy ship sunk';
    if (cell.hit) return nameOf(i) + ': miss';
    if (cell.ship && phase === 'over') return nameOf(i) + ': enemy ' + shipById(cell.ship).name;
    return 'Fire at ' + nameOf(i);
  }

  function renderPlayer() {
    for (var i = 0; i < playerCells.length; i++) {
      var cell = playerGrid[i], b = playerCells[i];
      var cls = 'cell';
      if (cell.ship) cls += ' ship';
      if (cell.hit) cls += cell.ship ? ' hit' : ' miss';
      if (cell.ship && cell.hit && isSunk(playerGrid, cell.ship)) cls += ' sunk';
      b.className = cls;
      b.disabled = phase !== 'placing';
      b.setAttribute('aria-label', playerLabel(i));
    }
    els.playerHint.textContent = phase === 'placing' ? 'Tap to place' : 'Your waters';
  }

  function renderEnemy() {
    for (var i = 0; i < enemyCells.length; i++) {
      var cell = enemyGrid[i], b = enemyCells[i];
      var cls = 'cell';
      if (cell.hit) {
        if (cell.ship) {
          cls += ' hit';
          if (isSunk(enemyGrid, cell.ship)) cls += ' sunk';
        } else {
          cls += ' miss';
        }
      }
      if (phase === 'over' && cell.ship) cls += ' ship';
      b.className = cls;
      b.disabled = phase !== 'playing' || turn !== 'player' || cell.hit;
      b.setAttribute('aria-label', enemyLabel(i));
    }
    els.enemyBoard.classList.toggle('is-locked', phase === 'placing');
    els.enemyHint.textContent = phase === 'placing' ? 'Locked until your fleet is ready' : 'Tap to fire';
  }

  function renderStats() {
    els.statShots.textContent = String(shots);
    els.statHits.textContent = String(hits);
    els.statFleet.textContent = shipsAfloat(enemyGrid) + '/' + SHIPS.length;
  }

  function renderShips() {
    for (var s = 0; s < SHIPS.length; s++) {
      var ship = SHIPS[s], chip = chipEls[s];
      var placed = shipCells(playerGrid, ship.id).length > 0;
      var sunk = isSunk(playerGrid, ship.id);
      var cls = 'ship-chip';
      if (phase === 'placing' && selected === ship.id) cls += ' is-selected';
      if (phase === 'placing' && placed) cls += ' is-placed';
      if (sunk) cls += ' is-sunk';
      chip.className = cls;
      chip.disabled = phase !== 'placing';
      chip.setAttribute('aria-pressed', phase === 'placing' && selected === ship.id ? 'true' : 'false');
    }
    els.shipLabel.textContent = phase === 'placing' ? 'Your ships' : 'Your fleet';
  }

  function setStatus(text, state) {
    els.statusText.textContent = text;
    els.status.dataset.state = state || 'you';
  }

  /* ---------- placement ---------- */

  function nextUnplaced() {
    for (var s = 0; s < SHIPS.length; s++) {
      if (shipCells(playerGrid, SHIPS[s].id).length === 0) return SHIPS[s].id;
    }
    return null;
  }

  function clearGhost() {
    for (var g = 0; g < ghost.length; g++) {
      ghost[g].classList.remove('ghost', 'ghost-bad');
    }
    ghost = [];
  }

  function onPlayerHover(e) {
    if (phase !== 'placing' || !selected) return;
    var start = Number(e.currentTarget.dataset.index);
    var ship = shipById(selected);
    clearGhost();
    var ok = fits(playerGrid, start, ship.len, horizontal);
    var r = rowOf(start), c = colOf(start);
    for (var k = 0; k < ship.len; k++) {
      var rr = r + (horizontal ? 0 : k);
      var cc = c + (horizontal ? k : 0);
      if (rr >= SIZE || cc >= SIZE) continue;
      var b = playerCells[idx(rr, cc)];
      b.classList.add(ok ? 'ghost' : 'ghost-bad');
      ghost.push(b);
    }
  }

  function flashBad(start, ship) {
    var marked = [];
    var r = rowOf(start), c = colOf(start);
    for (var k = 0; k < ship.len; k++) {
      var rr = r + (horizontal ? 0 : k);
      var cc = c + (horizontal ? k : 0);
      if (rr >= SIZE || cc >= SIZE) continue;
      var b = playerCells[idx(rr, cc)];
      b.classList.add('bad');
      marked.push(b);
    }
    window.setTimeout(function () {
      for (var m = 0; m < marked.length; m++) marked[m].classList.remove('bad');
    }, 500);
    setStatus('That does not fit there. Try another square, or rotate.', 'you');
  }

  function onPlayerClick(e) {
    if (phase !== 'placing' || !selected) return;
    var start = Number(e.currentTarget.dataset.index);
    var ship = shipById(selected);
    if (!fits(playerGrid, start, ship.len, horizontal)) {
      flashBad(start, ship);
      return;
    }
    removeShip(playerGrid, selected);
    put(playerGrid, selected, start, ship.len, horizontal);
    clearGhost();
    selected = nextUnplaced();
    renderPlayer();
    renderShips();
    if (!selected) {
      startBattle();
    } else {
      var next = shipById(selected);
      setStatus('Now place your ' + next.name + ' (' + next.len + ' squares). Tap Rotate to turn it.', 'you');
    }
  }

  function selectShip(id) {
    if (phase !== 'placing') return;
    if (shipCells(playerGrid, id).length) removeShip(playerGrid, id);
    selected = id;
    clearGhost();
    renderPlayer();
    renderShips();
    var ship = shipById(id);
    setStatus('Placing the ' + ship.name + ' (' + ship.len + ' squares). Tap a square on your grid.', 'you');
  }

  /* ---------- battle ---------- */

  function startBattle() {
    phase = 'playing';
    turn = 'player';
    shots = 0;
    hits = 0;
    aiQueue = [];
    selected = null;
    clearGhost();
    root.classList.add('is-playing');
    root.classList.remove('is-placing');
    els.btnRotate.hidden = true;
    els.btnRandom.hidden = true;
    renderPlayer();
    renderEnemy();
    renderStats();
    renderShips();
    setStatus('Fleet ready. Your turn: tap a square in enemy waters.', 'you');
  }

  function onEnemyClick(e) {
    if (phase !== 'playing' || turn !== 'player') return;
    var i = Number(e.currentTarget.dataset.index);
    if (enemyGrid[i].hit) return;
    playerFire(i);
  }

  function playerFire(i) {
    var cell = enemyGrid[i];
    cell.hit = true;
    shots++;
    var msg;
    if (cell.ship) {
      hits++;
      msg = isSunk(enemyGrid, cell.ship)
        ? 'Hit. You sank the enemy ' + shipById(cell.ship).name + '.'
        : 'Hit.';
    } else {
      msg = 'Miss.';
    }
    renderEnemy();
    renderStats();
    renderShips();
    enemyCells[i].classList.add('pop');

    if (fleetSunk(enemyGrid)) { finish('win'); return; }

    turn = 'enemy';
    renderEnemy();
    setStatus(msg + ' The computer is taking aim…', 'them');
    window.clearTimeout(timer);
    timer = window.setTimeout(aiTurn, 620);
  }

  function neighbours(i) {
    var r = rowOf(i), c = colOf(i), out = [];
    if (r > 0) out.push(idx(r - 1, c));
    if (r < SIZE - 1) out.push(idx(r + 1, c));
    if (c > 0) out.push(idx(r, c - 1));
    if (c < SIZE - 1) out.push(idx(r, c + 1));
    return out;
  }

  function aiChoose() {
    var cfg = LEVELS[level];
    while (aiQueue.length) {
      if (Math.random() >= cfg.follow) break;
      var t = aiQueue.pop();
      if (!playerGrid[t].hit) return t;
    }
    var free = [];
    for (var i = 0; i < playerGrid.length; i++) if (!playerGrid[i].hit) free.push(i);
    if (cfg.parity) {
      var even = [];
      for (var e = 0; e < free.length; e++) if ((rowOf(free[e]) + colOf(free[e])) % 2 === 0) even.push(free[e]);
      if (even.length) free = even;
    }
    if (!free.length) return -1;
    return free[Math.floor(Math.random() * free.length)];
  }

  function aiTurn() {
    if (phase !== 'playing') return;
    var i = aiChoose();
    if (i < 0) return;
    var cell = playerGrid[i];
    cell.hit = true;
    var sunkId = cell.ship && isSunk(playerGrid, cell.ship) ? cell.ship : null;

    if (cell.ship && !sunkId) {
      var near = neighbours(i);
      for (var n = 0; n < near.length; n++) if (!playerGrid[near[n]].hit) aiQueue.push(near[n]);
    }
    if (sunkId) {
      aiQueue = aiQueue.filter(function (q) { return !playerGrid[q].hit; });
    }

    var msg;
    if (sunkId) {
      msg = 'The computer sank your ' + shipById(sunkId).name + '.';
    } else if (cell.ship) {
      msg = 'The computer hit your ' + shipById(cell.ship).name + ' at ' + nameOf(i) + '.';
    } else {
      msg = 'The computer missed at ' + nameOf(i) + '.';
    }

    renderPlayer();
    playerCells[i].classList.add('pop');

    if (fleetSunk(playerGrid)) { finish('lose'); return; }

    turn = 'player';
    renderEnemy();
    setStatus(msg + ' Your turn.', 'you');
  }

  function finish(outcome) {
    phase = 'over';
    turn = 'player';
    root.classList.remove('is-playing');
    renderPlayer();
    renderEnemy();
    renderShips();

    var accuracy = shots ? Math.round((hits / shots) * 100) : 0;

    if (outcome === 'win') {
      els.resultTitle.textContent = 'You win';
      els.resultText.textContent = 'All five enemy ships are on the seabed. ' + shots + ' shots, ' + accuracy + '% accuracy.';
      setStatus('You win. The enemy fleet is sunk.', 'over');
    } else {
      els.resultTitle.textContent = 'The computer wins';
      els.resultText.textContent = 'Your fleet is gone. You took down ' + (SHIPS.length - shipsAfloat(enemyGrid)) + ' of the enemy\'s 5 ships in ' + shots + ' shots.';
      setStatus('The computer sank your fleet. Hit Play again for a rematch.', 'over');
    }

    els.result.hidden = false;
    els.btnAgain.focus();
  }

  function newGame() {
    window.clearTimeout(timer);
    playerGrid = emptyGrid();
    enemyGrid = randomFleet();
    phase = 'placing';
    turn = 'player';
    shots = 0;
    hits = 0;
    aiQueue = [];
    selected = SHIPS[0].id;
    horizontal = true;
    clearGhost();
    root.classList.remove('is-playing');
    root.classList.add('is-placing');
    els.result.hidden = true;
    els.btnRotate.hidden = false;
    els.btnRandom.hidden = false;
    els.btnRotate.setAttribute('aria-pressed', 'false');
    renderPlayer();
    renderEnemy();
    renderStats();
    renderShips();
    renderLevels();
    setStatus('Place your Carrier (5 squares) on your grid, or hit Random fleet.', 'you');
  }

  /* ---------- controls ---------- */

  function buildChips() {
    els.shipList.textContent = '';
    chipEls = SHIPS.map(function (ship) {
      var chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'ship-chip';

      var name = document.createElement('span');
      name.className = 'ship-name';
      name.textContent = ship.name;

      var pips = document.createElement('span');
      pips.className = 'pips';
      pips.setAttribute('aria-hidden', 'true');
      for (var k = 0; k < ship.len; k++) pips.appendChild(document.createElement('i'));

      chip.appendChild(name);
      chip.appendChild(pips);
      chip.addEventListener('click', function () { selectShip(ship.id); });
      els.shipList.appendChild(chip);
      return chip;
    });
  }

  els.btnRotate.addEventListener('click', function () {
    horizontal = !horizontal;
    els.btnRotate.setAttribute('aria-pressed', horizontal ? 'false' : 'true');
    clearGhost();
    setStatus((horizontal ? 'Ships lie horizontally.' : 'Ships stand vertically.') + ' Tap a square on your grid.', 'you');
  });

  els.btnRandom.addEventListener('click', function () {
    playerGrid = randomFleet();
    clearGhost();
    renderPlayer();
    renderShips();
    startBattle();
  });

  function renderLevels() {
    for (var l = 0; l < levelButtons.length; l++) {
      var on = levelButtons[l].dataset.level === level;
      levelButtons[l].classList.toggle('is-active', on);
      levelButtons[l].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }

  els.btnNew.addEventListener('click', newGame);
  els.btnAgain.addEventListener('click', newGame);
  els.btnView.addEventListener('click', function () {
    els.result.hidden = true;
    setStatus('Game over. Hit New game for a rematch.', 'over');
  });

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'r' && e.key !== 'R') return;
    if (phase !== 'placing') return;
    var tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    horizontal = !horizontal;
    els.btnRotate.setAttribute('aria-pressed', horizontal ? 'false' : 'true');
    clearGhost();
  });

  /* ---------- boot ---------- */

  var levelButtons = document.querySelectorAll('.lvl');
  for (var lb = 0; lb < levelButtons.length; lb++) {
    levelButtons[lb].addEventListener('click', function () {
      var next = this.dataset.level;
      if (next === level) return;
      level = next;
      renderLevels();
      newGame();
      setStatus('Level: ' + this.textContent + '. Place your fleet, or hit Random fleet.', 'you');
    });
  }

  playerCells = buildGrid(els.playerGrid, 'player');
  enemyCells = buildGrid(els.enemyGrid, 'enemy');
  buildChips();
  newGame();
})();
