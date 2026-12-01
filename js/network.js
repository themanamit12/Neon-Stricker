// Serverless WebRTC Online PvP Manager (PeerJS) + Supabase Public Room Directory
// Host = Player 1 (Authoritative Physics), Guest = Player 2 (Mirrored Perspective)

const ROOM_PREFIX = 'neon-striker-pvp-';
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const SUPABASE_URL = 'https://oxlfajmrshcjlizcaajn.supabase.co';
const SUPABASE_KEY = 'sb_publishable_wudAh3Ap8aCmCMxqN9wenw_KnzeFm4z';
const ROOM_TABLE_ENDPOINT = `${SUPABASE_URL}/rest/v1/neon_striker_rooms`;

class NeonNetwork {
  constructor(callbacks = {}) {
    this.callbacks = callbacks;
    this.peer = null;
    this.conn = null;
    this.role = null; // 'host' | 'guest' | null
    this.roomCode = '';
    this.connected = false;
    this.pingMs = 0;
    this.pingInterval = null;
    this.heartbeatInterval = null;
    this.txSeq = 0;
    this.rxSeq = 0;
    this._sb = null;
  }

  _getSupabase() {
    if (this._sb) return this._sb;
    if (typeof window.supabase !== 'undefined' && typeof window.supabase.createClient === 'function') {
      this._sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: {
          flowType: 'pkce',
          detectSessionInUrl: true,
          persistSession: true,
          autoRefreshToken: true,
        },
      });
    }
    return this._sb;
  }

  async initAuthListener(onAuthChange) {
    const sb = this._getSupabase();
    if (!sb) return null;

    sb.auth.onAuthStateChange((event, session) => {
      onAuthChange?.(event, session);
    });

    const { data, error } = await sb.auth.getSession();
    const params = new URLSearchParams(window.location.search);
    if (params.has('code') || params.has('error') || params.has('error_description')) {
      const errMsg = params.get('error_description') || params.get('error');
      const cleanUrl = new URL(window.location.href);
      cleanUrl.searchParams.delete('code');
      cleanUrl.searchParams.delete('state');
      cleanUrl.searchParams.delete('error');
      cleanUrl.searchParams.delete('error_description');
      window.history.replaceState({}, '', cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);
      if (errMsg) {
        onAuthChange?.('AUTH_ERROR', null, errMsg);
      }
    }
    if (error) {
      onAuthChange?.('AUTH_ERROR', null, error.message);
      return null;
    }
    return data?.session || null;
  }

  async signInWithGoogle() {
    const sb = this._getSupabase();
    if (!sb) {
      throw new Error('Auth SDK failed to load. Check internet connection.');
    }
    const redirectTo = window.location.origin + window.location.pathname;
    const { error } = await sb.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo },
    });
    if (error) throw error;
  }

  async signOutGoogle() {
    const sb = this._getSupabase();
    if (!sb) return;
    await sb.auth.signOut();
  }

  async fetchCloudProfile(userId) {
    const sb = this._getSupabase();
    if (!sb || !userId) return null;
    const { data, error } = await sb
      .from('neon_striker_profiles')
      .select('user_id, nickname, avatar, history, updated_at')
      .eq('user_id', userId)
      .maybeSingle();
    if (error) throw new Error(error.message || 'Unable to load cloud profile');
    return data || null;
  }

  async upsertCloudProfile({ userId, nickname, avatar, history }) {
    const sb = this._getSupabase();
    if (!sb || !userId) return null;
    const payload = {
      user_id: userId,
      nickname: (nickname || 'STRIKER').slice(0, 16),
      avatar: avatar || 'volt',
      history: Array.isArray(history) ? history.slice(0, 30) : [],
      updated_at: new Date().toISOString(),
    };
    const { data, error } = await sb
      .from('neon_striker_profiles')
      .upsert(payload, { onConflict: 'user_id' })
      .select('user_id, nickname, avatar, history, updated_at')
      .single();
    if (error) throw new Error(error.message || 'Unable to save cloud profile');
    return data || null;
  }

  _supabaseHeaders(extra = {}) {
    return {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      'Content-Type': 'application/json',
      ...extra,
    };
  }

  async listOpenRooms() {
    const cutoff = new Date(Date.now() - 95 * 1000).toISOString();
    const url =
      `${ROOM_TABLE_ENDPOINT}?select=code,host_name,host_avatar,theme,target_score,ruleset,updated_at` +
      `&status=eq.waiting&updated_at=gt.${encodeURIComponent(cutoff)}` +
      `&order=updated_at.desc&limit=15`;

    const res = await fetch(url, {
      method: 'GET',
      headers: this._supabaseHeaders(),
    });
    if (!res.ok) throw new Error('Could not fetch room list');
    return res.json();
  }

  async _publishRoom(code, hostName, hostAvatar, matchConfig) {
    const cfg = typeof matchConfig === 'function' ? matchConfig() : matchConfig || {};
    try {
      await fetch(ROOM_TABLE_ENDPOINT, {
        method: 'POST',
        headers: this._supabaseHeaders({ Prefer: 'resolution=merge-duplicates' }),
        body: JSON.stringify({
          code,
          host_name: (hostName || 'HOST').slice(0, 16),
          host_avatar: hostAvatar || 'volt',
          theme: cfg.theme || 'cyber',
          target_score: cfg.targetScore || 5,
          ruleset: cfg.ruleset || 'classic',
          status: 'waiting',
          updated_at: new Date().toISOString(),
        }),
      });
    } catch (_) {
      // Room still works via manual code even if directory network fails
    }
  }

  async _updateRoomStatus(code, status, keepalive = false) {
    if (!code) return;
    try {
      await fetch(`${ROOM_TABLE_ENDPOINT}?code=eq.${encodeURIComponent(code)}`, {
        method: 'PATCH',
        keepalive,
        headers: this._supabaseHeaders(),
        body: JSON.stringify({
          status,
          updated_at: new Date().toISOString(),
        }),
      });
    } catch (_) {}
  }

  _startHeartbeat(code) {
    this._stopHeartbeat();
    this.heartbeatInterval = setInterval(() => {
      if (this.role === 'host' && this.roomCode === code && !this.connected) {
        this._updateRoomStatus(code, 'waiting');
      }
    }, 20000);
  }

  _stopHeartbeat() {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
  }

  _generateCode(len = 6) {
    let out = '';
    for (let i = 0; i < len; i++) {
      out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    }
    return out;
  }

  _iceConfig() {
    return {
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
        { urls: 'stun:stun.cloudflare.com:3478' },
      ],
    };
  }

  _ensurePeerJS() {
    if (typeof window.Peer === 'undefined') {
      throw new Error('PeerJS library failed to load. Check internet connection.');
    }
  }

  createRoom(playerName, playerAvatar, matchConfig, playerSkin = 'volt') {
    this.disconnect();
    this._ensurePeerJS();

    this.role = 'host';
    this.roomCode = this._generateCode(6);
    const code = this.roomCode;
    const peerId = ROOM_PREFIX + code;

    this._emitStatus('Connecting to signaling server...');

    this.peer = new window.Peer(peerId, {
      debug: 1,
      config: this._iceConfig(),
    });

    this.peer.on('open', () => {
      this._emitStatus('Waiting for challenger to join...');
      this._publishRoom(code, playerName, playerAvatar, matchConfig).then(() => {
        this.callbacks.onDirectoryUpdated?.();
      });
      this._startHeartbeat(code);
      this.callbacks.onRoomCreated?.(code);
    });

    this.peer.on('connection', (conn) => {
      if (this.conn && this.conn.open) {
        conn.close();
        return;
      }
      this._setupConnection(conn, playerName, playerAvatar, matchConfig, null, playerSkin);
    });

    this.peer.on('error', (err) => {
      if (err.type === 'unavailable-id') {
        this.createRoom(playerName, playerAvatar, matchConfig, playerSkin);
        return;
      }
      this.callbacks.onError?.(this._formatPeerError(err));
    });

    return code;
  }

  joinRoom(code, playerName, playerAvatar, playerSkin = 'volt') {
    this.disconnect();
    this._ensurePeerJS();

    const cleanCode = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleanCode.length < 4) {
      this.callbacks.onError?.('Enter a valid 6-character room code.');
      return;
    }

    this.role = 'guest';
    this.roomCode = cleanCode;
    this._emitStatus(`Connecting to room ${cleanCode}...`);

    this.peer = new window.Peer(undefined, {
      debug: 1,
      config: this._iceConfig(),
    });

    const timeout = setTimeout(() => {
      if (!this.connected) {
        this.callbacks.onError?.('Connection timed out. Verify the room code or network.');
        this.disconnect();
      }
    }, 15000);

    this.peer.on('open', () => {
      const targetId = ROOM_PREFIX + cleanCode;
      const conn = this.peer.connect(targetId, {
        reliable: false,
        serialization: 'json',
      });
      this._setupConnection(conn, playerName, playerAvatar, null, timeout, playerSkin);
    });

    this.peer.on('error', (err) => {
      clearTimeout(timeout);
      this.callbacks.onError?.(this._formatPeerError(err));
    });
  }

  _setupConnection(conn, playerName, playerAvatar, matchConfig, connectTimeout = null, playerSkin = 'volt') {
    this.conn = conn;

    conn.on('open', () => {
      if (connectTimeout) clearTimeout(connectTimeout);
      this.connected = true;
      this.txSeq = 0;
      this.rxSeq = 0;
      this._startPingLoop();

      if (this.role === 'host') {
        this._stopHeartbeat();
        this._updateRoomStatus(this.roomCode, 'playing');
      } else if (this.role === 'guest') {
        this.send({
          type: 'hello',
          name: playerName,
          avatar: playerAvatar || 'volt',
          skin: playerSkin || 'volt',
        });
      }
      this._emitStatus('P2P Link Established!');
    });

    conn.on('data', (msg) => {
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'ping') {
        this.send({ type: 'pong', t: msg.t });
        return;
      }
      if (msg.type === 'pong') {
        this.pingMs = Math.max(1, Math.round(performance.now() - msg.t));
        this.callbacks.onPing?.(this.pingMs);
        return;
      }
      if (msg.type === 'hello' && this.role === 'host') {
        const cfg = typeof matchConfig === 'function' ? matchConfig() : matchConfig;
        this.send({
          type: 'welcome',
          name: playerName,
          avatar: playerAvatar || 'volt',
          skin: playerSkin || 'volt',
          theme: cfg.theme,
          targetScore: cfg.targetScore,
          ruleset: cfg.ruleset,
        });
        this.callbacks.onPeerReady?.({
          opponentName: msg.name || 'CHALLENGER',
          opponentAvatar: msg.avatar || 'volt',
          opponentSkin: msg.skin || 'volt',
        });
        return;
      }
      if (msg.type === 'welcome' && this.role === 'guest') {
        this.callbacks.onPeerReady?.({
          opponentName: msg.name || 'HOST',
          opponentAvatar: msg.avatar || 'volt',
          opponentSkin: msg.skin || 'volt',
          theme: msg.theme,
          targetScore: msg.targetScore,
          ruleset: msg.ruleset,
        });
        return;
      }

      if (msg.type === 'state' || msg.type === 'input') {
        if (typeof msg.seq === 'number') {
          if (msg.seq <= this.rxSeq) return;
          this.rxSeq = msg.seq;
        }
      }
      this.callbacks.onMessage?.(msg);
    });

    conn.on('close', () => {
      if (this.connected) {
        this.connected = false;
        this._stopPingLoop();
        if (this.role === 'host' && this.roomCode) {
          this._updateRoomStatus(this.roomCode, 'closed');
        }
        this.callbacks.onDisconnect?.('Opponent disconnected.');
      }
    });

    conn.on('error', (err) => {
      this.callbacks.onError?.(err?.message || 'DataChannel error.');
    });
  }

  send(payload) {
    if (this.conn && this.conn.open) {
      try {
        this.conn.send(payload);
      } catch (_) {}
    }
  }

  sendInput(x, y) {
    this.txSeq++;
    this.send({
      type: 'input',
      seq: this.txSeq,
      x: Math.round(x * 10) / 10,
      y: Math.round(y * 10) / 10,
    });
  }

  sendState(sim, events) {
    this.txSeq++;
    this.send({
      type: 'state',
      seq: this.txSeq,
      px: Math.round(sim.puck.x * 10) / 10,
      py: Math.round(sim.puck.y * 10) / 10,
      pvx: Math.round(sim.puck.vx),
      pvy: Math.round(sim.puck.vy),
      hy: sim.puck.isHyper ? 1 : 0,
      p1x: Math.round(sim.p1.x * 10) / 10,
      p1y: Math.round(sim.p1.y * 10) / 10,
      p2x: Math.round(sim.p2.x * 10) / 10,
      p2y: Math.round(sim.p2.y * 10) / 10,
      s1: sim.score1,
      s2: sim.score2,
      ph: sim.phase,
      cd: sim.countdownVal,
      w: sim.winner,
      orb: sim.powerOrb
        ? {
            x: Math.round(sim.powerOrb.x),
            y: Math.round(sim.powerOrb.y),
            r: sim.powerOrb.r,
            type: sim.powerOrb.type,
            label: sim.powerOrb.label,
            color: sim.powerOrb.color,
          }
        : null,
      fx: {
        g1: sim.effects[1].giant,
        s1: sim.effects[1].shield,
        g2: sim.effects[2].giant,
        s2: sim.effects[2].shield,
        tb: sim.effects.turboPuck,
      },
      st: sim.stats,
      ev: events && events.length ? events : undefined,
    });
  }

  _startPingLoop() {
    this._stopPingLoop();
    this.pingInterval = setInterval(() => {
      if (this.connected) {
        this.send({ type: 'ping', t: performance.now() });
      }
    }, 1500);
  }

  _stopPingLoop() {
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
  }

  _emitStatus(text) {
    this.callbacks.onStatus?.(text);
  }

  _formatPeerError(err) {
    switch (err?.type) {
      case 'peer-unavailable':
        return 'Room not found or host left.';
      case 'network':
      case 'server-error':
        return 'Signaling server unreachable. Check your internet connection.';
      case 'browser-incompatible':
        return 'WebRTC is not supported in this browser.';
      default:
        return err?.message || 'Connection error.';
    }
  }

  closeHostedRoomBeacon() {
    if (this.role === 'host' && this.roomCode) {
      this._updateRoomStatus(this.roomCode, 'closed', true);
    }
  }

  disconnect() {
    this._stopPingLoop();
    this._stopHeartbeat();
    if (this.role === 'host' && this.roomCode) {
      this._updateRoomStatus(this.roomCode, 'closed');
    }
    this.connected = false;
    this.role = null;
    this.roomCode = '';
    this.pingMs = 0;
    if (this.conn) {
      try { this.conn.close(); } catch (_) {}
      this.conn = null;
    }
    if (this.peer) {
      try { this.peer.destroy(); } catch (_) {}
      this.peer = null;
    }
  }
}

window.NeonNetwork = NeonNetwork;
