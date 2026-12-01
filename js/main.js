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
  const bannerEncourage = document.getElementById('bannerEncourage');

  const topNameTag = document.getElementById('topNameTag');
  const botNameTag = document.getElementById('botNameTag');
  const topAvatarBadge = document.getElementById('topAvatarBadge');
  const botAvatarBadge = document.getElementById('botAvatarBadge');
  const targetScoreLabel = document.getElementById('targetScoreLabel');

  const netBadge = document.getElementById('netBadge');
  const netPingText = document.getElementById('netPingText');
  const quickChatWrap = document.getElementById('quickChatWrap');
  const btnToggleChat = document.getElementById('btnToggleChat');
  const emoteBar = document.getElementById('emoteBar');
  const chatInput = document.getElementById('chatInput');
  const btnSendChat = document.getElementById('btnSendChat');
  const emoteToast = document.getElementById('emoteToast');

  const btnSound = document.getElementById('btnSound');
  const btnFullscreen = document.getElementById('btnFullscreen');
  const btnMenu = document.getElementById('btnMenu');
  const btnInstallApp = document.getElementById('btnInstallApp');
  const resumeRow = document.getElementById('resumeRow');
  const btnResumeGame = document.getElementById('btnResumeGame');
  const btnQuitMatch = document.getElementById('btnQuitMatch');

  const playerNameInput = document.getElementById('playerNameInput');
  const btnToggleAvatars = document.getElementById('btnToggleAvatars');
  const selectedAvatarIcon = document.getElementById('selectedAvatarIcon');
  const avatarModal = document.getElementById('avatarModal');
  const btnCloseAvatarModal = document.getElementById('btnCloseAvatarModal');
  const btnDoneAvatarModal = document.getElementById('btnDoneAvatarModal');
  const avatarModalPreview = document.getElementById('avatarModalPreview');
  const avatarPreviewLabel = document.getElementById('avatarPreviewLabel');
  const avatarFileInput = document.getElementById('avatarFileInput');
  const btnUploadAvatar = document.getElementById('btnUploadAvatar');
  const btnResetAvatar = document.getElementById('btnResetAvatar');
  const avatarUploadStatus = document.getElementById('avatarUploadStatus');
  const avatarPicker = document.getElementById('avatarPicker');
  const btnQuickSync = document.getElementById('btnQuickSync');
  const btnGoogleSignIn = document.getElementById('btnGoogleSignIn');
  const btnGoogleSignOut = document.getElementById('btnGoogleSignOut');
  const syncDot = document.getElementById('syncDot');
  const syncSummaryText = document.getElementById('syncSummaryText');
  const btnOpenSkins = document.getElementById('btnOpenSkins');
  const skinUnlockPill = document.getElementById('skinUnlockPill');
  const equippedSkinCanvas = document.getElementById('equippedSkinCanvas');
  const equippedSkinName = document.getElementById('equippedSkinName');
  const equippedSkinDesc = document.getElementById('equippedSkinDesc');
  const skinModal = document.getElementById('skinModal');
  const skinModalCount = document.getElementById('skinModalCount');
  const btnCloseSkinModal = document.getElementById('btnCloseSkinModal');
  const btnDoneSkinModal = document.getElementById('btnDoneSkinModal');
  const skinGrid = document.getElementById('skinGrid');
  const careerPill = document.getElementById('careerPill');
  const historySummary = document.getElementById('historySummary');
  const historyList = document.getElementById('historyList');
  const btnClearHistory = document.getElementById('btnClearHistory');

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
  const victoryUnlocks = document.getElementById('victoryUnlocks');
  const btnRematch = document.getElementById('btnRematch');
  const btnBackToMenu = document.getElementById('btnBackToMenu');
  const rematchStatus = document.getElementById('rematchStatus');

  // Avatars & Local Storage Keys
  const AVATARS = {
    volt: { icon: '⚡', label: 'VOLT' },
    cyberfox: { icon: '🦊', label: 'KITSUNE' },
    dragon: { icon: '🐉', label: 'WYRM' },
    phantom: { icon: '👾', label: 'PHANTOM' },
    mecha: { icon: '🤖', label: 'MECHA' },
    blaze: { icon: '🔥', label: 'INFERNO' },
    reaper: { icon: '💀', label: 'REAPER' },
    nova: { icon: '🛸', label: 'NOVA' },
  };
  const PROFILE_KEY = 'neon_striker_profile_v1';
  const HISTORY_KEY = 'neon_striker_history_v1';

  // App State
  let gameMode = 'none'; // 'none' | 'ai' | 'local' | 'online_host' | 'online_guest'
  let aiDifficulty = 'easy';
  let selectedTheme = 'cyber';
  let selectedScore = 5;
  let selectedRules = 'classic';
  let paused = false;
  let localName = 'STRIKER';
  let selectedAvatar = 'volt';
  let unlockedSkins = ['volt'];
  let selectedSkin = 'volt';
  let aiWins = 0;
  let authUser = null;
  let syncUpdatedAt = 0;
  let localProfileEditedAt = 0;
  let syncDebounceTimer = null;
  let syncBusy = false;
  let opponentName = 'CPU';
  let opponentAvatar = 'mecha';
  let opponentSkin = 'volt';
  let p1GoalLabel = 'PLAYER 1';
  let p2GoalLabel = 'PLAYER 2';
  let matchRecorded = false;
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
    syncEquippedSkinUI();
    if (skinModal && !skinModal.classList.contains('hidden')) {
      renderSkinGrid();
    }
  }

  function applyScoreSelection(val) {
    selectedScore = parseInt(val, 10) || 5;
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
    quickChatWrap.classList.add('hidden');
    emoteBar.classList.add('hidden');
    btnToggleChat.classList.remove('active');
    botNameTag.textContent = 'DEMO 1';
    topNameTag.textContent = 'DEMO 2';
    setAvatarElement(botAvatarBadge, 'volt');
    setAvatarElement(topAvatarBadge, 'mecha');
    p1GoalLabel = 'DEMO 1';
    p2GoalLabel = 'DEMO 2';
    targetScoreLabel.textContent = 'ATTRACT';
    syncActiveMatchSkins();
  }

  // --- Player Identity & Fight History Persistence ---
  function isCustomImageAvatar(av) {
    return (
      typeof av === 'string' &&
      /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(av) &&
      av.length <= 45000
    );
  }

  function normalizeAvatar(val) {
    if (isCustomImageAvatar(val)) return val;
    if (typeof val === 'string' && AVATARS[val]) return val;
    return 'volt';
  }

  function getAvatarIcon(id) {
    return (AVATARS[id] && AVATARS[id].icon) || AVATARS.volt.icon;
  }

  function getAvatarHtml(av) {
    const clean = normalizeAvatar(av);
    if (isCustomImageAvatar(clean)) {
      return `<img class="avatar-img" src="${clean}" alt="Avatar" />`;
    }
    return getAvatarIcon(clean);
  }

  function setAvatarElement(el, av) {
    if (!el) return;
    const clean = normalizeAvatar(av);
    if (isCustomImageAvatar(clean)) {
      el.innerHTML = `<img class="avatar-img" src="${clean}" alt="Avatar" />`;
    } else {
      el.textContent = getAvatarIcon(clean);
    }
  }

  function processAvatarImage(file) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type || !file.type.startsWith('image/')) {
        reject(new Error('Please select a valid image file.'));
        return;
      }
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        const size = 96;
        const c = document.createElement('canvas');
        c.width = size;
        c.height = size;
        const ctx = c.getContext('2d');
        const natW = img.naturalWidth || img.width;
        const natH = img.naturalHeight || img.height;
        const side = Math.min(natW, natH);
        const sx = (natW - side) / 2;
        const sy = (natH - side) / 2;
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);

        let dataUrl = c.toDataURL('image/webp', 0.78);
        if (!dataUrl.startsWith('data:image/webp') || dataUrl.length > 26000) {
          dataUrl = c.toDataURL('image/jpeg', 0.75);
        }
        if (dataUrl.length > 42000) {
          dataUrl = c.toDataURL('image/jpeg', 0.55);
        }
        resolve(dataUrl);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Could not decode selected image.'));
      };
      img.src = url;
    });
  }

  function syncSelectedAvatarUI() {
    selectedAvatar = normalizeAvatar(selectedAvatar);
    setAvatarElement(selectedAvatarIcon, selectedAvatar);
    setAvatarElement(avatarModalPreview, selectedAvatar);

    const isCustom = isCustomImageAvatar(selectedAvatar);
    if (avatarPreviewLabel) {
      avatarPreviewLabel.textContent = isCustom
        ? 'CUSTOM PHOTO'
        : (AVATARS[selectedAvatar] && AVATARS[selectedAvatar].label) || 'VOLT';
    }
    if (btnResetAvatar) {
      btnResetAvatar.classList.toggle('hidden', !isCustom);
    }
    if (gameMode === 'ai' || gameMode === 'local') {
      setAvatarElement(botAvatarBadge, selectedAvatar);
    }
  }

  function closeAvatarModal() {
    avatarModal?.classList.add('hidden');
  }

  function normalizeSkin(id) {
    return typeof id === 'string' && STRIKER_SKINS[id] ? id : 'volt';
  }

  function normalizeUnlockedList(arr) {
    const set = new Set(['volt']);
    if (Array.isArray(arr)) {
      for (const id of arr) {
        if (typeof id === 'string' && STRIKER_SKINS[id]) set.add(id);
      }
    }
    return Object.keys(STRIKER_SKINS).filter((id) => set.has(id));
  }

  function getAiBossSkin(diff) {
    if (diff === 'nightmare') return 'crown';
    if (diff === 'pro') return 'starburst';
    return 'volt';
  }

  function syncActiveMatchSkins() {
    if (gameMode === 'online_guest') {
      renderer.setPaddleSkin(2, selectedSkin, localName);
      renderer.setPaddleSkin(1, opponentSkin, opponentName);
    } else if (gameMode === 'online_host') {
      renderer.setPaddleSkin(1, selectedSkin, localName);
      renderer.setPaddleSkin(2, opponentSkin, opponentName);
    } else if (gameMode === 'ai') {
      renderer.setPaddleSkin(1, selectedSkin, localName);
      renderer.setPaddleSkin(2, getAiBossSkin(aiDifficulty), aiDifficulty);
    } else if (gameMode === 'local') {
      renderer.setPaddleSkin(1, selectedSkin, localName);
      renderer.setPaddleSkin(2, 'volt', 'PLAYER 2');
    } else {
      renderer.setPaddleSkin(1, selectedSkin, localName);
      renderer.setPaddleSkin(2, 'starburst', 'DEMO');
    }
  }

  function syncEquippedSkinUI() {
    if (!unlockedSkins.includes(selectedSkin)) {
      selectedSkin = 'volt';
    }
    const total = Object.keys(STRIKER_SKINS).length;
    const count = unlockedSkins.length;
    const skin = STRIKER_SKINS[selectedSkin] || STRIKER_SKINS.volt;
    const p1Color = (THEMES[selectedTheme] && THEMES[selectedTheme].p1) || '#00f3ff';
    const initial = (localName || 'S').trim()[0] || 'S';

    if (skinUnlockPill) skinUnlockPill.textContent = `${count} / ${total} UNLOCKED`;
    if (skinModalCount) skinModalCount.textContent = `${count} / ${total}`;
    if (equippedSkinName) equippedSkinName.textContent = skin.name.toUpperCase();
    if (equippedSkinDesc) equippedSkinDesc.textContent = skin.desc;
    if (equippedSkinCanvas) renderer.drawSkinPreview(equippedSkinCanvas, skin.id, p1Color, initial);
    syncActiveMatchSkins();
  }

  function renderSkinGrid() {
    if (!skinGrid) return;
    const p1Color = (THEMES[selectedTheme] && THEMES[selectedTheme].p1) || '#00f3ff';
    const initial = (localName || 'S').trim()[0] || 'S';

    skinGrid.innerHTML = Object.values(STRIKER_SKINS)
      .map((skin) => {
        const isUnlocked = unlockedSkins.includes(skin.id);
        const isEquipped = selectedSkin === skin.id;
        const cardCls = isEquipped ? 'equipped' : isUnlocked ? 'unlocked' : 'locked';
        const statusCls = isEquipped ? 'equipped' : isUnlocked ? 'unlocked' : 'locked';
        const statusTxt = isEquipped ? 'EQUIPPED' : isUnlocked ? 'TAP TO EQUIP' : '🔒 LOCKED';
        return `
          <button type="button" class="skin-card ${cardCls}" data-skin="${skin.id}">
            <canvas class="skin-card-canvas" data-preview-skin="${skin.id}" width="68" height="68"></canvas>
            <div class="skin-card-name">${escapeHtml(skin.name)}</div>
            <span class="skin-card-status ${statusCls}">${statusTxt}</span>
            <div class="skin-card-req">${escapeHtml(isUnlocked ? skin.desc : skin.requirement)}</div>
          </button>
        `;
      })
      .join('');

    skinGrid.querySelectorAll('canvas[data-preview-skin]').forEach((cv) => {
      renderer.drawSkinPreview(cv, cv.dataset.previewSkin, p1Color, initial);
    });

    skinGrid.querySelectorAll('.skin-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        const skinId = btn.dataset.skin;
        if (!unlockedSkins.includes(skinId)) return;
        audio.unlock();
        audio.playClick();
        selectedSkin = skinId;
        persistProfileState();
        syncEquippedSkinUI();
        renderSkinGrid();
      });
    });
  }

  function evaluateAiAchievements(oppScore) {
    aiWins += 1;
    const rules = [
      ['hex', aiWins >= 1],
      ['aegis', oppScore === 0],
      ['turbine', (sim.stats.hyperShots || 0) >= 3 || (sim.stats.topSpeed || 0) >= 1350],
      ['starburst', aiDifficulty === 'pro'],
      ['crown', aiDifficulty === 'nightmare'],
      ['crest', aiWins >= 5],
    ];
    const newlyUnlocked = [];
    for (const [skinId, earned] of rules) {
      if (earned && !unlockedSkins.includes(skinId)) {
        unlockedSkins.push(skinId);
        newlyUnlocked.push(skinId);
      }
    }
    unlockedSkins = normalizeUnlockedList(unlockedSkins);
    persistProfileState();
    syncEquippedSkinUI();
    return newlyUnlocked;
  }

  function updateSyncUI(statusMsg = '', isError = false) {
    const signedIn = Boolean(authUser);
    syncDot?.classList.toggle('linked', signedIn);
    btnQuickSync?.classList.toggle('hidden', !signedIn);
    btnGoogleSignIn?.classList.toggle('hidden', signedIn);
    btnGoogleSignOut?.classList.toggle('hidden', !signedIn);

    if (syncSummaryText) {
      if (statusMsg) {
        syncSummaryText.textContent = statusMsg;
      } else if (signedIn) {
        syncSummaryText.textContent = `Synced • ${authUser.email || authUser.user_metadata?.full_name || 'Google'}`;
      } else {
        syncSummaryText.textContent = 'Sign in with Google to sync devices';
      }
      syncSummaryText.classList.toggle('error', isError);
    }
  }

  function mergeHistories(localList, cloudList) {
    const map = new Map();
    for (const item of [...(Array.isArray(cloudList) ? cloudList : []), ...(Array.isArray(localList) ? localList : [])]) {
      if (!item || typeof item !== 'object') continue;
      const key = `${item.ts || 0}|${item.mode || ''}|${item.myScore ?? ''}|${item.oppScore ?? ''}|${item.oppName || ''}`;
      if (!map.has(key)) {
        map.set(key, item);
      }
    }
    return Array.from(map.values())
      .sort((a, b) => (b.ts || 0) - (a.ts || 0))
      .slice(0, 30);
  }

  function loadProfile() {
    try {
      const saved = JSON.parse(localStorage.getItem(PROFILE_KEY) || '{}');
      if (saved.name && typeof saved.name === 'string') {
        localName = saved.name.trim().toUpperCase().slice(0, 12) || 'STRIKER';
      }
      if (saved.avatar) {
        selectedAvatar = normalizeAvatar(saved.avatar);
      }
      unlockedSkins = normalizeUnlockedList(saved.unlockedSkins);
      selectedSkin = unlockedSkins.includes(saved.selectedSkin) ? saved.selectedSkin : 'volt';
      const loggedAiWins = loadHistory().filter((f) => f && f.mode === 'VS AI' && f.won).length;
      aiWins = Math.max(typeof saved.aiWins === 'number' ? saved.aiWins : 0, loggedAiWins);
      if (typeof saved.syncUpdatedAt === 'number') syncUpdatedAt = saved.syncUpdatedAt;
      if (typeof saved.localProfileEditedAt === 'number') localProfileEditedAt = saved.localProfileEditedAt;
    } catch (_) {}
    playerNameInput.value = localName;
    syncSelectedAvatarUI();
    syncEquippedSkinUI();
    renderAvatarPicker();
    updateSyncUI();
  }

  function persistProfileState() {
    localName = (playerNameInput.value || 'STRIKER').trim().toUpperCase().slice(0, 12) || 'STRIKER';
    try {
      localStorage.setItem(
        PROFILE_KEY,
        JSON.stringify({
          name: localName,
          avatar: selectedAvatar,
          unlockedSkins,
          selectedSkin,
          aiWins,
          syncUpdatedAt,
          localProfileEditedAt,
        })
      );
    } catch (_) {}
  }

  function saveProfile(opts = {}) {
    if (opts.markEdited !== false) {
      localProfileEditedAt = Date.now();
    }
    persistProfileState();
    syncEquippedSkinUI();
    if (!authUser) return;
    if (opts.immediateCloud) {
      clearTimeout(syncDebounceTimer);
      pushCloudProfile({ quiet: true });
    } else if (opts.debounceCloud) {
      clearTimeout(syncDebounceTimer);
      syncDebounceTimer = setTimeout(() => {
        pushCloudProfile({ quiet: true });
      }, 900);
    }
  }

  async function pushCloudProfile(opts = {}) {
    if (!authUser || syncBusy) return false;
    syncBusy = true;
    try {
      const row = await net.upsertCloudProfile({
        userId: authUser.id,
        nickname: localName,
        avatar: selectedAvatar,
        history: loadHistory(),
      });
      if (row && row.updated_at) {
        syncUpdatedAt = Date.parse(row.updated_at) || Date.now();
        localProfileEditedAt = syncUpdatedAt;
        persistProfileState();
      }
      updateSyncUI(`Synced • ${authUser.email || 'Google'} ✓`);
      return true;
    } catch (err) {
      if (!opts.quiet) {
        updateSyncUI(err.message || 'Cloud sync failed.', true);
      }
      return false;
    } finally {
      syncBusy = false;
    }
  }

  async function pullCloudProfile(opts = {}) {
    if (!authUser || syncBusy) return null;
    syncBusy = true;
    try {
      const row = await net.fetchCloudProfile(authUser.id);
      if (!row) {
        // First time this Google account signs in: seed nickname from Google if still default, then create cloud profile
        const metaName = authUser.user_metadata?.full_name || authUser.user_metadata?.name || authUser.email?.split('@')[0] || '';
        if (localName === 'STRIKER' && metaName) {
          localName = metaName.replace(/[^A-Za-z0-9 _-]/g, '').trim().toUpperCase().slice(0, 12) || 'STRIKER';
          playerNameInput.value = localName;
        }
        const created = await net.upsertCloudProfile({
          userId: authUser.id,
          nickname: localName,
          avatar: selectedAvatar,
          history: loadHistory(),
        });
        if (created && created.updated_at) {
          syncUpdatedAt = Date.parse(created.updated_at) || Date.now();
          localProfileEditedAt = syncUpdatedAt;
        }
        persistProfileState();
        syncSelectedAvatarUI();
        updateSyncUI(`Synced • ${authUser.email || 'Google'} ✓`);
        return created;
      }

      const cloudTs = Date.parse(row.updated_at) || Date.now();
      const cloudHist = Array.isArray(row.history) ? row.history : [];
      const localHist = loadHistory();
      const mergedHist = mergeHistories(localHist, cloudHist);
      const fightKey = (item) =>
        `${item?.ts || 0}|${item?.mode || ''}|${item?.myScore ?? ''}|${item?.oppScore ?? ''}|${item?.oppName || ''}`;
      const cloudKeys = new Set(cloudHist.map(fightKey));
      const hasUnsavedMergedFight = mergedHist.some((item) => !cloudKeys.has(fightKey(item)));
      const firstDeviceSync = syncUpdatedAt === 0;
      const hasNewerLocalProfile = !firstDeviceSync && localProfileEditedAt > Math.max(syncUpdatedAt, cloudTs);

      if (firstDeviceSync || cloudTs > Math.max(syncUpdatedAt, localProfileEditedAt)) {
        if (row.nickname) {
          localName = String(row.nickname).trim().toUpperCase().slice(0, 12) || 'STRIKER';
          playerNameInput.value = localName;
        }
        if (row.avatar) {
          selectedAvatar = normalizeAvatar(row.avatar);
        }
        localProfileEditedAt = cloudTs;
      }

      syncUpdatedAt = cloudTs;
      try {
        localStorage.setItem(HISTORY_KEY, JSON.stringify(mergedHist));
      } catch (_) {}

      persistProfileState();
      syncSelectedAvatarUI();
      renderAvatarPicker();
      renderFightHistory();

      if (hasUnsavedMergedFight || hasNewerLocalProfile) {
        const pushedRow = await net.upsertCloudProfile({
          userId: authUser.id,
          nickname: localName,
          avatar: selectedAvatar,
          history: mergedHist,
        });
        if (pushedRow && pushedRow.updated_at) {
          syncUpdatedAt = Date.parse(pushedRow.updated_at) || Date.now();
          localProfileEditedAt = syncUpdatedAt;
          persistProfileState();
        }
      }

      updateSyncUI(`Synced • ${authUser.email || 'Google'} ✓`);
      return row;
    } catch (err) {
      if (!opts.quiet) updateSyncUI(err.message || 'Unable to sync right now.', true);
      return null;
    } finally {
      syncBusy = false;
    }
  }

  function renderAvatarPicker() {
    if (!avatarPicker) return;
    avatarPicker.innerHTML = Object.entries(AVATARS)
      .map(
        ([id, av]) => `
        <button type="button" class="avatar-opt ${id === selectedAvatar ? 'active' : ''}" data-avatar="${id}">
          <span class="av-emo">${av.icon}</span>
          <span class="av-lbl">${av.label}</span>
        </button>`
      )
      .join('');

    avatarPicker.querySelectorAll('.avatar-opt').forEach((btn) => {
      btn.addEventListener('click', () => {
        audio.unlock();
        audio.playClick();
        selectedAvatar = btn.dataset.avatar;
        syncSelectedAvatarUI();
        saveProfile({ immediateCloud: true });
        renderAvatarPicker();
        if (avatarUploadStatus) {
          avatarUploadStatus.textContent = 'Choose a neon icon or upload any image';
        }
      });
    });
  }

  function loadHistory() {
    try {
      const arr = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }

  function formatAgo(ts) {
    const mins = Math.floor((Date.now() - ts) / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    return `${Math.floor(hrs / 24)}d ago`;
  }

  function renderFightHistory() {
    const list = loadHistory();
    const wins = list.filter((f) => f.won).length;
    const losses = list.length - wins;
    const winPct = list.length ? Math.round((wins / list.length) * 100) : 0;
    const bestSpd = list.reduce((m, f) => Math.max(m, f.topSpeed || 0), 0);

    if (careerPill) careerPill.textContent = `${wins}W - ${losses}L`;

    if (historySummary) {
      historySummary.innerHTML = `
        <div class="hist-stat"><span>WINS</span><strong>${wins}</strong></div>
        <div class="hist-stat"><span>LOSSES</span><strong>${losses}</strong></div>
        <div class="hist-stat"><span>WIN %</span><strong>${winPct}%</strong></div>
        <div class="hist-stat"><span>BEST SPD</span><strong>${bestSpd}</strong></div>
      `;
    }

    if (!historyList) return;
    if (list.length === 0) {
      historyList.innerHTML = '<div class="room-empty">No fights recorded yet. Play a match!</div>';
      return;
    }

    historyList.innerHTML = list
      .map((f) => {
        const resCls = f.won ? 'win' : 'loss';
        const resTxt = f.mode === 'LOCAL' ? (f.won ? 'P1 WIN' : 'P2 WIN') : f.won ? 'WIN' : 'LOSS';
        return `
          <div class="history-item">
            <div>
              <div class="hist-players">
                <span class="inline-av">${getAvatarHtml(f.myAvatar)}</span>
                <span>${escapeHtml(f.myName)}</span>
                <span style="color:var(--text-dim)">vs</span>
                <span class="inline-av">${getAvatarHtml(f.oppAvatar)}</span>
                <span>${escapeHtml(f.oppName)}</span>
              </div>
              <div class="hist-meta">${escapeHtml(f.mode)} • ${escapeHtml(f.ruleset.toUpperCase())} • ${formatAgo(f.ts)}</div>
            </div>
            <div class="hist-right">
              <span class="hist-score">${f.myScore} - ${f.oppScore}</span>
              <span class="res-badge ${resCls}">${resTxt}</span>
            </div>
          </div>
        `;
      })
      .join('');
  }

  function recordFight(entry) {
    const list = loadHistory();
    list.unshift(entry);
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, 30)));
    } catch (_) {}
    renderFightHistory();
    if (authUser) {
      pushCloudProfile({ quiet: true });
    }
  }

  btnToggleAvatars?.addEventListener('click', () => {
    audio.unlock();
    audio.playClick();
    syncSelectedAvatarUI();
    renderAvatarPicker();
    if (avatarUploadStatus) {
      avatarUploadStatus.textContent = isCustomImageAvatar(selectedAvatar)
        ? 'Custom photo active'
        : 'Choose a neon icon or upload any image';
    }
    avatarModal?.classList.remove('hidden');
  });

  btnCloseAvatarModal?.addEventListener('click', () => {
    audio.unlock();
    audio.playClick();
    closeAvatarModal();
  });

  btnDoneAvatarModal?.addEventListener('click', () => {
    audio.unlock();
    audio.playClick();
    saveProfile();
    closeAvatarModal();
  });

  avatarModal?.addEventListener('click', (e) => {
    if (e.target === avatarModal) {
      closeAvatarModal();
    }
  });

  btnUploadAvatar?.addEventListener('click', () => {
    audio.unlock();
    audio.playClick();
    avatarFileInput?.click();
  });

  avatarFileInput?.addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (avatarUploadStatus) avatarUploadStatus.textContent = 'Processing image...';
    try {
      const dataUrl = await processAvatarImage(file);
      selectedAvatar = dataUrl;
      syncSelectedAvatarUI();
      saveProfile({ immediateCloud: true });
      renderAvatarPicker();
      if (avatarUploadStatus) avatarUploadStatus.textContent = 'Custom photo saved!';
    } catch (err) {
      if (avatarUploadStatus) avatarUploadStatus.textContent = err.message || 'Upload failed.';
    } finally {
      avatarFileInput.value = '';
    }
  });

  btnResetAvatar?.addEventListener('click', () => {
    audio.unlock();
    audio.playClick();
    selectedAvatar = 'volt';
    syncSelectedAvatarUI();
    saveProfile({ immediateCloud: true });
    renderAvatarPicker();
    if (avatarUploadStatus) avatarUploadStatus.textContent = 'Reverted to VOLT icon';
  });

  // Google Sign-In & Cloud Sync Listeners
  btnGoogleSignIn?.addEventListener('click', async () => {
    audio.unlock();
    audio.playClick();
    btnGoogleSignIn.disabled = true;
    updateSyncUI('Opening Google Sign-In...');
    try {
      await net.signInWithGoogle();
    } catch (err) {
      updateSyncUI(err.message || 'Google Sign-In failed.', true);
      btnGoogleSignIn.disabled = false;
    }
  });

  btnGoogleSignOut?.addEventListener('click', async () => {
    audio.unlock();
    audio.playClick();
    clearTimeout(syncDebounceTimer);
    await net.signOutGoogle();
    authUser = null;
    syncUpdatedAt = 0;
    persistProfileState();
    updateSyncUI('Signed out. Local data kept on this device.');
  });

  btnQuickSync?.addEventListener('click', async () => {
    audio.unlock();
    audio.playClick();
    updateSyncUI('Syncing...');
    await pullCloudProfile({ quiet: false });
  });

  function closeSkinModal() {
    skinModal?.classList.add('hidden');
  }

  btnOpenSkins?.addEventListener('click', () => {
    audio.unlock();
    audio.playClick();
    syncEquippedSkinUI();
    renderSkinGrid();
    skinModal?.classList.remove('hidden');
  });

  btnCloseSkinModal?.addEventListener('click', () => {
    audio.unlock();
    audio.playClick();
    closeSkinModal();
  });

  btnDoneSkinModal?.addEventListener('click', () => {
    audio.unlock();
    audio.playClick();
    closeSkinModal();
  });

  skinModal?.addEventListener('click', (e) => {
    if (e.target === skinModal) closeSkinModal();
  });

  playerNameInput.addEventListener('input', () => saveProfile({ debounceCloud: true }));
  btnClearHistory?.addEventListener('click', () => {
    audio.unlock();
    audio.playClick();
    try {
      localStorage.removeItem(HISTORY_KEY);
    } catch (_) {}
    renderFightHistory();
    if (authUser) {
      pushCloudProfile({ quiet: true });
    }
  });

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
      opponentAvatar = normalizeAvatar(info.opponentAvatar);
      opponentSkin = normalizeSkin(info.opponentSkin);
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
    const availW = Math.max(240, rect.width - 12);
    const availH = Math.max(400, rect.height - 12);
    const idealH = availW / (ARENA.W / ARENA.H);
    const extraV = availH - idealH;

    // Move top/bottom player badges & chat launcher outside the rink when vertical space is available
    const hudOutside = extraV >= 56 && availH >= 486;
    stageWrap.classList.toggle('hud-outside', hudOutside);

    const hudReserve = hudOutside ? 88 : 0;
    renderer.resize(availW, Math.max(400, availH - hudReserve));
  }
  window.addEventListener('resize', handleResize);
  handleResize();
  loadProfile();
  renderFightHistory();
  window.addEventListener('pageshow', () => {
    if (btnGoogleSignIn) btnGoogleSignIn.disabled = false;
  });

  net.initAuthListener((event, session, errMsg) => {
    if (btnGoogleSignIn) btnGoogleSignIn.disabled = false;
    if (event === 'AUTH_ERROR') {
      updateSyncUI(errMsg || 'Google Sign-In error.', true);
      return;
    }
    const nextUser = session?.user || null;
    const userChanged = nextUser?.id !== authUser?.id;
    authUser = nextUser;
    if (authUser && (userChanged || event === 'SIGNED_IN' || event === 'INITIAL_SESSION')) {
      pullCloudProfile({ quiet: true });
    } else if (!authUser) {
      updateSyncUI();
    }
  });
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
                  <span class="inline-av">${getAvatarHtml(r.host_avatar)}</span>
                  <span>${escapeHtml(r.host_name)}</span>
                  <span class="room-item-code">#${escapeHtml(r.code)}</span>
                </div>
                <div class="room-item-meta">${Number(r.target_score) || 5} TO WIN • ${modeTxt}</div>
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
          saveProfile();
          try {
            net.joinRoom(code, localName, selectedAvatar, selectedSkin);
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
    quickChatWrap.classList.add('hidden');
    emoteBar.classList.add('hidden');
    btnToggleChat.classList.remove('active');
    resumeRow.classList.add('hidden');
    startAttractDemo();
  });

  // Start VS AI
  document.getElementById('btnStartAI').addEventListener('click', () => {
    audio.unlock();
    audio.playClick();
    net.disconnect();
    saveProfile();
    gameMode = 'ai';
    paused = false;
    matchRecorded = false;
    opponentName = `CPU (${aiDifficulty.toUpperCase()})`;
    opponentAvatar = 'mecha';
    renderer.setFlipPerspective(false);
    syncActiveMatchSkins();
    initMatchHUD(localName, selectedAvatar, opponentName, opponentAvatar, false);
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
    saveProfile();
    gameMode = 'local';
    paused = false;
    matchRecorded = false;
    opponentName = 'PLAYER 2';
    opponentAvatar = 'blaze';
    renderer.setFlipPerspective(false);
    syncActiveMatchSkins();
    initMatchHUD(localName, selectedAvatar, opponentName, opponentAvatar, false);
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
    saveProfile();
    try {
      net.createRoom(localName, selectedAvatar, () => ({
        theme: selectedTheme,
        targetScore: selectedScore,
        ruleset: selectedRules,
      }), selectedSkin);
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
    saveProfile();
    const code = joinRoomInput.value;
    try {
      net.joinRoom(code, localName, selectedAvatar, selectedSkin);
    } catch (err) {
      joinStatus.classList.remove('hidden');
      joinStatusText.textContent = err.message;
    }
  });

  joinRoomInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') btnJoinRoom.click();
  });

  // Right-Side Quick Chat Launcher, Emoji Picker & Custom Text Chat
  quickChatWrap.addEventListener('pointerdown', (e) => e.stopPropagation());

  function sendBattleChat(rawText) {
    const clean = String(rawText || '').trim().slice(0, 40);
    if (!clean) return;
    audio.unlock();
    audio.playClick();
    if (gameMode.startsWith('online')) {
      net.send({ type: 'emote', text: clean, from: localName, avatar: selectedAvatar });
    }
    showEmoteToast(clean, { sender: localName, avatar: selectedAvatar, isOpponent: false });
    emoteBar.classList.add('hidden');
    btnToggleChat.classList.remove('active');
    chatInput.blur();
  }

  btnToggleChat.addEventListener('click', () => {
    audio.unlock();
    audio.playClick();
    const isHidden = emoteBar.classList.toggle('hidden');
    btnToggleChat.classList.toggle('active', !isHidden);
  });

  document.querySelectorAll('.emote-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      sendBattleChat(btn.dataset.emote);
    });
  });

  document.querySelectorAll('.emoji-pick-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      audio.unlock();
      audio.playClick();
      const emoji = btn.dataset.emoji || '';
      if ((chatInput.value + emoji).length <= 40) {
        chatInput.value += emoji;
      }
      chatInput.focus();
    });
  });

  btnSendChat.addEventListener('click', () => {
    const val = chatInput.value;
    if (!val.trim()) return;
    chatInput.value = '';
    sendBattleChat(val);
  });

  chatInput.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') {
      e.preventDefault();
      btnSendChat.click();
    } else if (e.key === 'Escape') {
      emoteBar.classList.add('hidden');
      btnToggleChat.classList.remove('active');
      chatInput.blur();
    }
  });

  // Victory Rematch & Back to Menu
  btnRematch.addEventListener('click', () => {
    audio.unlock();
    audio.playClick();
    if (gameMode === 'ai' || gameMode === 'local') {
      matchRecorded = false;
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
    matchRecorded = false;
    localRematchWanted = false;
    remoteRematchWanted = false;
    renderer.setFlipPerspective(false);
    syncActiveMatchSkins();
    initMatchHUD(`${localName} (YOU)`, selectedAvatar, opponentName, opponentAvatar, true, localName, opponentName);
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
    matchRecorded = false;
    localRematchWanted = false;
    remoteRematchWanted = false;
    netTarget.valid = false;
    renderer.setFlipPerspective(true);
    syncActiveMatchSkins();
    initMatchHUD(`${localName} (YOU)`, selectedAvatar, opponentName, opponentAvatar, true, opponentName, localName);
    sim.resetMatch(selectedScore, selectedRules);
    sim.phase = 'countdown';
    renderer.clearEffects();
    lastCountdownShown = -1;
    menuModal.classList.add('hidden');
    victoryModal.classList.add('hidden');
  }

  function initMatchHUD(botLabel, botAv, topLabel, topAv, isOnline, goalP1 = botLabel, goalP2 = topLabel) {
    botNameTag.textContent = botLabel;
    topNameTag.textContent = topLabel;
    setAvatarElement(botAvatarBadge, botAv);
    setAvatarElement(topAvatarBadge, topAv);
    p1GoalLabel = goalP1;
    p2GoalLabel = goalP2;
    targetScoreLabel.textContent = `${selectedScore} TO WIN`;
    quickChatWrap.classList.remove('hidden');
    emoteBar.classList.add('hidden');
    btnToggleChat.classList.remove('active');
    if (isOnline) {
      netBadge.classList.remove('hidden');
    } else {
      netBadge.classList.add('hidden');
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
      showEmoteToast(msg.text || '', {
        sender: msg.from || opponentName || 'OPPONENT',
        avatar: msg.avatar || opponentAvatar,
        isOpponent: true,
      });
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
    if (document.activeElement && document.activeElement.tagName === 'INPUT') {
      return;
    }
    keys.add(e.code);
    if (e.code === 'Escape') {
      if (skinModal && !skinModal.classList.contains('hidden')) {
        closeSkinModal();
        return;
      }
      if (avatarModal && !avatarModal.classList.contains('hidden')) {
        closeAvatarModal();
        return;
      }
      if (gameMode !== 'none') btnMenu.click();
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

  function showBanner(sub, main, duration = 0.85, encourageText = '', isScoreFlash = false) {
    bannerSub.textContent = sub;
    bannerMain.textContent = main;
    bannerMain.classList.toggle('score-flash', isScoreFlash);
    if (encourageText) {
      bannerEncourage.textContent = encourageText;
      bannerEncourage.classList.remove('hidden');
    } else {
      bannerEncourage.classList.add('hidden');
    }
    centerBanner.classList.remove('hidden');
    bannerMain.style.animation = 'none';
    void bannerMain.offsetWidth;
    bannerMain.style.animation = '';
    bannerTimer = duration;
  }

  function getMatchPointEncouragement() {
    const last = sim.targetScore - 1;
    if (last <= 0) return '';
    const isGuest = gameMode === 'online_guest';
    const myScore = isGuest ? sim.score2 : sim.score1;
    const oppScore = isGuest ? sim.score1 : sim.score2;

    if (gameMode === 'local') {
      if (sim.score1 === last && sim.score2 === last) {
        return '⚡ FINAL POINT! NEXT GOAL WINS!';
      }
      if (sim.score1 === last || sim.score2 === last) {
        const leader = sim.score1 === last ? localName : opponentName;
        return `🔥 MATCH POINT! ${leader} NEEDS ONE MORE!`;
      }
      return '';
    }

    if (myScore === last && oppScore === last) {
      return '⚡ SUDDEN DEATH! NEXT GOAL WINS IT ALL!';
    }
    if (myScore === last) {
      return '🔥 MATCH POINT! ONE MORE TO VICTORY!';
    }
    if (oppScore === last) {
      return '💪 MATCH POINT! HOLD STRONG & COME BACK!';
    }
    return '';
  }

  function showEmoteToast(text, opts = {}) {
    const sender = opts.sender || 'SYSTEM';
    const avHtml = opts.avatar ? getAvatarHtml(opts.avatar) : '💬';
    const isOpp = Boolean(opts.isOpponent);

    emoteToast.classList.toggle('from-opp', isOpp);
    emoteToast.innerHTML = `
      <span class="toast-av">${avHtml}</span>
      <span class="toast-body">
        <span class="toast-sender">${escapeHtml(sender)}</span>
        <span class="toast-msg">${escapeHtml(text)}</span>
      </span>
    `;
    emoteToast.classList.remove('hidden');
    emoteToast.style.animation = 'none';
    void emoteToast.offsetWidth;
    emoteToast.style.animation = '';
    emoteTimer = 3.0;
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
        const scorerName = ev.scorer === 1 ? p1GoalLabel : p2GoalLabel;
        const isGuest = gameMode === 'online_guest';
        const botScore = isGuest ? sim.score2 : sim.score1;
        const topScore = isGuest ? sim.score1 : sim.score2;
        const encourage = getMatchPointEncouragement();
        showBanner(`GOAL! ${scorerName} SCORES!`, `${botScore} - ${topScore}`, 1.65, encourage, true);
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

    if (!matchRecorded) {
      matchRecorded = true;
      const modeTag = gameMode.startsWith('online') ? 'ONLINE' : gameMode === 'local' ? 'LOCAL' : 'VS AI';
      recordFight({
        ts: Date.now(),
        mode: modeTag,
        ruleset: selectedRules,
        myName: localName,
        myAvatar: selectedAvatar,
        oppName: opponentName,
        oppAvatar: opponentAvatar,
        myScore: gameMode === 'local' ? sim.score1 : myScore,
        oppScore: gameMode === 'local' ? sim.score2 : oppScore,
        won: gameMode === 'local' ? winnerNum === 1 : won,
        topSpeed: sim.stats.topSpeed,
      });

      const unlockedNow = gameMode === 'ai' && won ? evaluateAiAchievements(oppScore) : [];
      if (victoryUnlocks) {
        if (unlockedNow.length > 0) {
          const p1Color = (THEMES[selectedTheme] && THEMES[selectedTheme].p1) || '#00f3ff';
          const initial = (localName || 'S').trim()[0] || 'S';
          victoryUnlocks.innerHTML =
            `<div class="victory-unlock-head">🏆 ${unlockedNow.length > 1 ? 'NEW STRIKER SKINS UNLOCKED!' : 'NEW STRIKER SKIN UNLOCKED!'}</div>` +
            unlockedNow
              .map((skinId) => {
                const skin = STRIKER_SKINS[skinId];
                const isEq = selectedSkin === skinId;
                return `
                  <div class="victory-unlock-row">
                    <div class="victory-unlock-info">
                      <canvas data-unlock-skin="${skinId}" width="42" height="42"></canvas>
                      <div>
                        <strong>${escapeHtml(skin.name)}</strong>
                        <span>${escapeHtml(skin.requirement)}</span>
                      </div>
                    </div>
                    <button type="button" class="neon-btn small primary victory-equip-btn" data-equip-skin="${skinId}">${isEq ? 'EQUIPPED' : 'EQUIP'}</button>
                  </div>
                `;
              })
              .join('');
          victoryUnlocks.querySelectorAll('canvas[data-unlock-skin]').forEach((cv) => {
            renderer.drawSkinPreview(cv, cv.dataset.unlockSkin, p1Color, initial);
          });
          victoryUnlocks.querySelectorAll('.victory-equip-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
              audio.unlock();
              audio.playClick();
              selectedSkin = btn.dataset.equipSkin;
              persistProfileState();
              syncEquippedSkinUI();
              victoryUnlocks.querySelectorAll('.victory-equip-btn').forEach((other) => {
                other.textContent = other === btn ? 'EQUIPPED ✓' : 'EQUIP';
              });
            });
          });
          victoryUnlocks.classList.remove('hidden');
        } else {
          victoryUnlocks.classList.add('hidden');
          victoryUnlocks.innerHTML = '';
        }
      }
    }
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
        const encourage = getMatchPointEncouragement();
        showBanner('FACEOFF IN', String(val), 0.72, encourage, false);
      }
    } else if (sim.phase === 'playing' && lastCountdownShown !== 0) {
      lastCountdownShown = 0;
      audio.playCountdown(true);
      const encourage = getMatchPointEncouragement();
      showBanner('HIGH VOLTAGE', 'STRIKE!', 0.65, encourage, false);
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
    }

    renderer.updateVFX(rawDt, sim);
    renderer.render(sim, now / 1000);
  }

  requestAnimationFrame(loop);
})();
