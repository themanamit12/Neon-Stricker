// Serverless WebRTC Online PvP Manager using PeerJS
// Host = Player 1 (Authoritative Physics), Guest = Player 2 (Mirrored Perspective)

const ROOM_PREFIX = 'neon-striker-pvp-';
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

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
    this.txSeq = 0;
    this.rxSeq = 0;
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

  createRoom(playerName, matchConfig) {
    this.disconnect();
    this._ensurePeerJS();

    this.role = 'host';
    this.roomCode = this._generateCode(6);
    const peerId = ROOM_PREFIX + this.roomCode;

    this._emitStatus('Connecting to signaling server...');

    this.peer = new window.Peer(peerId, {
      debug: 1,
      config: this._iceConfig(),
    });

    this.peer.on('open', () => {
      this._emitStatus('Waiting for challenger to join...');
      this.callbacks.onRoomCreated?.(this.roomCode);
    });

    this.peer.on('connection', (conn) => {
      if (this.conn && this.conn.open) {
        conn.close();
        return;
      }
      this._setupConnection(conn, playerName, matchConfig);
    });

    this.peer.on('error', (err) => {
      if (err.type === 'unavailable-id') {
        // Collision on random code; retry automatically
        this.createRoom(playerName, matchConfig);
        return;
      }
      this.callbacks.onError?.(this._formatPeerError(err));
    });

    return this.roomCode;
  }

  joinRoom(code, playerName) {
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
      this._setupConnection(conn, playerName, null, timeout);
    });

    this.peer.on('error', (err) => {
      clearTimeout(timeout);
      this.callbacks.onError?.(this._formatPeerError(err));
    });
  }

  _setupConnection(conn, playerName, matchConfig, connectTimeout = null) {
    this.conn = conn;

    conn.on('open', () => {
      if (connectTimeout) clearTimeout(connectTimeout);
      this.connected = true;
      this.txSeq = 0;
      this.rxSeq = 0;
      this._startPingLoop();

      if (this.role === 'guest') {
        this.send({ type: 'hello', name: playerName });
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
          theme: cfg.theme,
          targetScore: cfg.targetScore,
          ruleset: cfg.ruleset,
        });
        this.callbacks.onPeerReady?.({ opponentName: msg.name || 'CHALLENGER' });
        return;
      }
      if (msg.type === 'welcome' && this.role === 'guest') {
        this.callbacks.onPeerReady?.({
          opponentName: msg.name || 'HOST',
          theme: msg.theme,
          targetScore: msg.targetScore,
          ruleset: msg.ruleset,
        });
        return;
      }

      if (msg.type === 'state' || msg.type === 'input') {
        if (typeof msg.seq === 'number') {
          if (msg.seq <= this.rxSeq) return; // Drop out-of-order stale UDP-like packet
          this.rxSeq = msg.seq;
        }
      }
      this.callbacks.onMessage?.(msg);
    });

    conn.on('close', () => {
      if (this.connected) {
        this.connected = false;
        this._stopPingLoop();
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
      } catch (_) {
        // Ignore transient send errors on closing channels
      }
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
        return 'Room not found. Check the code and ensure host is waiting.';
      case 'network':
      case 'server-error':
        return 'Signaling server unreachable. Check your internet connection.';
      case 'browser-incompatible':
        return 'WebRTC is not supported in this browser.';
      default:
        return err?.message || 'Connection error.';
    }
  }

  disconnect() {
    this._stopPingLoop();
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
