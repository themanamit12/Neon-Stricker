// Main Application Controller, Game Loop, Input Manager, PWA & UI Wiring

(function () {
  const canvas = document.getElementById('gameCanvas');
  const stageWrap = document.querySelector('.stage-wrap');
  const sim = new HockeySimulation();
  const renderer = new NeonRenderer(canvas);
  const audio = new NeonAudio();

  // DOM Elements
  const menuModal = document.getElementById('menuModal');
  const victoryModal = document.getElementById('victoryModal');
  const centerBanner = document.getElementById('centerBanner');
  const bannerSub = document.getElementById('bannerSub');
  const bannerMain = document.getElementById('bannerMain');

  const p1ScoreEl = document.getElementById('p1Score');
  const p2ScoreEl = document.getElementById('p2Score');
  const p1NameTag = document.getElementById('p1NameTag');
  const p2NameTag = document.getElementById('p2NameTag');
  const targetScoreLabel = document.getElementById('targetScoreLabel');

  const netBadge = document.getElementById('netBadge');
  const netPingText = document.getElementById('netPingText');
  const emoteBar = document.getElementById('emoteBar');
  const emoteToast = document.getElementById('emoteToast');

  const btnSound = document.getElementById('btnSound');
  const btnFullscreen = document.getElementById('btnFullscreen');
  const btnMenu = document.getElementById('btnMenu');
  const btnInstallApp = document.getElementById('btnInstallApp');
  const resumeRow = document.getElementById('resumeRow');
  const btnResumeGame = document.getElementById('btnResumeGame');
  const btnQuitMatch = document.getElementById('btnQuitMatch');

  const playerNameInput = document.getElementById('playerNameInput');

  // Online UI
  const btnCreateRoom = document.getElementById('btnCreateRoom');
  const hostRoomBox = document.getElementById('hostRoomBox');
  const hostRoomCode = document.getElementById('hostRoomCode');
  const hostStatus = document.getElementById('hostStatus');
  const btnCopyCode = document.getElementById('btnCopyCode');
  const btnCopyLink = document.getElementById('btnCopyLink');
  const btnCancelRoom = document.getElementById('btnCancelRoom');
  const joinRoomInput = document.getElementById('joinRoomInput');
  const btnJoinRoom = document.getElementById('btnJoinRoom');
  const joinStatus = document.getElementById('joinStatus');
  const joinStatusText = document.getElementById('joinStatusText');
  const btnRefreshRooms = document.getElementById('btnRefreshRooms');
  const roomListEl = document.getElementById('roomList');

  // Victory UI
  const victoryBadge = document.getElementById('victoryBadge');
  const victoryTitle = document.getElementById('victoryTitle');
  const victoryScore = document.getElementById('victoryScore');
  const victoryStats = document.getElementById('victoryStats');
  const btnRematch = document.getElementById('btnRematch');
  const btnBackToMenu = document.getElementById('btnBackToMenu');
  const rematchStatus = document.getElementById('rematchStatus');

  // App State
  let gameMode = 'none'; // 'none' | 'ai' | 'local' | 'online_host' | 'online_guest'
  let aiDifficulty = 'pro';
  let selectedTheme = 'cyber';
  let selectedScore = 7;
  let selectedRules = 'classic';
  let paused = false;
  let localName = 'STRIKER';
  let opponentName = 'CPU';
  let bannerTimer = 0;
  let emoteTimer = 0;
  let lastCountdownShown = -1;
  let deferredInstallPrompt = null;

  // Rematch flags for online mode
  let localRematchWanted = false;
  let remoteRematchWanted = false;

  // Guest network interpolation target
  const netTarget = {
    valid: false,
    px: ARENA.W / 2,
    py: ARENA.H / 2,
    pvx: 0,
    pvy: 0,
    p1x: ARENA.W / 2,
    p1y: ARENA.H - 145,
  };

  // Keyboard state
  const keys = new Set();

  // Active touch map: pointerId -> playerNum (1 or 2)
  const pointerOwners = new Map();

  // --- PWA Registration & Android Chrome Install Prompt ---
  if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    btnInstallApp.classList.remove('hidden');
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    btnInstallApp.classList.add('hidden');
  });

  btnInstallApp.addEventListener('click', async () => {
    audio.unlock();
    audio.playClick();
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    try {
      await deferredInstallPrompt.userChoice;
    } catch (_) {}
    deferredInstallPrompt = null;
    btnInstallApp.classList.add('hidden');
  });

  // --- Visual Settings Helpers ---
  function applyThemeSelection(key) {
    if (!THEMES[key]) return;
    selectedTheme = key;
    renderer.setTheme(key);
    document.querySelectorAll('#themeSwatches .swatch-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.theme === key);
    });
  }

  function applyScoreSelection(val) {
    selectedScore = parseInt(val, 10) || 7;
    document.querySelectorAll('#scoreGroup .seg-btn').forEach((b) => {
      b.classList.toggle('active', parseInt(b.dataset.score, 10) === selectedScore);
    });
  }

  function applyRulesSelection(val) {
    selectedRules = val === 'arcade' ? 'arcade' : 'classic';
    document.querySelectorAll('#rulesGroup .seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.rules === selectedRules);
    });
  }

  function startAttractDemo() {
    gameMode = 'none';
    paused = false;
    renderer.setFlipPerspective(false);
    sim.resetMatch(99, 'classic');
    sim.phase = 'playing';
    sim.puck.x = ARENA.W / 2;
    sim.puck.y = ARENA.H / 2;
    sim.puck.vx = 280;
    sim.puck.vy = 360;
    renderer.clearEffects();
    centerBanner.classList.add('hidden');
    p1NameTag.textContent = 'DEMO 1';
    p2NameTag.textContent = 'DEMO 2';
    targetScoreLabel.textContent = 'ATTRACT';
    p1ScoreEl.textContent = '0';
    p2ScoreEl.textContent = '0';
  }

  // Network setup
  const net = new NeonNetwork({
    onRoomCreated: (code) => {
      hostRoomCode.textContent = code;
      hostRoomBox.classList.remove('hidden');
    },
    onDirectoryUpdated: () => {
      refreshRoomDirectory();
    },
    onStatus: (text) => {
      if (net.role === 'host') {
        hostStatus.querySelector('span:last-child').textContent = text;
      } else if (net.role === 'guest') {
        joinStatus.classList.remove('hidden');
        joinStatusText.textContent = text;
      }
    },
    onPeerReady: (info) => {
      opponentName = (info.opponentName || 'CHALLENGER').toUpperCase();
      if (net.role === 'host') {
        startOnlineHostMatch();
      } else {
        if (info.theme) applyThemeSelection(info.theme);
        if (info.targetScore) applyScoreSelection(info.targetScore);
        if (info.ruleset) applyRulesSelection(info.ruleset);
        startOnlineGuestMatch();
      }
    },
    onPing: (ms) => {
      netPingText.textContent = `${ms} ms`;
    },
    onMessage: (msg) => {
      handleNetworkMessage(msg);
    },
    onDisconnect: (reason) => {
      showEmoteToast(reason || 'Opponent left');
      netBadge.classList.add('hidden');
      emoteBar.classList.add('hidden');
      if (gameMode.startsWith('online')) {
        startAttractDemo();
        victoryModal.classList.add('hidden');
        menuModal.classList.remove('hidden');
        resumeRow.classList.add('hidden');
        hostRoomBox.classList.add('hidden');
        joinStatus.classList.remove('hidden');
        joinStatusText.textContent = reason;
      }
    },
    onError: (errText) => {
      if (net.role === 'host') {
        hostRoomBox.classList.remove('hidden');
        hostStatus.querySelector('span:last-child').textContent = errText;
      } else {
        joinStatus.classList.remove('hidden');
        joinStatusText.textContent = errText;
      }
      btnJoinRoom.disabled = false;
      btnCreateRoom.disabled = false;
    },
  });

  // Resize handling
  function handleResize() {
    const rect = stageWrap.getBoundingClientRect();
    renderer.resize(rect.width - 12, rect.height - 12);
  }
  window.addEventListener('resize', handleResize);
  handleResize();
  startAttractDemo();

  // Open Room Directory Rendering & Auto-Refresh
  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }[ch]));
  }

  async function refreshRoomDirectory() {
    if (!roomListEl) return;
    try {
      const rooms = await net.listOpenRooms();
      if (!rooms || rooms.length === 0) {
        roomListEl.innerHTML = '<div class="room-empty">No open rooms right now — create one above!</div>';
        return;
      }

      roomListEl.innerHTML = rooms
        .map((r) => {
          const isMine = net.role === 'host' && net.roomCode === r.code;
          const themeCol = (THEMES[r.theme] && THEMES[r.theme].p1) || '#00f3ff';
          const modeTxt = r.ruleset === 'arcade' ? 'OVERDRIVE' : 'CLASSIC';
          const actionHtml = isMine
            ? '<span class="card-tag cyan">YOUR ROOM</span>'
            : `<button class="neon-btn small magenta join-listed-btn" data-code="${escapeHtml(r.code)}">JOIN</button>`;
          return `
            <div class="room-item">
              <div class="room-item-info">
                <div class="room-item-top">
                  <span class="sw-dot" style="background:${themeCol};box-shadow:0 0 8px ${themeCol};display:inline-block;width:8px;height:8px;border-radius:50%;"></span>
                  <span>${escapeHtml(r.host_name)}</span>
                  <span class="room-item-code">#${escapeHtml(r.code)}</span>
                </div>
                <div class="room-item-meta">TO ${Number(r.target_score) || 7} • ${modeTxt}</div>
              </div>
              ${actionHtml}
            </div>
          `;
        })
        .join('');

      roomListEl.querySelectorAll('.join-listed-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          audio.unlock();
          audio.playClick();
          const code = btn.dataset.code;
          joinRoomInput.value = code;
          localName = (playerNameInput.value || 'CHALLENGER').trim().toUpperCase();
          try {
            net.joinRoom(code, localName);
          } catch (err) {
            joinStatus.classList.remove('hidden');
            joinStatusText.textContent = err.message;
          }
        });
      });
    } catch (_) {
      roomListEl.innerHTML = '<div class="room-empty">Unable to reach room directory. Use a room code above.</div>';
    }
  }

  refreshRoomDirectory();
  setInterval(() => {
    if (!menuModal.classList.contains('hidden')) {
      refreshRoomDirectory();
    }
  }, 5000);

  window.addEventListener('pagehide', () => net.closeHostedRoomBeacon());
  window.addEventListener('beforeunload', () => net.closeHostedRoomBeacon());

  // Check URL ?room=XXXXXX deep link
  const params = new URLSearchParams(window.location.search);
  const inviteRoom = params.get('room');
  if (inviteRoom) {
    joinRoomInput.value = inviteRoom.toUpperCase().slice(0, 8);
    joinStatus.classList.remove('hidden');
    joinStatusText.textContent = 'Invite link detected. Tap JOIN to connect!';
  }

  // --- UI Event Listeners ---

  document.querySelectorAll('.mode-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      audio.unlock();
      audio.playClick();
      document.querySelectorAll('.mode-tab').forEach((t) => t.classList.remove('active'));
      document.querySelectorAll('.tab-pane').forEach((p) => p.classList.remove('active'));
      tab.classList.add('active');
      document.getElementById(`pane-${tab.dataset.mode}`).classList.add('active');
    });
  });

  document.querySelectorAll('#aiDiffGroup .pill-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      audio.unlock();
      audio.playClick();
      document.querySelectorAll('#aiDiffGroup .pill-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      aiDifficulty = btn.dataset.diff;
    });
  });

  document.querySelectorAll('#themeSwatches .swatch-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      audio.unlock();
      audio.playClick();
      applyThemeSelection(btn.dataset.theme);
    });
  });

  document.querySelectorAll('#scoreGroup .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      audio.unlock();
      audio.playClick();
      applyScoreSelection(btn.dataset.score);
    });
  });

  document.querySelectorAll('#rulesGroup .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      audio.unlock();
      audio.playClick();
      applyRulesSelection(btn.dataset.rules);
    });
  });

  btnSound.addEventListener('click', () => {
    audio.unlock();
    const muted = audio.toggleMute();
    btnSound.textContent = muted ? '🔇' : '🔊';
  });

  function isFullscreenActive() {
    return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
  }

  function syncFullscreenButton() {
    const active = isFullscreenActive();
    btnFullscreen.classList.toggle('active', active);
    btnFullscreen.textContent = active ? '🗗' : '⛶';
    btnFullscreen.title = active ? 'Exit Fullscreen' : 'Toggle Fullscreen';
    handleResize();
    setTimeout(handleResize, 120);
  }

  btnFullscreen.addEventListener('click', () => {
    audio.unlock();
    audio.playClick();
    if (!isFullscreenActive()) {
      const el = document.documentElement;
      const req = el.requestFullscreen || el.webkitRequestFullscreen;
      if (req) {
        Promise.resolve(req.call(el)).catch(() => {
          showEmoteToast('Fullscreen unavailable on this browser');
        });
      } else {
        showEmoteToast('Fullscreen unavailable on this browser');
      }
    } else {
      const exit = document.exitFullscreen || document.webkitExitFullscreen;
      if (exit) {
        Promise.resolve(exit.call(document)).catch(() => {});
      }
    }
  });

  document.addEventListener('fullscreenchange', syncFullscreenButton);
  document.addEventListener('webkitfullscreenchange', syncFullscreenButton);

  btnMenu.addEventListener('click', () => {
    audio.unlock();
    audio.playClick();
    if (gameMode !== 'none' && sim.phase !== 'finished') {
      if (!gameMode.startsWith('online')) paused = true;
      resumeRow.classList.remove('hidden');
    } else {
      resumeRow.classList.add('hidden');
    }
    menuModal.classList.remove('hidden');
  });

  btnResumeGame.addEventListener('click', () => {
    audio.unlock();
    audio.playClick();
    paused = false;
    menuModal.classList.add('hidden');
  });

  btnQuitMatch.addEventListener('click', () => {
    audio.unlock();
    audio.playClick();
    net.disconnect();
    netBadge.classList.add('hidden');
    emoteBar.classList.add('hidden');
    resumeRow.classList.add('hidden');
    startAttractDemo();
  });

  // Start VS AI
  document.getElementById('btnStartAI').addEventListener('click', () => {
    audio.unlock();
    audio.playClick();
    net.disconnect();
    gameMode = 'ai';
    paused = false;
    localName = (playerNameInput.value || 'YOU').trim().toUpperCase();
    opponentName = `CPU (${aiDifficulty.toUpperCase()})`;
    renderer.setFlipPerspective(false);
    initMatchHUD(localName, opponentName, false);
    sim.resetMatch(selectedScore, selectedRules);
    sim.startCountdown(0);
    renderer.clearEffects();
    lastCountdownShown = -1;
    menuModal.classList.add('hidden');
    victoryModal.classList.add('hidden');
  });

  // Start Local 2P
  document.getElementById('btnStartLocal').addEventListener('click', () => {
    audio.unlock();
    audio.playClick();
    net.disconnect();
    gameMode = 'local';
    paused = false;
    renderer.setFlipPerspective(false);
    initMatchHUD('PLAYER 1', 'PLAYER 2', false);
    sim.resetMatch(selectedScore, selectedRules);
    sim.startCountdown(0);
    renderer.clearEffects();
    lastCountdownShown = -1;
    menuModal.classList.add('hidden');
    victoryModal.classList.add('hidden');
  });

  // Online: Create Room
  btnCreateRoom.addEventListener('click', () => {
    audio.unlock();
    audio.playClick();
    localName = (playerNameInput.value || 'HOST').trim().toUpperCase();
    try {
      net.createRoom(localName, () => ({
        theme: selectedTheme,
        targetScore: selectedScore,
        ruleset: selectedRules,
      }));
    } catch (err) {
      hostRoomBox.classList.remove('hidden');
      hostStatus.querySelector('span:last-child').textContent = err.message;
    }
  });

  btnCopyCode.addEventListener('click', () => {
    if (!net.roomCode) return;
    navigator.clipboard?.writeText(net.roomCode);
    btnCopyCode.textContent = 'COPIED!';
    setTimeout(() => (btnCopyCode.textContent = 'COPY CODE'), 1400);
  });

  btnCopyLink.addEventListener('click', () => {
    if (!net.roomCode) return;
    const url = new URL(window.location.href);
    url.searchParams.set('room', net.roomCode);
    navigator.clipboard?.writeText(url.toString());
    btnCopyLink.textContent = 'LINK COPIED!';
    setTimeout(() => (btnCopyLink.textContent = 'COPY LINK'), 1400);
  });

  btnCancelRoom.addEventListener('click', () => {
    audio.unlock();
    audio.playClick();
    net.disconnect();
    hostRoomBox.classList.add('hidden');
    refreshRoomDirectory();
  });

  btnRefreshRooms.addEventListener('click', () => {
    audio.unlock();
    audio.playClick();
    refreshRoomDirectory();
  });

  // Online: Join Room
  btnJoinRoom.addEventListener('click', () => {
    audio.unlock();
    audio.playClick();
    localName = (playerNameInput.value || 'CHALLENGER').trim().toUpperCase();
    const code = joinRoomInput.value;
    try {
      net.joinRoom(code, localName);
    } catch (err) {
      joinStatus.classList.remove('hidden');
      joinStatusText.textContent = err.message;
    }
  });

  joinRoomInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') btnJoinRoom.click();
  });

  // Emote buttons
  document.querySelectorAll('.emote-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      audio.unlock();
      audio.playClick();
      const text = btn.dataset.emote;
      net.send({ type: 'emote', text, from: localName });
      showEmoteToast(`${localName}: ${text}`);
    });
  });

  // Victory Rematch & Back to Menu
  btnRematch.addEventListener('click', () => {
    audio.unlock();
    audio.playClick();
    if (gameMode === 'ai' || gameMode === 'local') {
      sim.resetMatch(selectedScore, selectedRules);
      sim.startCountdown(0);
      renderer.clearEffects();
      lastCountdownShown = -1;
      victoryModal.classList.add('hidden');
      return;
    }

    if (gameMode.startsWith('online')) {
      localRematchWanted = true;
      rematchStatus.classList.remove('hidden');
      rematchStatus.textContent = 'Rematch requested. Waiting for opponent...';
      net.send({ type: 'rematch_req' });
      tryStartOnlineRematch();
    }
  });

  btnBackToMenu.addEventListener('click', () => {
    audio.unlock();
    audio.playClick();
    net.disconnect();
    netBadge.classList.add('hidden');
    emoteBar.classList.add('hidden');
    victoryModal.classList.add('hidden');
    resumeRow.classList.add('hidden');
    startAttractDemo();
    menuModal.classList.remove('hidden');
  });

  // --- Online Match Lifecycle ---

  function startOnlineHostMatch() {
    gameMode = 'online_host';
    paused = false;
    localRematchWanted = false;
    remoteRematchWanted = false;
    renderer.setFlipPerspective(false);
    initMatchHUD(`${localName} (YOU)`, opponentName, true);
    sim.resetMatch(selectedScore, selectedRules);
    sim.startCountdown(0);
    renderer.clearEffects();
    lastCountdownShown = -1;
    menuModal.classList.add('hidden');
    victoryModal.classList.add('hidden');
  }

  function startOnlineGuestMatch() {
    gameMode = 'online_guest';
    paused = false;
    localRematchWanted = false;
    remoteRematchWanted = false;
    netTarget.valid = false;
    renderer.setFlipPerspective(true);
    initMatchHUD(opponentName, `${localName} (YOU)`, true);
    sim.resetMatch(selectedScore, selectedRules);
    sim.phase = 'countdown';
    renderer.clearEffects();
    lastCountdownShown = -1;
    menuModal.classList.add('hidden');
    victoryModal.classList.add('hidden');
  }

  function initMatchHUD(p1Label, p2Label, isOnline) {
    p1NameTag.textContent = p1Label;
    p2NameTag.textContent = p2Label;
    targetScoreLabel.textContent = `TO ${selectedScore}`;
    p1ScoreEl.textContent = '0';
    p2ScoreEl.textContent = '0';
    if (isOnline) {
      netBadge.classList.remove('hidden');
      emoteBar.classList.remove('hidden');
    } else {
      netBadge.classList.add('hidden');
      emoteBar.classList.add('hidden');
    }
  }

  function handleNetworkMessage(msg) {
    if (msg.type === 'input' && gameMode === 'online_host') {
      sim.setTarget(2, msg.x, msg.y);
      return;
    }

    if (msg.type === 'state' && gameMode === 'online_guest') {
      netTarget.valid = true;
      netTarget.px = msg.px;
      netTarget.py = msg.py;
      netTarget.pvx = msg.pvx;
      netTarget.pvy = msg.pvy;
      netTarget.p1x = msg.p1x;
      netTarget.p1y = msg.p1y;

      sim.puck.vx = msg.pvx;
      sim.puck.vy = msg.pvy;
      sim.puck.isHyper = Boolean(msg.hy);

      // Snap puck immediately on goal or countdown reset
      if (sim.phase !== msg.ph && (msg.ph === 'countdown' || msg.ph === 'goal')) {
        sim.puck.x = msg.px;
        sim.puck.y = msg.py;
        sim.p1.x = msg.p1x;
        sim.p1.y = msg.p1y;
        if (msg.ph === 'countdown') renderer.puckTrail = [];
      }

      sim.score1 = msg.s1;
      sim.score2 = msg.s2;
      sim.phase = msg.ph;
      sim.countdownVal = msg.cd;
      sim.winner = msg.w;
      sim.powerOrb = msg.orb;
      if (msg.fx) {
        sim.effects[1].giant = msg.fx.g1;
        sim.effects[1].shield = msg.fx.s1;
        sim.effects[2].giant = msg.fx.g2;
        sim.effects[2].shield = msg.fx.s2;
        sim.effects.turboPuck = msg.fx.tb;
        sim.p1.r = sim.getPaddleRadius(1);
        sim.p2.r = sim.getPaddleRadius(2);
      }
      if (msg.st) sim.stats = msg.st;

      if (msg.ev && msg.ev.length) {
        processEvents(msg.ev);
      }
      return;
    }

    if (msg.type === 'emote') {
      showEmoteToast(`${msg.from || 'OPPONENT'}: ${msg.text}`);
      return;
    }

    if (msg.type === 'rematch_req') {
      remoteRematchWanted = true;
      rematchStatus.classList.remove('hidden');
      rematchStatus.textContent = 'Opponent wants a REMATCH!';
      tryStartOnlineRematch();
      return;
    }

    if (msg.type === 'rematch_start' && gameMode === 'online_guest') {
      startOnlineGuestMatch();
    }
  }

  function tryStartOnlineRematch() {
    if (localRematchWanted && remoteRematchWanted && gameMode === 'online_host') {
      net.send({ type: 'rematch_start' });
      startOnlineHostMatch();
    }
  }

  // --- Input Handling (Pointer + Dual Touch + Keyboard) ---

  function assignPointerToPlayer(e) {
    const pos = renderer.clientToArena(e.clientX, e.clientY);
    if (gameMode === 'local') {
      const owner = pos.y >= ARENA.H / 2 ? 1 : 2;
      pointerOwners.set(e.pointerId, owner);
      sim.setTarget(owner, pos.x, pos.y);
    } else if (gameMode === 'online_guest') {
      pointerOwners.set(e.pointerId, 2);
      sim.setTarget(2, pos.x, pos.y);
    } else if (gameMode === 'ai' || gameMode === 'online_host') {
      pointerOwners.set(e.pointerId, 1);
      sim.setTarget(1, pos.x, pos.y);
    }
  }

  canvas.addEventListener('pointerdown', (e) => {
    audio.unlock();
    canvas.setPointerCapture(e.pointerId);
    assignPointerToPlayer(e);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse' && gameMode !== 'local') {
      const pos = renderer.clientToArena(e.clientX, e.clientY);
      if (gameMode === 'online_guest') sim.setTarget(2, pos.x, pos.y);
      else if (gameMode === 'ai' || gameMode === 'online_host') sim.setTarget(1, pos.x, pos.y);
      return;
    }

    if (!pointerOwners.has(e.pointerId)) return;
    const owner = pointerOwners.get(e.pointerId);
    const pos = renderer.clientToArena(e.clientX, e.clientY);
    sim.setTarget(owner, pos.x, pos.y);
  });

  canvas.addEventListener('pointerup', (e) => pointerOwners.delete(e.pointerId));
  canvas.addEventListener('pointercancel', (e) => pointerOwners.delete(e.pointerId));

  window.addEventListener('keydown', (e) => {
    keys.add(e.code);
    if (e.code === 'Escape' && gameMode !== 'none') {
      btnMenu.click();
    }
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));

  function applyKeyboardInput(dt) {
    const kSpeed = 680 * dt;
    let dx1 = 0;
    let dy1 = 0;
    if (keys.has('KeyA')) dx1 -= 1;
    if (keys.has('KeyD')) dx1 += 1;
    if (keys.has('KeyW')) dy1 -= 1;
    if (keys.has('KeyS')) dy1 += 1;

    if (gameMode !== 'local') {
      if (keys.has('ArrowLeft')) dx1 -= 1;
      if (keys.has('ArrowRight')) dx1 += 1;
      if (keys.has('ArrowUp')) dy1 -= 1;
      if (keys.has('ArrowDown')) dy1 += 1;
    }

    if (dx1 || dy1) {
      const len = Math.hypot(dx1, dy1);
      const pNum = gameMode === 'online_guest' ? 2 : 1;
      const p = pNum === 2 ? sim.p2 : sim.p1;
      const sign = gameMode === 'online_guest' ? -1 : 1;
      sim.setTarget(pNum, p.tx + (dx1 / len) * kSpeed * sign, p.ty + (dy1 / len) * kSpeed * sign);
    }

    if (gameMode === 'local') {
      let dx2 = 0;
      let dy2 = 0;
      if (keys.has('ArrowLeft')) dx2 -= 1;
      if (keys.has('ArrowRight')) dx2 += 1;
      if (keys.has('ArrowUp')) dy2 -= 1;
      if (keys.has('ArrowDown')) dy2 += 1;
      if (dx2 || dy2) {
        const len = Math.hypot(dx2, dy2);
        sim.setTarget(2, sim.p2.tx + (dx2 / len) * kSpeed, sim.p2.ty + (dy2 / len) * kSpeed);
      }
    }
  }

  // --- Banners, Audio & Events ---

  function showBanner(sub, main, duration = 0.85) {
    bannerSub.textContent = sub;
    bannerMain.textContent = main;
    centerBanner.classList.remove('hidden');
    bannerMain.style.animation = 'none';
    void bannerMain.offsetWidth;
    bannerMain.style.animation = '';
    bannerTimer = duration;
  }

  function showEmoteToast(text) {
    emoteToast.textContent = text;
    emoteToast.classList.remove('hidden');
    emoteTimer = 2.4;
  }

  function processEvents(events) {
    renderer.handleEvents(events);

    for (const ev of events) {
      if (ev.type === 'paddle_hit') {
        audio.playPaddleHit(ev.speed / ARENA.MAX_PUCK_SPEED, ev.isHyper);
      } else if (ev.type === 'wall_hit') {
        audio.playWallHit(ev.speed / ARENA.MAX_PUCK_SPEED);
      } else if (ev.type === 'powerup') {
        audio.playPowerup();
      } else if (ev.type === 'goal') {
        audio.playGoal(ev.scorer === 1);
        const scorerName = ev.scorer === 1 ? p1NameTag.textContent : p2NameTag.textContent;
        showBanner(`${scorerName} SCORES!`, 'GOAL!', 1.5);
      } else if (ev.type === 'match_end') {
        openVictoryModal(ev.winner);
      }
    }
  }

  function openVictoryModal(winnerNum) {
    const isGuest = gameMode === 'online_guest';
    const localPlayerNum = isGuest ? 2 : 1;
    const won = gameMode === 'local' ? true : winnerNum === localPlayerNum;

    if (gameMode === 'local') {
      victoryBadge.textContent = 'DUEL COMPLETE';
      victoryTitle.textContent = winnerNum === 1 ? 'P1 WINS!' : 'P2 WINS!';
    } else {
      victoryBadge.textContent = won ? 'ARENA CHAMPION' : 'MATCH OVER';
      victoryTitle.textContent = won ? 'VICTORY' : 'DEFEAT';
    }
    victoryTitle.style.color = won ? 'var(--cyan)' : 'var(--magenta)';
    const myScore = isGuest ? sim.score2 : sim.score1;
    const oppScore = isGuest ? sim.score1 : sim.score2;
    victoryScore.textContent = gameMode === 'local' ? `${sim.score1} - ${sim.score2}` : `${myScore} - ${oppScore}`;
    victoryStats.innerHTML = `
      <div>TOP SPEED<br><strong>${sim.stats.topSpeed} px/s</strong></div>
      <div>HYPER SHOTS<br><strong>${sim.stats.hyperShots}</strong></div>
      <div>TOTAL STRIKES<br><strong>${sim.stats.hits}</strong></div>
      <div>RALLY EXCHANGES<br><strong>${sim.stats.rallies}</strong></div>
    `;
    rematchStatus.classList.add('hidden');
    victoryModal.classList.remove('hidden');
  }

  function updateCountdownHUD() {
    if (sim.phase === 'countdown') {
      const val = Math.max(1, sim.countdownVal);
      if (val !== lastCountdownShown) {
        lastCountdownShown = val;
        audio.playCountdown(false);
        showBanner('FACEOFF IN', String(val), 0.72);
      }
    } else if (sim.phase === 'playing' && lastCountdownShown !== 0) {
      lastCountdownShown = 0;
      audio.playCountdown(true);
      showBanner('HIGH VOLTAGE', 'STRIKE!', 0.65);
    }

    if (sim.phase === 'finished' && victoryModal.classList.contains('hidden') && gameMode !== 'none') {
      openVictoryModal(sim.winner);
    }
  }

  // --- Main 60Hz Fixed-Timestep Loop ---

  let lastTime = performance.now();
  let netTickAccum = 0;

  function loop(now) {
    requestAnimationFrame(loop);

    const rawDt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    if (bannerTimer > 0) {
      bannerTimer -= rawDt;
      if (bannerTimer <= 0 && sim.phase !== 'countdown') {
        centerBanner.classList.add('hidden');
      }
    }

    if (emoteTimer > 0) {
      emoteTimer -= rawDt;
      if (emoteTimer <= 0) emoteToast.classList.add('hidden');
    }

    if (gameMode === 'none') {
      // Live silent attract-mode rally behind the glass menu
      const events = sim.step(rawDt, { attractMode: true });
      if (events.length) renderer.handleEvents(events);
      p1ScoreEl.textContent = String(sim.score1);
      p2ScoreEl.textContent = String(sim.score2);
    } else if (!paused) {
      applyKeyboardInput(rawDt);

      if (gameMode === 'online_guest') {
        sim._movePaddleTowardTarget(sim.p2, rawDt, 2);

        if (netTarget.valid) {
          if (sim.phase === 'playing') {
            netTarget.px += netTarget.pvx * rawDt;
            netTarget.py += netTarget.pvy * rawDt;
          }
          const blend = Math.min(1, rawDt * 24);
          sim.puck.x += (netTarget.px - sim.puck.x) * blend;
          sim.puck.y += (netTarget.py - sim.puck.y) * blend;
          sim.p1.x += (netTarget.p1x - sim.p1.x) * blend;
          sim.p1.y += (netTarget.p1y - sim.p1.y) * blend;
        }

        netTickAccum += rawDt;
        if (netTickAccum >= 1 / 60) {
          netTickAccum = 0;
          net.sendInput(sim.p2.tx, sim.p2.ty);
        }
      } else {
        const aiDiff = gameMode === 'ai' ? aiDifficulty : null;
        const events = sim.step(rawDt, { aiDifficulty: aiDiff });
        if (events.length) processEvents(events);

        if (gameMode === 'online_host') {
          netTickAccum += rawDt;
          if (netTickAccum >= 1 / 60 || events.length > 0) {
            netTickAccum = 0;
            net.sendState(sim, events);
          }
        }
      }

      updateCountdownHUD();
      p1ScoreEl.textContent = String(sim.score1);
      p2ScoreEl.textContent = String(sim.score2);
    }

    renderer.updateVFX(rawDt, sim);
    renderer.render(sim, now / 1000);
  }

  requestAnimationFrame(loop);
})();
