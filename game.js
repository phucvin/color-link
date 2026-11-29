/* ==========================================================================
   Color Link — Game Engine, Non-Crossing 6-Cell Solver, Proof Drawing & P2P
   The Devil's Plan: Dead Again (Season 3 Finale Round 2)
   14 Colors (A–N) | Opening 1 Stone, Then 2 Different Colors | Impossible!
   ========================================================================== */

(() => {
  "use strict";

  const STORAGE_KEY = "dp_color_link_stats_v1";
  const DIRS = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];

  // 14 high-contrast colors (A–N), 2 stones each = 28 stones total
  const COLORS = [
    { id: "A", hex: "#f87171", name: "Crimson" },
    { id: "B", hex: "#60a5fa", name: "Azure" },
    { id: "C", hex: "#34d399", name: "Emerald" },
    { id: "D", hex: "#fbbf24", name: "Amber" },
    { id: "E", hex: "#a78bfa", name: "Violet" },
    { id: "F", hex: "#f472b6", name: "Rose" },
    { id: "G", hex: "#22d3ee", name: "Cyan" },
    { id: "H", hex: "#a3e635", name: "Lime" },
    { id: "I", hex: "#fb923c", name: "Tangerine" },
    { id: "J", hex: "#2dd4bf", name: "Teal" },
    { id: "K", hex: "#818cf8", name: "Indigo" },
    { id: "L", hex: "#fde047", name: "Canary" },
    { id: "M", hex: "#e879f9", name: "Fuchsia" },
    { id: "N", hex: "#e2e8f0", name: "Pearl" },
  ];
  const COLOR_MAP = Object.fromEntries(COLORS.map((c) => [c.id, c]));

  const PATTERN_LABELS = {
    open: "Open",
    cutout: "Cutout",
    ring: "Island",
    random: "Random Holes",
    custom: "Custom Holes",
  };

  // Persistent stats
  const defaultStats = {
    pieces: 10,
    p1Wins: 0,
    p2Wins: 0,
    soundOn: true,
  };

  function loadStats() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...defaultStats };
      return { ...defaultStats, ...JSON.parse(raw) };
    } catch {
      return { ...defaultStats };
    }
  }

  function saveStats() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
    } catch {
      // ignore storage errors
    }
  }

  const stats = loadStats();

  // Game & P2P State
  const state = {
    mode: "ai", // "ai" | "local" | "online"
    aiDifficulty: "medium", // "easy" | "medium" | "hard"
    boardSize: 7, // 7 | 8 | 9
    boardPattern: "open", // "open" | "cutout" | "ring" | "random" | "custom"
    randomHoleCount: 8,
    customHoles: [], // [[r, c], ...]
    editingHoles: false,
    minPathLen: 6,
    matchFormat: 1, // 1 | 3
    proofTimerSeconds: 180, // 0 | 180 | 300

    size: 7,
    roundNumber: 1,
    roundFirstPlayer: 1,
    roundScores: { 1: 0, 2: 0 },

    // board[r][c] = null | { blocked: true } | { color: "A", fixed?: true }
    board: [],
    currentPlayer: 1,
    turnNumber: 1, // 1 = opening 1 stone; >=2 = 2 different colors
    phase: "placing", // "placing" | "proof" | "round_over" | "match_over"
    winner: null,
    winReason: "",

    // Placement turn state
    selectedColor: "A",
    pendingPlacements: [], // [{ r, c, color }]
    lastTurnPlacements: [], // [{ r, c, color }]
    lastMover: null,

    // Private Draft Mode (local visualization only, never synced)
    draftMode: false,
    draftVisible: true,
    draftPaths: {}, // { [colorId]: [{ r, c }, ...] }

    // Proof phase state
    challenger: null,
    defender: null,
    proofPaths: {}, // { [colorId]: [{ r, c }, ...] }
    drawingColor: null,
    isPointerDown: false,
    proofRemaining: 0,
    proofIntervalId: null,
    aiThinking: false,

    // History & Replay
    history: [],
    moveLog: [],
    replayActive: false,
    replayIndex: 0,
    replayTimerId: null,

    // Online P2P
    puterUser: null,
    peerServer: null,
    peerConn: null,
    onlineRole: null, // "host" | "guest" | null
    myOnlinePlayer: null, // 1 | 2 | null
    onlineConnected: false,
    inviteCode: "",
    onlineNames: { 1: "Red (Host)", 2: "Blue (Guest)" },
  };

  // DOM References
  const $ = (id) => document.getElementById(id);
  const dom = {
    piecesCount: $("pieces-count"),
    btnAuth: $("btn-auth"),
    btnSound: $("btn-sound"),
    btnRules: $("btn-rules"),

    turnDot: $("turn-dot"),
    statusText: $("status-text"),
    roundBadge: $("round-badge"),
    turnCounter: $("turn-counter"),
    ruleBadge: $("rule-badge"),
    timerBadge: $("timer-badge"),
    connBadge: $("conn-badge"),

    draftBanner: $("draft-banner"),
    btnDraftClear: $("btn-draft-clear"),
    btnDraftDone: $("btn-draft-done"),
    holeBanner: $("hole-banner"),
    btnHolesClear: $("btn-holes-clear"),
    btnHolesRandom: $("btn-holes-random"),
    btnHolesDone: $("btn-holes-done"),

    proofBanner: $("proof-banner"),
    proofBannerTitle: $("proof-banner-title"),
    proofBannerSub: $("proof-banner-sub"),
    btnProofImportDraft: $("btn-proof-import-draft"),
    btnProofClear: $("btn-proof-clear"),
    btnProofConcede: $("btn-proof-concede"),
    btnProofSubmit: $("btn-proof-submit"),

    paletteBar: $("palette-bar"),
    paletteTitle: $("palette-title"),
    paletteMeta: $("palette-meta"),
    paletteGrid: $("palette-grid"),

    boardCanvasWrap: $("board-canvas-wrap"),
    boardGrid: $("board-grid"),
    pathSvg: $("path-svg"),

    btnNewGame: $("btn-new-game"),
    btnDraftToggle: $("btn-draft-toggle"),
    btnDraftEye: $("btn-draft-eye"),
    btnUndoPending: $("btn-undo-pending"),
    btnConfirmTurn: $("btn-confirm-turn"),
    btnCallImpossible: $("btn-call-impossible"),
    btnNextRound: $("btn-next-round"),
    btnRematch: $("btn-rematch"),

    replayBar: $("replay-bar"),
    replayStep: $("replay-step"),
    replaySlider: $("replay-slider"),
    btnRepStart: $("btn-rep-start"),
    btnRepPrev: $("btn-rep-prev"),
    btnRepPlay: $("btn-rep-play"),
    btnRepNext: $("btn-rep-next"),
    btnRepEnd: $("btn-rep-end"),

    seriesTag: $("series-tag"),
    scoreP1Label: $("score-p1-label"),
    scoreP2Label: $("score-p2-label"),
    scoreP1Val: $("score-p1-val"),
    scoreP2Val: $("score-p2-val"),
    scoreP1Sub: $("score-p1-sub"),
    scoreP2Sub: $("score-p2-sub"),
    roundPips: $("round-pips"),
    seriesScoreText: $("series-score-text"),

    proofChecklistPanel: $("proof-checklist-panel"),
    proofProgressTag: $("proof-progress-tag"),
    proofList: $("proof-list"),

    segMode: $("seg-mode"),
    groupAiDiff: $("group-ai-diff"),
    segAi: $("seg-ai"),
    segBoard: $("seg-board"),
    segPattern: $("seg-pattern"),
    holeSubControls: $("hole-sub-controls"),
    randomHoleRow: $("random-hole-row"),
    holeCountVal: $("hole-count-val"),
    inputHoleCount: $("input-hole-count"),
    btnRerollHoles: $("btn-reroll-holes"),
    btnEditHoles: $("btn-edit-holes"),
    segMinlen: $("seg-minlen"),
    segFormat: $("seg-format"),
    segProofTimer: $("seg-proof-timer"),

    p2pPanel: $("p2p-panel"),
    p2pIdleView: $("p2p-idle-view"),
    p2pActiveView: $("p2p-active-view"),
    btnP2pHost: $("btn-p2p-host"),
    inputInviteCode: $("input-invite-code"),
    btnP2pJoin: $("btn-p2p-join"),
    inviteBox: $("invite-box"),
    inviteCodeDisplay: $("invite-code-display"),
    btnCopyCode: $("btn-copy-code"),
    btnCopyLink: $("btn-copy-link"),
    p2pRoleLabel: $("p2p-role-label"),
    btnP2pLeave: $("btn-p2p-leave"),
    chatMessages: $("chat-messages"),
    chatForm: $("chat-form"),
    chatInput: $("chat-input"),

    logCount: $("log-count"),
    moveLog: $("move-log"),

    rulesModal: $("rules-modal"),
    btnCloseRules: $("btn-close-rules"),
    toastContainer: $("toast-container"),
  };

  // =========================================================================
  // Audio (Web Audio API)
  // =========================================================================
  let audioCtx = null;
  function getAudioCtx() {
    if (!audioCtx && (window.AudioContext || window.webkitAudioContext)) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playTone(freq, duration = 0.1, type = "triangle", volume = 0.11) {
    if (!stats.soundOn) return;
    const ctx = getAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playPlaceSound() {
    playTone(460, 0.08, "triangle", 0.1);
  }

  function playChallengeSound() {
    playTone(280, 0.14, "sawtooth", 0.11);
    setTimeout(() => playTone(210, 0.22, "sawtooth", 0.11), 110);
  }

  function playWinSound(isVictory) {
    const notes = isVictory ? [392, 493.88, 587.33, 783.99] : [329.63, 293.66, 246.94];
    notes.forEach((f, idx) => setTimeout(() => playTone(f, 0.28, "sine", 0.12), idx * 105));
  }

  // =========================================================================
  // Helpers
  // =========================================================================
  function toast(message, type = "info") {
    const el = document.createElement("div");
    el.className = `toast ${type}`;
    el.textContent = message;
    dom.toastContainer.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transform = "translateY(6px)";
      el.style.transition = "opacity 0.2s, transform 0.2s";
      setTimeout(() => el.remove(), 220);
    }, 3200);
  }

  function playerName(p) {
    if (state.mode === "online") return state.onlineNames[p] || (p === 1 ? "Red" : "Blue");
    if (state.mode === "ai") return p === 1 ? "Red (You)" : "Blue (AI)";
    return p === 1 ? "Red (P1)" : "Blue (P2)";
  }

  function coordLabel(r, c) {
    return `${String.fromCharCode(65 + c)}${state.size - r}`;
  }

  function cellKey(r, c) {
    return `${r},${c}`;
  }

  function cloneBoard(b) {
    return b.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
  }

  function clonePaths(paths) {
    const out = {};
    for (const [k, v] of Object.entries(paths || {})) {
      out[k] = v.map((pt) => ({ r: pt.r, c: pt.c }));
    }
    return out;
  }

  function formatSeconds(sec) {
    const s = Math.max(0, Math.ceil(sec));
    return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  }

  // =========================================================================
  // Core Color Link Rules, Hole Pattern Generator & Path Validator
  // =========================================================================
  function isPlayableConnected(size, blockedSet) {
    let start = null;
    let totalOpen = 0;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!blockedSet.has(cellKey(r, c))) {
          totalOpen++;
          if (!start) start = [r, c];
        }
      }
    }
    if (!start) return false;
    const vis = new Set([cellKey(start[0], start[1])]);
    const q = [start];
    let head = 0;
    while (head < q.length) {
      const [r, c] = q[head++];
      for (const [dr, dc] of DIRS) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr < 0 || nr >= size || nc < 0 || nc >= size) continue;
        const k = cellKey(nr, nc);
        if (blockedSet.has(k) || vis.has(k)) continue;
        vis.add(k);
        q.push([nr, nc]);
      }
    }
    return vis.size === totalOpen;
  }

  function generatePatternHoles(size, pattern, randomCount = 8) {
    if (pattern === "open") return [];

    if (pattern === "cutout") {
      // 1x1 corners on 7x7, 2x2 corners on 8x8 and 9x9
      const k = size <= 7 ? 1 : 2;
      const holes = [];
      for (let dr = 0; dr < k; dr++) {
        for (let dc = 0; dc < k; dc++) {
          holes.push([dr, dc], [dr, size - 1 - dc], [size - 1 - dr, dc], [size - 1 - dr, size - 1 - dc]);
        }
      }
      return holes;
    }

    if (pattern === "ring") {
      // Center island cutout
      if (size % 2 === 0) {
        const m = size / 2;
        return [[m - 1, m - 1], [m - 1, m], [m, m - 1], [m, m]];
      }
      const m = Math.floor(size / 2);
      return size >= 9
        ? [[m, m], [m - 1, m], [m + 1, m], [m, m - 1], [m, m + 1]]
        : [[m, m]];
    }

    if (pattern === "random") {
      const maxHoles = Math.min(randomCount, Math.floor(size * size * 0.32));
      const allCells = [];
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) allCells.push([r, c]);
      }
      for (let i = allCells.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [allCells[i], allCells[j]] = [allCells[j], allCells[i]];
      }
      const blockedSet = new Set();
      const holes = [];
      for (const [r, c] of allCells) {
        if (holes.length >= maxHoles) break;
        const k = cellKey(r, c);
        blockedSet.add(k);
        if (isPlayableConnected(size, blockedSet)) {
          holes.push([r, c]);
        } else {
          blockedSet.delete(k);
        }
      }
      return holes;
    }

    if (pattern === "custom") {
      return state.customHoles.filter(([r, c]) => r >= 0 && r < size && c >= 0 && c < size);
    }

    return [];
  }

  function createBoardWithHoles(size, holes) {
    const b = Array.from({ length: size }, () => Array(size).fill(null));
    for (const [r, c] of holes || []) {
      if (r >= 0 && r < size && c >= 0 && c < size) {
        b[r][c] = { blocked: true };
      }
    }
    return { size, board: b };
  }

  function extractBlockedCells(board) {
    const out = [];
    for (let r = 0; r < board.length; r++) {
      for (let c = 0; c < board.length; c++) {
        if (board[r][c] && board[r][c].blocked) out.push([r, c]);
      }
    }
    return out;
  }

  function getColorStonesMap(board) {
    const map = {};
    const n = board.length;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const cell = board[r][c];
        if (cell && cell.color) {
          if (!map[cell.color]) map[cell.color] = [];
          map[cell.color].push({ r, c });
        }
      }
    }
    return map;
  }

  function countPlacedStones(board) {
    let count = 0;
    for (let r = 0; r < board.length; r++) {
      for (let c = 0; c < board.length; c++) {
        if (board[r][c] && board[r][c].color) count++;
      }
    }
    return count;
  }

  function countPlayableCells(board) {
    let count = 0;
    for (let r = 0; r < board.length; r++) {
      for (let c = 0; c < board.length; c++) {
        if (!board[r][c] || !board[r][c].blocked) count++;
      }
    }
    return count;
  }

  function countEmptyCells(board) {
    let count = 0;
    for (let r = 0; r < board.length; r++) {
      for (let c = 0; c < board.length; c++) {
        if (!board[r][c]) count++;
      }
    }
    return count;
  }

  function getRequiredPlacementsThisTurn() {
    if (state.turnNumber === 1) return 1;
    // Check how many stones & empty cells remain
    const colorMap = getColorStonesMap(state.board);
    const availableColors = COLORS.filter((c) => (colorMap[c.id]?.length || 0) < 2);
    const empty = countEmptyCells(state.board);
    if (availableColors.length === 0 || empty === 0) return 0;
    return Math.min(2, availableColors.length, empty);
  }

  function validateAllPaths(board, paths, minLen) {
    const n = board.length;
    const stoneMap = getColorStonesMap(board);
    const colorIds = Object.keys(stoneMap).sort();
    const usedCells = new Map(); // "r,c" -> colorId
    const details = {};
    let validCount = 0;

    for (const cid of colorIds) {
      const stones = stoneMap[cid];
      const isPair = stones.length === 2;
      const path = paths[cid] || [];

      if (path.length === 0) {
        details[cid] = { ok: false, reason: "Unconnected", length: 0, isPair };
        continue;
      }

      // Basic path geometry check
      let geomErr = null;
      const seen = new Set();
      for (let i = 0; i < path.length; i++) {
        const { r, c } = path[i];
        if (r < 0 || r >= n || c < 0 || c >= n) {
          geomErr = "Out of bounds";
          break;
        }
        const cell = board[r][c];
        if (cell && cell.blocked) {
          geomErr = "Hits blocked cell";
          break;
        }
        const key = cellKey(r, c);
        if (seen.has(key)) {
          geomErr = "Self-intersects";
          break;
        }
        seen.add(key);

        if (i > 0) {
          const prev = path[i - 1];
          if (Math.abs(r - prev.r) + Math.abs(c - prev.c) !== 1) {
            geomErr = "Non-orthogonal jump";
            break;
          }
        }

        // Interior cells must be empty
        if (i > 0 && i < path.length - 1 && cell && cell.color) {
          geomErr = "Passes through stone";
          break;
        }
      }

      if (geomErr) {
        details[cid] = { ok: false, reason: geomErr, length: path.length, isPair };
        continue;
      }

      const first = path[0];
      const last = path[path.length - 1];

      if (isPair) {
        const s0 = stones[0];
        const s1 = stones[1];
        const matchFwd = first.r === s0.r && first.c === s0.c && last.r === s1.r && last.c === s1.c;
        const matchRev = first.r === s1.r && first.c === s1.c && last.r === s0.r && last.c === s0.c;
        if (!matchFwd && !matchRev) {
          details[cid] = { ok: false, reason: "Doesn't link pair", length: path.length, isPair };
          continue;
        }
      } else {
        // Single stone: one end must be s0, other end must be an empty cell (phantom partner)
        const s0 = stones[0];
        const startsAtStone = first.r === s0.r && first.c === s0.c;
        const endsAtStone = last.r === s0.r && last.c === s0.c;
        if (!startsAtStone && !endsAtStone) {
          details[cid] = { ok: false, reason: "Must start at stone", length: path.length, isPair };
          continue;
        }
        const phantom = startsAtStone ? last : first;
        if (board[phantom.r][phantom.c] !== null) {
          details[cid] = { ok: false, reason: "Partner must be empty", length: path.length, isPair };
          continue;
        }
      }

      if (path.length < minLen) {
        details[cid] = {
          ok: false,
          reason: `${path.length}/${minLen} cells`,
          length: path.length,
          isPair,
        };
        continue;
      }

      // Check cross-color overlap
      let overlapWith = null;
      for (const pt of path) {
        const k = cellKey(pt.r, pt.c);
        if (usedCells.has(k)) {
          overlapWith = usedCells.get(k);
          break;
        }
      }
      if (overlapWith) {
        details[cid] = { ok: false, reason: `Crosses ${overlapWith}`, length: path.length, isPair };
        continue;
      }

      for (const pt of path) usedCells.set(cellKey(pt.r, pt.c), cid);
      validCount += 1;
      details[cid] = { ok: true, reason: `${path.length} cells`, length: path.length, isPair };
    }

    return {
      allValid: colorIds.length > 0 && validCount === colorIds.length,
      validCount,
      totalColors: colorIds.length,
      details,
    };
  }

  // =========================================================================
  // Backtracking Non-Crossing >= MinLen Path Solver (for AI Proof & Challenge)
  // =========================================================================
  function solveColorLink(board, minLen, timeBudgetMs = 650) {
    const n = board.length;
    const stoneMap = getColorStonesMap(board);
    const colorIds = Object.keys(stoneMap);
    if (colorIds.length === 0) return {};

    // Fast necessary cell-count check
    const playable = countPlayableCells(board);
    if (colorIds.length * minLen > playable) return null;

    const deadline = performance.now() + timeBudgetMs;

    // Occupancy grid: 0 = free, 1 = blocked or used by another color's path/stone
    const baseOcc = Array.from({ length: n }, (_, r) =>
      Array.from({ length: n }, (_, c) => {
        const cell = board[r][c];
        return cell ? 1 : 0;
      })
    );

    // Order colors: pairs first (harder Manhattan distances first), then singles
    colorIds.sort((a, b) => {
      const sa = stoneMap[a];
      const sb = stoneMap[b];
      if (sa.length !== sb.length) return sb.length - sa.length;
      if (sa.length === 2) {
        const da = Math.abs(sa[0].r - sa[1].r) + Math.abs(sa[0].c - sa[1].c);
        const db = Math.abs(sb[0].r - sb[1].r) + Math.abs(sb[0].c - sb[1].c);
        return db - da;
      }
      return 0;
    });

    function shortestDist(occ, start, goal) {
      const q = [[start.r, start.c, 1]];
      const vis = Array.from({ length: n }, () => Array(n).fill(false));
      vis[start.r][start.c] = true;
      let head = 0;
      while (head < q.length) {
        const [r, c, d] = q[head++];
        if (r === goal.r && c === goal.c) return d;
        for (const [dr, dc] of DIRS) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr < 0 || nr >= n || nc < 0 || nc >= n || vis[nr][nc]) continue;
          if ((nr === goal.r && nc === goal.c) || occ[nr][nc] === 0) {
            vis[nr][nc] = true;
            q.push([nr, nc, d + 1]);
          }
        }
      }
      return -1;
    }

    function generatePairPaths(occ, s0, s1, maxCandidates = 28) {
      const minD = shortestDist(occ, s0, s1);
      if (minD === -1) return [];
      const maxLen = Math.max(minLen + 4, minD + 4);
      const results = [];
      const path = [s0];
      const visited = Array.from({ length: n }, () => Array(n).fill(false));
      visited[s0.r][s0.c] = true;

      let nodes = 0;
      const maxNodes = 4500;

      function dfs(r, c) {
        if (results.length >= maxCandidates || nodes++ > maxNodes || performance.now() > deadline) return;
        const len = path.length;
        const manh = Math.abs(r - s1.r) + Math.abs(c - s1.c);
        if (len + manh > maxLen) return;

        // Sort neighbors: if we still need length, allow detour; otherwise head toward s1
        const needMore = len + manh < minLen;
        const nbrs = [];
        for (const [dr, dc] of DIRS) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr < 0 || nr >= n || nc < 0 || nc >= n || visited[nr][nc]) continue;
          if (nr === s1.r && nc === s1.c) {
            if (len + 1 >= minLen) {
              results.push([...path, s1]);
            }
            continue;
          }
          if (occ[nr][nc] === 0) {
            const dGoal = Math.abs(nr - s1.r) + Math.abs(nc - s1.c);
            nbrs.push({ nr, nc, dGoal });
          }
        }

        nbrs.sort((a, b) => (needMore ? b.dGoal - a.dGoal : a.dGoal - b.dGoal));
        for (const nb of nbrs) {
          if (results.length >= maxCandidates || nodes > maxNodes) break;
          visited[nb.nr][nb.nc] = true;
          path.push({ r: nb.nr, c: nb.nc });
          dfs(nb.nr, nb.nc);
          path.pop();
          visited[nb.nr][nb.nc] = false;
        }
      }

      dfs(s0.r, s0.c);
      // Prefer shorter valid paths so we preserve board space for remaining colors
      results.sort((a, b) => a.length - b.length);
      return results;
    }

    function generateSinglePaths(occ, s0, maxCandidates = 20) {
      const results = [];
      const path = [s0];
      const visited = Array.from({ length: n }, () => Array(n).fill(false));
      visited[s0.r][s0.c] = true;

      let nodes = 0;
      const maxNodes = 2500;

      function dfs(r, c) {
        if (results.length >= maxCandidates || nodes++ > maxNodes || performance.now() > deadline) return;
        if (path.length === minLen) {
          results.push([...path]);
          return;
        }
        const nbrs = [];
        for (const [dr, dc] of DIRS) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr < 0 || nr >= n || nc < 0 || nc >= n || visited[nr][nc] || occ[nr][nc] !== 0) continue;
          // Prefer hugging edges to leave center open
          const edgeScore = Math.min(nr, n - 1 - nr) + Math.min(nc, n - 1 - nc);
          nbrs.push({ nr, nc, edgeScore });
        }
        nbrs.sort((a, b) => a.edgeScore - b.edgeScore);
        for (const nb of nbrs) {
          if (results.length >= maxCandidates || nodes > maxNodes) break;
          visited[nb.nr][nb.nc] = true;
          path.push({ r: nb.nr, c: nb.nc });
          dfs(nb.nr, nb.nc);
          path.pop();
          visited[nb.nr][nb.nc] = false;
        }
      }

      dfs(s0.r, s0.c);
      return results;
    }

    const solution = {};

    function backtrack(idx, occ) {
      if (performance.now() > deadline) return false;
      if (idx === colorIds.length) return true;

      const cid = colorIds[idx];
      const stones = stoneMap[cid];
      const candidates =
        stones.length === 2
          ? generatePairPaths(occ, stones[0], stones[1])
          : generateSinglePaths(occ, stones[0]);

      for (const cand of candidates) {
        // Mark interior + phantom cells occupied
        const marked = [];
        for (let i = 1; i < cand.length; i++) {
          const pt = cand[i];
          if (occ[pt.r][pt.c] === 0) {
            occ[pt.r][pt.c] = 1;
            marked.push(pt);
          }
        }
        solution[cid] = cand;
        if (backtrack(idx + 1, occ)) return true;
        delete solution[cid];
        for (const pt of marked) occ[pt.r][pt.c] = 0;
      }
      return false;
    }

    const ok = backtrack(0, baseOcc);
    return ok ? solution : null;
  }

  // =========================================================================
  // AI Decision Engine (Place Stones, Call Impossible, or Prove Solution)
  // =========================================================================
  function runAITurn() {
    if (state.phase !== "placing" || state.mode !== "ai" || state.currentPlayer !== 2) return;
    state.aiThinking = true;
    renderAll();

    setTimeout(() => {
      state.aiThinking = false;
      if (state.phase !== "placing" || state.currentPlayer !== 2) return;

      // 1. Check if AI wants to challenge "Impossible!" (from Turn 2+)
      if (state.turnNumber >= 2 && state.lastMover === 1) {
        const checkBudget = state.aiDifficulty === "hard" ? 420 : state.aiDifficulty === "medium" ? 220 : 80;
        const sol = solveColorLink(state.board, state.minPathLen, checkBudget);
        if (!sol) {
          // Board appears unsolvable -> Call Impossible!
          callImpossible(2, false);
          return;
        }
      }

      // 2. Otherwise, pick stones to place
      const need = getRequiredPlacementsThisTurn();
      if (need === 0) {
        callImpossible(2, false);
        return;
      }

      const placements = chooseAIPlacements(need);
      if (!placements || placements.length === 0) {
        callImpossible(2, false);
        return;
      }

      commitTurnPlacements(2, placements, false);
    }, 520);
  }

  function chooseAIPlacements(need) {
    const n = state.size;
    const stoneMap = getColorStonesMap(state.board);
    const availableColors = COLORS.filter((c) => (stoneMap[c.id]?.length || 0) < 2).map((c) => c.id);
    const emptyCells = [];
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (!state.board[r][c]) emptyCells.push({ r, c });
      }
    }
    if (emptyCells.length < need || availableColors.length < need) return [];

    // Try several random/tactical candidates and prefer one that keeps the board solvable!
    const attempts = state.aiDifficulty === "hard" ? 18 : state.aiDifficulty === "medium" ? 10 : 4;
    let fallback = null;

    for (let t = 0; t < attempts; t++) {
      // Pick `need` distinct colors (favoring pairing an existing single half the time)
      const singles = availableColors.filter((cid) => (stoneMap[cid]?.length || 0) === 1);
      const fresh = availableColors.filter((cid) => !stoneMap[cid]);
      const chosenColors = [];

      if (singles.length > 0 && Math.random() < 0.65) {
        chosenColors.push(singles[Math.floor(Math.random() * singles.length)]);
      }
      const pool = availableColors.filter((cid) => !chosenColors.includes(cid));
      while (chosenColors.length < need && pool.length > 0) {
        const idx = Math.floor(Math.random() * pool.length);
        chosenColors.push(pool.splice(idx, 1)[0]);
      }

      // Pick distinct empty cells (prefer cells with good spacing / tactical tension)
      const chosenCells = [];
      const cellPool = [...emptyCells];
      for (let i = 0; i < need; i++) {
        const cid = chosenColors[i];
        const partner = stoneMap[cid]?.[0] || null;
        // Weight cells: if partner exists, prefer distance 3..6 so path is tight
        cellPool.sort((a, b) => {
          const sa = partner
            ? Math.abs(Math.abs(a.r - partner.r) + Math.abs(a.c - partner.c) - 4)
            : Math.random() * 5;
          const sb = partner
            ? Math.abs(Math.abs(b.r - partner.r) + Math.abs(b.c - partner.c) - 4)
            : Math.random() * 5;
          return sa - sb + (Math.random() - 0.5) * 3;
        });
        const pickIdx = Math.floor(Math.random() * Math.min(6, cellPool.length));
        chosenCells.push(cellPool.splice(pickIdx, 1)[0]);
      }

      const candidate = chosenColors.map((color, idx) => ({
        r: chosenCells[idx].r,
        c: chosenCells[idx].c,
        color,
      }));
      if (!fallback) fallback = candidate;

      // Verify candidate is solvable (on easy, AI occasionally bluffs!)
      if (state.aiDifficulty === "easy" && Math.random() < 0.25) {
        return candidate;
      }

      const testBoard = cloneBoard(state.board);
      for (const p of candidate) testBoard[p.r][p.c] = { color: p.color };
      if (solveColorLink(testBoard, state.minPathLen, 140)) {
        return candidate;
      }
    }

    return fallback;
  }

  function runAIProofDefense() {
    if (state.phase !== "proof" || state.mode !== "ai" || state.defender !== 2) return;
    state.aiThinking = true;
    renderAll();

    setTimeout(() => {
      state.aiThinking = false;
      if (state.phase !== "proof" || state.defender !== 2) return;

      const budget = state.aiDifficulty === "hard" ? 1400 : state.aiDifficulty === "medium" ? 800 : 350;
      const sol = solveColorLink(state.board, state.minPathLen, budget);
      if (sol) {
        state.proofPaths = sol;
        const check = validateAllPaths(state.board, state.proofPaths, state.minPathLen);
        if (check.allValid) {
          playWinSound(false);
          pushHistorySnapshot("Blue (AI) proved a valid non-crossing solution!");
          finishRound(2, "AI proved a valid non-crossing solution!");
          return;
        }
      }

      // AI could not prove -> Human Challenger wins!
      pushHistorySnapshot("Blue (AI) failed to prove a solution — Impossible confirmed!");
      finishRound(1, "AI could not prove a valid solution — Impossible confirmed!");
    }, 650);
  }

  // =========================================================================
  // Match & Round Lifecycle
  // =========================================================================
  function clearAllTimers() {
    stopProofTimer();
    stopReplayPlayback();
  }

  function startNewMatch({ skipRemoteSync = false, firstPlayer = 1, remoteBlocked = null } = {}) {
    clearAllTimers();
    state.roundNumber = 1;
    state.roundFirstPlayer = firstPlayer;
    state.roundScores = { 1: 0, 2: 0 };

    const holes = remoteBlocked !== null
      ? remoteBlocked
      : generatePatternHoles(state.boardSize, state.boardPattern, state.randomHoleCount);

    if (state.mode === "online" && state.onlineConnected && !skipRemoteSync) {
      sendPeer({
        type: "MATCH_START",
        boardSize: state.boardSize,
        boardPattern: state.boardPattern,
        blockedCells: holes,
        minPathLen: state.minPathLen,
        matchFormat: state.matchFormat,
        proofTimerSeconds: state.proofTimerSeconds,
        firstPlayer: state.roundFirstPlayer,
        hostName: state.onlineNames[1],
        guestName: state.onlineNames[2],
      });
    }

    startRound({ skipRemoteSync: true, explicitHoles: holes });
  }

  function startRound({ skipRemoteSync = false, explicitHoles = null } = {}) {
    clearAllTimers();
    const holes = explicitHoles !== null
      ? explicitHoles
      : generatePatternHoles(state.boardSize, state.boardPattern, state.randomHoleCount);
    const { size, board } = createBoardWithHoles(state.boardSize, holes);
    state.size = size;
    state.board = board;
    state.currentPlayer = state.roundFirstPlayer;
    state.turnNumber = 1;
    state.phase = "placing";
    state.winner = null;
    state.winReason = "";
    state.pendingPlacements = [];
    state.lastTurnPlacements = [];
    state.lastMover = null;
    state.draftMode = false;
    state.draftPaths = {};
    state.editingHoles = false;
    state.challenger = null;
    state.defender = null;
    state.proofPaths = {};
    state.drawingColor = null;
    state.isPointerDown = false;
    state.aiThinking = false;
    state.history = [];
    state.moveLog = [];
    state.replayActive = false;
    state.replayIndex = 0;

    pickFirstAvailableColor();
    const patLabel = PATTERN_LABELS[state.boardPattern] || state.boardPattern;
    pushHistorySnapshot(`Round ${state.roundNumber} started (${size}×${size} · ${patLabel}${holes.length ? `, ${holes.length} holes` : ""})`);

    if (state.mode === "online" && state.onlineConnected && !skipRemoteSync) {
      sendPeer({
        type: "NEXT_ROUND",
        roundNumber: state.roundNumber,
        roundFirstPlayer: state.roundFirstPlayer,
        blockedCells: holes,
      });
    }

    renderAll();

    if (state.mode === "ai" && state.currentPlayer === 2) {
      runAITurn();
    }
  }

  function pickFirstAvailableColor() {
    const map = getColorStonesMap(state.board);
    const pendingColors = new Set(state.pendingPlacements.map((p) => p.color));
    const found = COLORS.find((c) => (map[c.id]?.length || 0) < 2 && !pendingColors.has(c.id));
    state.selectedColor = found ? found.id : null;
  }

  // =========================================================================
  // Placement Turn Actions
  // =========================================================================
  function isMyPlacementTurn() {
    if (state.phase !== "placing" || state.replayActive || state.aiThinking) return false;
    if (state.mode === "local") return true;
    if (state.mode === "ai") return state.currentPlayer === 1;
    if (state.mode === "online") return state.onlineConnected && state.currentPlayer === state.myOnlinePlayer;
    return false;
  }

  function isMyProofDefense() {
    if (state.phase !== "proof" || state.replayActive || state.aiThinking) return false;
    if (state.mode === "local") return true;
    if (state.mode === "ai") return state.defender === 1;
    if (state.mode === "online") return state.onlineConnected && state.defender === state.myOnlinePlayer;
    return false;
  }

  function handlePlacementCellClick(r, c) {
    if (!isMyPlacementTurn()) return;

    // Clicking a pending placement removes it
    const pendIdx = state.pendingPlacements.findIndex((p) => p.r === r && p.c === c);
    if (pendIdx !== -1) {
      const removed = state.pendingPlacements.splice(pendIdx, 1)[0];
      state.selectedColor = removed.color;
      renderAll();
      return;
    }

    if (state.board[r][c] !== null) return;
    const need = getRequiredPlacementsThisTurn();
    if (state.pendingPlacements.length >= need) {
      toast("Click Confirm Placement (or click a green-outlined stone to undo it).", "info");
      return;
    }

    if (!state.selectedColor) {
      pickFirstAvailableColor();
      if (!state.selectedColor) return;
    }

    // Enforce different colors within the same turn
    if (state.pendingPlacements.some((p) => p.color === state.selectedColor)) {
      toast("You must place 2 DIFFERENT colors on the same turn.", "error");
      return;
    }

    const stoneMap = getColorStonesMap(state.board);
    if ((stoneMap[state.selectedColor]?.length || 0) >= 2) {
      toast(`Color ${state.selectedColor} already has both stones on the board.`, "error");
      return;
    }

    playPlaceSound();
    state.pendingPlacements.push({ r, c, color: state.selectedColor });

    // Auto-select next available color for the 2nd stone
    pickFirstAvailableColor();

    // If Turn 1 (only 1 stone needed), confirm automatically or let user confirm?
    // Let's auto-confirm when required placements are met for snappy UX? Actually, having Confirm button OR auto-confirm:
    // Auto-confirming after 2nd stone can cause misclicks; let's show Confirm button prominently, AND allow double-click or Confirm!
    renderAll();
  }

  function pruneCollidingDraftPaths() {
    for (const [cid, path] of Object.entries(state.draftPaths)) {
      if (!path || path.length === 0) continue;
      let broken = false;
      for (let i = 1; i < path.length; i++) {
        const pt = path[i];
        const cell = state.board[pt.r]?.[pt.c];
        if (!cell) continue;
        // Interior stone or wrong-color endpoint breaks draft path
        const isLast = i === path.length - 1;
        if (cell.blocked || (!isLast && cell.color) || (isLast && cell.color && cell.color !== cid)) {
          broken = true;
          break;
        }
      }
      if (broken) delete state.draftPaths[cid];
    }
  }

  function commitTurnPlacements(player, placements, fromRemote) {
    for (const p of placements) {
      state.board[p.r][p.c] = { color: p.color };
    }
    pruneCollidingDraftPaths();
    state.pendingPlacements = [];
    state.lastTurnPlacements = placements.map((p) => ({ ...p }));
    state.lastMover = player;

    playPlaceSound();

    const desc = placements.map((p) => `${p.color}@${coordLabel(p.r, p.c)}`).join(" + ");
    state.moveLog.push({ turn: state.turnNumber, player, text: `Placed ${desc}` });
    pushHistorySnapshot(`${playerName(player)} placed ${desc}`);

    if (state.mode === "online" && !fromRemote) {
      sendPeer({
        type: "PLACE",
        player,
        turnNumber: state.turnNumber,
        placements,
      });
    }

    state.turnNumber += 1;
    state.currentPlayer = 3 - player;
    pickFirstAvailableColor();
    renderAll();

    // If no more stones or empty cells remain, force a final proof check or draw
    const remainingEmpty = countEmptyCells(state.board);
    const totalPlaced = countPlacedStones(state.board);
    if (remainingEmpty === 0 || totalPlaced >= COLORS.length * 2) {
      toast("Board pool exhausted! Last mover must prove or opponent may call Impossible.", "info");
    }

    if (state.mode === "ai" && state.currentPlayer === 2 && state.phase === "placing") {
      runAITurn();
    }
  }

  // =========================================================================
  // "Impossible!" Challenge & Interactive Proof Phase
  // =========================================================================
  function callImpossible(challengerPlayer, fromRemote) {
    if (state.phase !== "placing" || !state.lastMover) return;
    playChallengeSound();

    state.pendingPlacements = [];
    state.draftMode = false;
    state.editingHoles = false;
    state.phase = "proof";
    state.challenger = challengerPlayer;
    state.defender = state.lastMover;
    state.proofPaths = {};
    state.drawingColor = null;
    state.isPointerDown = false;

    const msg = `${playerName(challengerPlayer)} called "IMPOSSIBLE!" — ${playerName(state.defender)} must prove a solution!`;
    state.moveLog.push({ turn: state.turnNumber, player: 0, text: `⚡ ${msg}` });
    pushHistorySnapshot(msg);
    toast(msg, "info");

    if (state.mode === "online" && !fromRemote) {
      sendPeer({ type: "CALL_IMPOSSIBLE", challenger: challengerPlayer });
    }

    startProofTimer();
    renderAll();

    if (state.mode === "ai" && state.defender === 2) {
      runAIProofDefense();
    }
  }

  function startProofTimer() {
    stopProofTimer();
    if (!state.proofTimerSeconds || state.proofTimerSeconds <= 0) {
      dom.timerBadge.classList.add("hidden");
      return;
    }
    state.proofRemaining = state.proofTimerSeconds;
    updateProofTimerUI();
    state.proofIntervalId = setInterval(() => {
      state.proofRemaining -= 1;
      updateProofTimerUI();
      if (state.proofRemaining <= 0) {
        stopProofTimer();
        if (state.phase === "proof") {
          // Only trigger timeout locally if not online guest waiting on host
          if (state.mode !== "online" || state.defender === state.myOnlinePlayer) {
            concedeProof(false, "Proof timer expired!");
          }
        }
      }
    }, 1000);
  }

  function stopProofTimer() {
    if (state.proofIntervalId) {
      clearInterval(state.proofIntervalId);
      state.proofIntervalId = null;
    }
    dom.timerBadge.classList.add("hidden");
  }

  function updateProofTimerUI() {
    dom.timerBadge.textContent = `Proof ${formatSeconds(state.proofRemaining)}`;
    dom.timerBadge.classList.remove("hidden");
    dom.timerBadge.classList.toggle("urgent", state.proofRemaining <= 20);
  }

  function submitProof(fromRemote = false) {
    if (state.phase !== "proof") return;
    const check = validateAllPaths(state.board, state.proofPaths, state.minPathLen);
    if (!check.allValid) {
      toast("Proof incomplete — every color must have a valid non-crossing path.", "error");
      return;
    }

    if (state.mode === "online" && !fromRemote) {
      sendPeer({ type: "PROOF_SUBMIT", paths: state.proofPaths });
    }

    pushHistorySnapshot(`${playerName(state.defender)} submitted a valid Proof!`);
    finishRound(state.defender, "Proved a valid non-crossing solution!");
  }

  function concedeProof(fromRemote = false, customReason = "Defender conceded — board is Impossible!") {
    if (state.phase !== "proof") return;
    if (state.mode === "online" && !fromRemote) {
      sendPeer({ type: "PROOF_CONCEDE", reason: customReason });
    }
    pushHistorySnapshot(`${playerName(state.defender)} failed proof: ${customReason}`);
    finishRound(state.challenger, customReason);
  }

  function finishRound(winner, reason) {
    clearAllTimers();
    state.winner = winner;
    state.winReason = reason;
    state.roundScores[winner] += 1;

    const needed = Math.ceil(state.matchFormat / 2);
    const matchFinished = state.roundScores[winner] >= needed;
    state.phase = matchFinished ? "match_over" : "round_over";

    const humanWon =
      (state.mode === "ai" && winner === 1) ||
      (state.mode === "online" && winner === state.myOnlinePlayer) ||
      state.mode === "local";

    if (matchFinished) {
      if (winner === 1) stats.p1Wins += 1;
      else stats.p2Wins += 1;
      if (state.mode !== "local" && humanWon) {
        stats.pieces += 10;
      }
      saveStats();
    }

    playWinSound(humanWon);
    toast(`${playerName(winner)} wins Round ${state.roundNumber}! ${reason}`, "success");
    state.replayIndex = Math.max(0, state.history.length - 1);
    renderAll();
  }

  // =========================================================================
  // Interactive Pointer Dragging for Proof Drawing
  // =========================================================================
  function cellFromPointerEvent(e) {
    const rect = dom.boardGrid.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    if (x < 0 || y < 0 || x >= rect.width || y >= rect.height) return null;
    const c = Math.floor((x / rect.width) * state.size);
    const r = Math.floor((y / rect.height) * state.size);
    if (r < 0 || r >= state.size || c < 0 || c >= state.size) return null;
    return { r, c };
  }

  function isDrawingDraft() {
    return state.phase === "placing" && state.draftMode && !state.editingHoles && !state.replayActive;
  }

  function getActivePathStore() {
    if (isMyProofDefense()) return state.proofPaths;
    if (isDrawingDraft()) return state.draftPaths;
    return null;
  }

  function isCellUsedByOtherPath(r, c, ignoreColor, pathStore) {
    for (const [cid, path] of Object.entries(pathStore || {})) {
      if (cid === ignoreColor) continue;
      if (path.some((pt) => pt.r === r && pt.c === c)) return true;
    }
    return false;
  }

  function toggleCustomHole(r, c) {
    const cell = state.board[r][c];
    if (cell && cell.color) {
      toast("Cannot place a hole on a stone.", "error");
      return;
    }
    if (cell && cell.blocked) {
      state.board[r][c] = null;
    } else {
      if (countPlayableCells(state.board) <= Math.max(12, state.minPathLen * 2)) {
        toast("Board needs enough playable cells to play.", "error");
        return;
      }
      state.board[r][c] = { blocked: true };
    }
    state.customHoles = extractBlockedCells(state.board);
    playTone(cell && cell.blocked ? 520 : 320, 0.06, "triangle", 0.07);
    renderBoardAndPaths();
  }

  function handleBoardPointerDown(e) {
    if (e.button === 2) return; // right-click handled separately
    const pt = cellFromPointerEvent(e);
    if (!pt) return;

    if (state.editingHoles && state.phase === "placing" && state.turnNumber === 1) {
      toggleCustomHole(pt.r, pt.c);
      return;
    }

    const pathStore = getActivePathStore();
    if (!pathStore) {
      if (state.phase === "placing") {
        handlePlacementCellClick(pt.r, pt.c);
      }
      return;
    }

    const cell = state.board[pt.r][pt.c];
    // 1. Clicked a stone of color C -> start fresh path from that stone
    if (cell && cell.color) {
      state.drawingColor = cell.color;
      pathStore[cell.color] = [{ r: pt.r, c: pt.c }];
      state.isPointerDown = true;
      playTone(500, 0.05, "sine", 0.06);
      renderBoardAndPaths();
      renderProofChecklist();
      return;
    }

    // 2. Clicked the tail of an existing path -> resume dragging from that tail
    for (const [cid, path] of Object.entries(pathStore)) {
      if (path.length > 0) {
        const tail = path[path.length - 1];
        if (tail.r === pt.r && tail.c === pt.c) {
          state.drawingColor = cid;
          state.isPointerDown = true;
          renderBoardAndPaths();
          return;
        }
      }
    }
  }

  function handleBoardPointerMove(e) {
    const pathStore = getActivePathStore();
    if (!state.isPointerDown || !state.drawingColor || !pathStore) return;
    const pt = cellFromPointerEvent(e);
    if (!pt) return;

    const cid = state.drawingColor;
    const path = pathStore[cid];
    if (!path || path.length === 0) return;

    const last = path[path.length - 1];
    if (last.r === pt.r && last.c === pt.c) return;

    // Must be orthogonally adjacent
    if (Math.abs(pt.r - last.r) + Math.abs(pt.c - last.c) !== 1) return;

    // Backtrack if moving onto second-to-last cell
    if (path.length >= 2) {
      const prev = path[path.length - 2];
      if (prev.r === pt.r && prev.c === pt.c) {
        path.pop();
        renderBoardAndPaths();
        renderProofChecklist();
        return;
      }
    }

    // Prevent self-intersection
    if (path.some((p) => p.r === pt.r && p.c === pt.c)) return;

    // Prevent hitting blocked cell or other color's path
    const cell = state.board[pt.r][pt.c];
    if (cell && cell.blocked) return;
    if (isCellUsedByOtherPath(pt.r, pt.c, cid, pathStore)) return;

    // If cell has a stone, it MUST be the matching partner stone of `cid`
    if (cell && cell.color) {
      if (cell.color !== cid) return;
      path.push({ r: pt.r, c: pt.c });
      state.isPointerDown = false;
      state.drawingColor = null;
      playTone(680, 0.08, "sine", 0.09);
      syncProofPathsIfOnline();
      renderBoardAndPaths();
      renderProofChecklist();
      return;
    }

    // Otherwise empty cell -> extend path (stop extending if already linked both stones of a pair)
    const stones = getColorStonesMap(state.board)[cid] || [];
    if (stones.length === 2 && path.length >= 2) {
      const lastCell = state.board[last.r][last.c];
      if (lastCell && lastCell.color === cid) return; // already completed pair
    }

    path.push({ r: pt.r, c: pt.c });
    renderBoardAndPaths();
    renderProofChecklist();
  }

  function handleBoardPointerUp() {
    if (!state.isPointerDown) return;
    state.isPointerDown = false;
    state.drawingColor = null;
    syncProofPathsIfOnline();
    renderBoardAndPaths();
    renderProofChecklist();
    renderStageActions();
  }

  function syncProofPathsIfOnline() {
    if (state.mode === "online" && state.onlineConnected && state.phase === "proof" && state.defender === state.myOnlinePlayer) {
      sendPeer({ type: "PROOF_UPDATE", paths: state.proofPaths });
    }
  }

  // =========================================================================
  // Replay System
  // =========================================================================
  function pushHistorySnapshot(caption) {
    state.history.push({
      board: cloneBoard(state.board),
      paths: clonePaths(state.proofPaths),
      lastTurnPlacements: state.lastTurnPlacements.map((p) => ({ ...p })),
      caption,
    });
  }

  function stopReplayPlayback() {
    if (state.replayTimerId) {
      clearInterval(state.replayTimerId);
      state.replayTimerId = null;
      dom.btnRepPlay.textContent = "▶ Play";
    }
  }

  function setReplayStep(idx) {
    if (state.history.length === 0) return;
    state.replayActive = true;
    state.replayIndex = Math.max(0, Math.min(state.history.length - 1, idx));
    renderAll();
  }

  function toggleReplayPlayback() {
    if (state.replayTimerId) {
      stopReplayPlayback();
      return;
    }
    if (state.replayIndex >= state.history.length - 1) state.replayIndex = 0;
    state.replayActive = true;
    dom.btnRepPlay.textContent = "⏸ Pause";
    renderAll();
    state.replayTimerId = setInterval(() => {
      if (state.replayIndex >= state.history.length - 1) {
        stopReplayPlayback();
        return;
      }
      state.replayIndex += 1;
      renderAll();
    }, 850);
  }

  // =========================================================================
  // Puter Auth & Puter.js Peer Online Multiplayer
  // =========================================================================
  function hasPuterPeer() {
    return typeof window.puter !== "undefined" && window.puter && window.puter.peer;
  }

  async function refreshPuterAuth() {
    if (typeof window.puter === "undefined" || !window.puter.auth) {
      dom.btnAuth.textContent = "Puter Offline";
      dom.btnAuth.disabled = true;
      return;
    }
    try {
      if (window.puter.auth.isSignedIn()) {
        const user = await window.puter.auth.getUser();
        state.puterUser = user;
        dom.btnAuth.textContent = `@${user.username}`;
      } else {
        state.puterUser = null;
        dom.btnAuth.textContent = "Sign in with Puter";
      }
    } catch {
      dom.btnAuth.textContent = "Sign in with Puter";
    }
  }

  async function ensurePuterSignedIn() {
    if (!hasPuterPeer()) {
      toast("Puter.js Peer SDK is not loaded.", "error");
      return false;
    }
    try {
      if (!window.puter.auth.isSignedIn()) {
        await window.puter.auth.signIn();
      }
      await refreshPuterAuth();
      return true;
    } catch (err) {
      toast(`Puter sign-in cancelled: ${err?.message || err}`, "error");
      return false;
    }
  }

  function setConnBadge(kind, text) {
    dom.connBadge.textContent = text;
    dom.connBadge.className = `meta-badge conn-badge ${kind}`;
    dom.connBadge.classList.toggle("hidden", state.mode !== "online");
  }

  function sendPeer(payload) {
    if (!state.peerConn || !state.onlineConnected) return;
    try {
      state.peerConn.send(JSON.stringify(payload));
    } catch (err) {
      toast(`P2P send error: ${err?.message || err}`, "error");
    }
  }

  function appendChatMessage(senderPlayer, name, text) {
    const empty = dom.chatMessages.querySelector(".chat-empty");
    if (empty) empty.remove();
    const row = document.createElement("div");
    row.className = "chat-msg";
    const strong = document.createElement("strong");
    strong.className = senderPlayer === 1 ? "p1" : "p2";
    strong.textContent = `${name}: `;
    row.appendChild(strong);
    row.appendChild(document.createTextNode(text));
    dom.chatMessages.appendChild(row);
    dom.chatMessages.scrollTop = dom.chatMessages.scrollHeight;
  }

  function cleanupOnlineSession(silent = false) {
    if (state.peerConn) {
      try { state.peerConn.close("Left room"); } catch {}
      state.peerConn = null;
    }
    if (state.peerServer) {
      try { state.peerServer.close(); } catch {}
      state.peerServer = null;
    }
    state.onlineRole = null;
    state.myOnlinePlayer = null;
    state.onlineConnected = false;
    state.inviteCode = "";
    state.onlineNames = { 1: "Red (Host)", 2: "Blue (Guest)" };
    dom.chatMessages.innerHTML = `<div class="chat-empty">Live P2P chat ready.</div>`;
    renderP2PPanel();
    setConnBadge("error", "P2P Idle");
    if (!silent) toast("Disconnected from P2P room.", "info");
  }

  async function startHostingRoom() {
    if (!(await ensurePuterSignedIn())) return;
    cleanupOnlineSession(true);

    dom.btnP2pHost.disabled = true;
    dom.btnP2pHost.textContent = "Creating Room…";

    try {
      const server = await window.puter.peer.serve();
      state.peerServer = server;
      state.onlineRole = "host";
      state.myOnlinePlayer = 1;
      state.inviteCode = server.inviteCode;

      dom.inviteCodeDisplay.textContent = server.inviteCode;
      renderP2PPanel();
      setConnBadge("waiting", "Waiting for peer…");
      toast("P2P Room created! Share your invite code or link.", "success");

      server.addEventListener("connection", (event) => {
        const conn = event.conn;
        const remoteUser = event.user;
        if (state.peerConn) {
          try { conn.close("Room is already full."); } catch {}
          return;
        }
        state.peerConn = conn;
        const hostName = state.puterUser?.username ? `@${state.puterUser.username} (Red)` : "Host (Red)";
        const guestName = remoteUser?.username ? `@${remoteUser.username} (Blue)` : "Guest (Blue)";
        state.onlineNames = { 1: hostName, 2: guestName };

        attachPeerHandlers(conn, () => {
          state.onlineConnected = true;
          renderP2PPanel();
          setConnBadge("connected", `P2P · ${guestName.replace(" (Blue)", "")}`);
          toast(`${guestName} joined! Starting Color Link…`, "success");
          startNewMatch({ skipRemoteSync: false, firstPlayer: 1 });
        });
      });
    } catch (err) {
      toast(`Could not create Puter Peer room: ${err?.message || err}`, "error");
      cleanupOnlineSession(true);
    } finally {
      dom.btnP2pHost.disabled = false;
      dom.btnP2pHost.textContent = "Create P2P Room (Host as Red)";
    }
  }

  async function joinRoomByCode(rawCode) {
    const code = rawCode.trim();
    if (!code) {
      toast("Enter an invite code first.", "error");
      return;
    }
    if (!(await ensurePuterSignedIn())) return;
    cleanupOnlineSession(true);

    dom.btnP2pJoin.disabled = true;
    dom.btnP2pJoin.textContent = "Joining…";
    setConnBadge("waiting", "Connecting…");

    try {
      const conn = await window.puter.peer.connect(code);
      state.peerConn = conn;
      state.onlineRole = "guest";
      state.myOnlinePlayer = 2;

      attachPeerHandlers(conn, () => {
        state.onlineConnected = true;
        renderP2PPanel();
        setConnBadge("connected", "P2P · Connected");
        const myName = state.puterUser?.username ? `@${state.puterUser.username}` : "Guest";
        sendPeer({ type: "HELLO", username: myName });
        toast("Connected to host! Waiting for match start…", "success");
      });
    } catch (err) {
      toast(`Failed to join room: ${err?.message || err}`, "error");
      cleanupOnlineSession(true);
    } finally {
      dom.btnP2pJoin.disabled = false;
      dom.btnP2pJoin.textContent = "Join";
    }
  }

  function attachPeerHandlers(conn, onOpen) {
    conn.addEventListener("open", () => onOpen());
    conn.addEventListener("message", (event) => {
      let msg;
      try {
        msg = typeof event.data === "string" ? JSON.parse(event.data) : event.data;
      } catch {
        return;
      }
      handlePeerMessage(msg);
    });
    conn.addEventListener("error", (err) => {
      toast(`Peer error: ${err?.code || err?.message || "Connection issue"}`, "error");
      setConnBadge("error", "Peer Error");
    });
    conn.addEventListener("close", (event) => {
      const reason = event?.reason ? ` (${event.reason})` : "";
      toast(`Opponent disconnected${reason}.`, "error");
      state.onlineConnected = false;
      state.peerConn = null;
      setConnBadge("error", "Disconnected");
      renderP2PPanel();
      renderAll();
    });
  }

  function handlePeerMessage(msg) {
    if (!msg || !msg.type) return;

    switch (msg.type) {
      case "HELLO":
        if (state.onlineRole === "host" && msg.username) {
          state.onlineNames[2] = `${msg.username} (Blue)`;
          renderAll();
        }
        break;

      case "MATCH_START":
        state.boardSize = Number(msg.boardSize) || 7;
        state.boardPattern = PATTERN_LABELS[msg.boardPattern] ? msg.boardPattern : "open";
        state.minPathLen = Number(msg.minPathLen) || 6;
        state.matchFormat = Number(msg.matchFormat) || 1;
        state.proofTimerSeconds = Number(msg.proofTimerSeconds) || 0;
        syncSegmentedUI(dom.segBoard, String(state.boardSize));
        syncSegmentedUI(dom.segPattern, state.boardPattern);
        syncSegmentedUI(dom.segMinlen, String(state.minPathLen));
        syncSegmentedUI(dom.segFormat, String(state.matchFormat));
        syncSegmentedUI(dom.segProofTimer, String(state.proofTimerSeconds));
        if (msg.hostName) state.onlineNames[1] = msg.hostName;
        if (msg.guestName) state.onlineNames[2] = msg.guestName;
        setConnBadge("connected", `P2P · ${state.onlineNames[1].replace(" (Red)", "")}`);
        startNewMatch({
          skipRemoteSync: true,
          firstPlayer: msg.firstPlayer || 1,
          remoteBlocked: Array.isArray(msg.blockedCells) ? msg.blockedCells : [],
        });
        toast("Online Color Link match started!", "info");
        break;

      case "NEXT_ROUND":
        state.roundNumber = Number(msg.roundNumber) || state.roundNumber + 1;
        state.roundFirstPlayer = Number(msg.roundFirstPlayer) || (3 - state.roundFirstPlayer);
        startRound({
          skipRemoteSync: true,
          explicitHoles: Array.isArray(msg.blockedCells) ? msg.blockedCells : [],
        });
        toast(`Round ${state.roundNumber} started!`, "info");
        break;

      case "PLACE":
        if (Number(msg.player) === state.myOnlinePlayer) return;
        commitTurnPlacements(Number(msg.player), msg.placements || [], true);
        break;

      case "CALL_IMPOSSIBLE":
        callImpossible(Number(msg.challenger), true);
        break;

      case "PROOF_UPDATE":
        if (state.phase === "proof" && state.defender !== state.myOnlinePlayer) {
          state.proofPaths = clonePaths(msg.paths || {});
          renderBoardAndPaths();
          renderProofChecklist();
        }
        break;

      case "PROOF_SUBMIT":
        if (state.phase === "proof") {
          state.proofPaths = clonePaths(msg.paths || {});
          submitProof(true);
        }
        break;

      case "PROOF_CONCEDE":
        if (state.phase === "proof") {
          concedeProof(true, msg.reason || "Opponent conceded proof!");
        }
        break;

      case "CHAT":
        if (msg.text) {
          const sender = Number(msg.player) || (state.myOnlinePlayer === 1 ? 2 : 1);
          appendChatMessage(sender, msg.name || playerName(sender), msg.text);
        }
        break;
    }
  }

  // =========================================================================
  // Rendering
  // =========================================================================
  function getDisplaySnapshot() {
    if (state.replayActive && state.history[state.replayIndex]) {
      return state.history[state.replayIndex];
    }
    return {
      board: state.board,
      paths: state.proofPaths,
      lastTurnPlacements: state.lastTurnPlacements,
      caption: "",
    };
  }

  function renderAll() {
    dom.piecesCount.textContent = String(stats.pieces);
    dom.btnSound.textContent = stats.soundOn ? "🔊 Sound" : "🔇 Muted";

    renderStatusBar();
    renderProofBanner();
    renderPalette();
    renderBoardAndPaths();
    renderProofChecklist();
    renderScoreboard();
    renderStageActions();
    renderReplayBar();
    renderMoveLog();
    renderP2PPanel();
  }

  function renderStatusBar() {
    dom.roundBadge.textContent = `Round ${state.roundNumber} · ${state.matchFormat === 3 ? "Best of 3" : "Single"}`;
    dom.turnCounter.textContent = `Turn ${state.turnNumber}`;
    dom.ruleBadge.textContent = `Min ${state.minPathLen} cells`;

    if (state.replayActive && state.history[state.replayIndex]) {
      dom.turnDot.className = "turn-dot gold";
      dom.statusText.textContent = `Replay: ${state.history[state.replayIndex].caption}`;
      return;
    }

    if (state.mode === "online" && !state.onlineConnected) {
      dom.turnDot.className = "turn-dot gold";
      dom.statusText.textContent = "Create or join a Puter.js P2P room to begin";
      return;
    }

    if (state.phase === "placing") {
      const p = state.currentPlayer;
      const need = getRequiredPlacementsThisTurn();
      dom.turnDot.className = `turn-dot p${p}`;
      if (state.aiThinking) {
        dom.statusText.textContent = "Blue (AI) is analyzing paths…";
      } else if (state.turnNumber === 1) {
        dom.statusText.textContent = `${playerName(p)}'s Turn — Place 1 opening stone`;
      } else {
        dom.statusText.textContent = `${playerName(p)}'s Turn — Place ${need} different colors or call "Impossible!"`;
      }
    } else if (state.phase === "proof") {
      dom.turnDot.className = `turn-dot p${state.defender}`;
      dom.statusText.textContent = state.aiThinking
        ? "Blue (AI) is searching for a valid Proof…"
        : `⚡ PROOF PHASE — ${playerName(state.defender)} must connect all colors (≥ ${state.minPathLen} cells)`;
    } else if (state.phase === "round_over") {
      dom.turnDot.className = `turn-dot p${state.winner}`;
      dom.statusText.textContent = `${playerName(state.winner)} wins Round ${state.roundNumber}! ${state.winReason}`;
    } else if (state.phase === "match_over") {
      dom.turnDot.className = `turn-dot p${state.winner}`;
      dom.statusText.textContent = `🏆 ${playerName(state.winner)} wins the Match! ${state.winReason}`;
    }
  }

  function renderProofBanner() {
    // Draft & Hole Editor banners
    dom.draftBanner.classList.toggle("hidden", !isDrawingDraft());
    dom.holeBanner.classList.toggle("hidden", !state.editingHoles || state.phase !== "placing");

    const show = state.phase === "proof" && !state.replayActive;
    dom.proofBanner.classList.toggle("hidden", !show);
    if (!show) return;

    const canEdit = isMyProofDefense();
    dom.proofBannerTitle.textContent = canEdit
      ? `⚡ IMPOSSIBLE! — ${playerName(state.defender)}, Prove Your Board`
      : `⚡ IMPOSSIBLE! — Watching ${playerName(state.defender)} Prove…`;
    dom.proofBannerSub.textContent = canEdit
      ? `Drag from each stone to draw non-crossing paths (≥ ${state.minPathLen} cells). For unpaired stones, drag to an empty cell as a phantom partner. Right-click a stone to clear.`
      : `Wait while ${playerName(state.defender)} attempts to draw a valid non-crossing solution.`;

    const hasDraft = Object.keys(state.draftPaths).length > 0;
    dom.btnProofImportDraft.classList.toggle("hidden", !canEdit || !hasDraft);
    dom.btnProofClear.classList.toggle("hidden", !canEdit);
    dom.btnProofConcede.classList.toggle("hidden", !canEdit);
    dom.btnProofSubmit.classList.toggle("hidden", !canEdit);
  }

  function renderPalette() {
    const show = state.phase === "placing" && !state.replayActive && !state.draftMode && !state.editingHoles;
    dom.paletteBar.classList.toggle("hidden", !show);
    if (!show) return;

    const stoneMap = getColorStonesMap(state.board);
    const pendingColors = new Set(state.pendingPlacements.map((p) => p.color));
    const totalPlaced = countPlacedStones(state.board) + state.pendingPlacements.length;
    const need = getRequiredPlacementsThisTurn();
    const leftThisTurn = Math.max(0, need - state.pendingPlacements.length);

    dom.paletteTitle.textContent =
      leftThisTurn > 0
        ? `Pick a color to place (${leftThisTurn} remaining this turn)`
        : `Ready — click Confirm Placement`;
    dom.paletteMeta.textContent = `${totalPlaced} / ${COLORS.length * 2} stones`;

    dom.paletteGrid.innerHTML = "";
    for (const c of COLORS) {
      const placedCount = (stoneMap[c.id]?.length || 0) + (pendingColors.has(c.id) ? 1 : 0);
      const disabled = placedCount >= 2 || pendingColors.has(c.id) || !isMyPlacementTurn() || leftThisTurn === 0;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `color-chip ${state.selectedColor === c.id && !disabled ? "selected" : ""}`;
      btn.disabled = disabled;
      btn.title = `${c.id} (${c.name}) — ${2 - placedCount} left`;
      btn.innerHTML = `
        <span class="chip-dot" style="background:${c.hex}">${c.id}</span>
        <span class="chip-count">${2 - placedCount}</span>
      `;
      btn.addEventListener("click", () => {
        state.selectedColor = c.id;
        renderPalette();
      });
      dom.paletteGrid.appendChild(btn);
    }
  }

  function renderBoardAndPaths() {
    const snap = getDisplaySnapshot();
    const board = snap.board;
    const isShowingDraftOverlay =
      !state.replayActive && state.phase === "placing" && (state.draftMode || state.draftVisible);
    const activePaths = isShowingDraftOverlay ? state.draftPaths : snap.paths;
    const n = board.length;

    dom.boardGrid.style.gridTemplateColumns = `repeat(${n}, 1fr)`;
    dom.boardGrid.style.gridTemplateRows = `repeat(${n}, 1fr)`;
    dom.boardGrid.innerHTML = "";

    const pendingMap = new Map();
    if (!state.replayActive) {
      for (const p of state.pendingPlacements) pendingMap.set(cellKey(p.r, p.c), p.color);
    }
    const lastSet = new Set((snap.lastTurnPlacements || []).map((p) => cellKey(p.r, p.c)));

    // Find phantom partner stones (tail of unpaired color's path during proof or draft)
    const stoneMap = getColorStonesMap(board);
    const phantomMap = new Map();
    for (const [cid, path] of Object.entries(activePaths || {})) {
      if ((stoneMap[cid]?.length || 0) === 1 && path.length >= 2) {
        const tail = path[path.length - 1];
        if (!board[tail.r][tail.c]) {
          phantomMap.set(cellKey(tail.r, tail.c), cid);
        }
      }
    }

    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const cellEl = document.createElement("div");
        const cell = board[r][c];
        const key = cellKey(r, c);

        if (cell && cell.blocked) {
          cellEl.className = `cell blocked ${state.editingHoles ? "hole-editable" : ""}`;
        } else {
          cellEl.className = `cell ${(r + c) % 2 === 0 ? "light-sq" : "dark-sq"} ${state.editingHoles ? "hole-editable" : ""}`;
          if (lastSet.has(key)) cellEl.classList.add("last-placed");
          if (pendingMap.has(key)) cellEl.classList.add("pending-placed");

          const stoneColor = cell?.color || pendingMap.get(key) || null;
          if (stoneColor) {
            const st = document.createElement("div");
            st.className = `stone ${cell?.fixed ? "fixed-stone" : ""}`;
            st.style.background = COLOR_MAP[stoneColor].hex;
            st.textContent = stoneColor;
            cellEl.appendChild(st);
          } else if (phantomMap.has(key)) {
            const ghostCid = phantomMap.get(key);
            const st = document.createElement("div");
            st.className = "stone ghost-stone";
            st.style.background = COLOR_MAP[ghostCid].hex;
            st.textContent = `${ghostCid}?`;
            cellEl.appendChild(st);
          }

          const coord = document.createElement("span");
          coord.className = "cell-coord";
          coord.textContent = coordLabel(r, c);
          cellEl.appendChild(coord);
        }

        dom.boardGrid.appendChild(cellEl);
      }
    }

    // Render SVG Glowing Paths (dashed when visualizing draft links, solid for official Proof)
    dom.pathSvg.setAttribute("viewBox", `0 0 ${n * 100} ${n * 100}`);
    dom.pathSvg.innerHTML = "";

    for (const [cid, path] of Object.entries(activePaths || {})) {
      if (!path || path.length < 2) continue;
      const colorHex = COLOR_MAP[cid]?.hex || "#fff";
      const pts = path.map((pt) => `${pt.c * 100 + 50},${pt.r * 100 + 50}`).join(" ");

      const glow = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
      glow.setAttribute("points", pts);
      glow.setAttribute("fill", "none");
      glow.setAttribute("stroke", colorHex);
      glow.setAttribute("stroke-width", isShowingDraftOverlay ? "24" : "32");
      glow.setAttribute("stroke-linecap", "round");
      glow.setAttribute("stroke-linejoin", "round");
      glow.setAttribute("opacity", isShowingDraftOverlay ? (state.draftMode ? "0.22" : "0.14") : "0.26");
      dom.pathSvg.appendChild(glow);

      const line = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
      line.setAttribute("points", pts);
      line.setAttribute("fill", "none");
      line.setAttribute("stroke", colorHex);
      line.setAttribute("stroke-width", isShowingDraftOverlay ? "13" : "16");
      line.setAttribute("stroke-linecap", "round");
      line.setAttribute("stroke-linejoin", "round");
      if (isShowingDraftOverlay) {
        line.setAttribute("stroke-dasharray", "24 18");
        line.setAttribute("opacity", state.draftMode ? "0.86" : "0.52");
      } else {
        line.setAttribute("opacity", "0.92");
      }
      dom.pathSvg.appendChild(line);
    }
  }

  function renderProofChecklist() {
    const draftCheck = isDrawingDraft();
    const show = draftCheck || state.phase === "proof" || Object.keys(state.proofPaths).length > 0;
    dom.proofChecklistPanel.classList.toggle("hidden", !show);
    if (!show) return;

    const snap = getDisplaySnapshot();
    const targetPaths = draftCheck ? state.draftPaths : snap.paths;
    const check = validateAllPaths(snap.board, targetPaths, state.minPathLen);
    dom.proofProgressTag.textContent = draftCheck
      ? `Draft: ${check.validCount} / ${check.totalColors} valid`
      : `${check.validCount} / ${check.totalColors} valid`;
    dom.btnProofSubmit.disabled = !check.allValid || !isMyProofDefense();

    dom.proofList.innerHTML = "";
    for (const [cid, info] of Object.entries(check.details)) {
      const row = document.createElement("div");
      row.className = `proof-item ${info.ok ? "valid" : info.length > 0 ? "invalid" : ""}`;
      const canClear = draftCheck || isMyProofDefense();
      row.title = canClear ? "Click to clear this color's path" : "";
      row.innerHTML = `
        <div class="proof-item-left">
          <span class="proof-swatch" style="background:${COLOR_MAP[cid].hex}">${cid}</span>
          <span>${COLOR_MAP[cid].name} ${info.isPair ? "(Pair)" : "(Single)"}</span>
        </div>
        <span class="proof-status ${info.ok ? "ok" : info.length > 0 ? "bad" : "wait"}">
          ${info.ok ? "✓ " : info.length > 0 ? "✗ " : "○ "}${info.reason}
        </span>
      `;
      row.addEventListener("click", () => {
        if (!canClear) return;
        delete targetPaths[cid];
        if (!draftCheck) syncProofPathsIfOnline();
        renderBoardAndPaths();
        renderProofChecklist();
        renderStageActions();
      });
      dom.proofList.appendChild(row);
    }
  }

  function renderScoreboard() {
    dom.seriesTag.textContent = state.matchFormat === 3 ? "Best of 3" : "Single Round";
    dom.scoreP1Label.textContent = playerName(1);
    dom.scoreP2Label.textContent = playerName(2);
    dom.scoreP1Sub.textContent = state.roundFirstPlayer === 1 ? "First Player" : "Second Player";
    dom.scoreP2Sub.textContent = state.roundFirstPlayer === 2 ? "First Player" : "Second Player";

    if (state.matchFormat === 3) {
      dom.scoreP1Val.textContent = String(state.roundScores[1]);
      dom.scoreP2Val.textContent = String(state.roundScores[2]);
      dom.roundPips.classList.remove("hidden");
      dom.seriesScoreText.textContent = `Red ${state.roundScores[1]} – ${state.roundScores[2]} Blue (First to 2)`;
    } else {
      dom.scoreP1Val.textContent = String(stats.p1Wins);
      dom.scoreP2Val.textContent = String(stats.p2Wins);
      dom.roundPips.classList.add("hidden");
    }
  }

  function renderStageActions() {
    const myTurn = isMyPlacementTurn() && !state.draftMode && !state.editingHoles;
    const need = getRequiredPlacementsThisTurn();
    const hasPending = state.pendingPlacements.length > 0;

    // Draft Mode buttons (available anytime during placing phase once >=1 stone exists)
    const canDraft = state.phase === "placing" && !state.replayActive && !state.editingHoles;
    const hasDraftPaths = Object.keys(state.draftPaths).length > 0;
    dom.btnDraftToggle.classList.toggle("hidden", !canDraft);
    dom.btnDraftToggle.classList.toggle("btn-draft-active", state.draftMode);
    dom.btnDraftToggle.textContent = state.draftMode ? "✏️ Drafting…" : "✏️ Draft";

    dom.btnDraftEye.classList.toggle("hidden", !canDraft || state.draftMode || !hasDraftPaths);
    dom.btnDraftEye.textContent = state.draftVisible ? "👁 Hide Draft" : "👁 Show Draft";

    // Hole pattern sub-controls
    const isRandom = state.boardPattern === "random";
    const isCustom = state.boardPattern === "custom";
    dom.holeSubControls.classList.toggle("hidden", !isRandom && !isCustom);
    dom.randomHoleRow.classList.toggle("hidden", !isRandom);
    dom.holeCountVal.textContent = String(state.randomHoleCount);
    dom.btnEditHoles.classList.toggle("hidden", !isCustom);
    dom.btnEditHoles.disabled = state.phase !== "placing" || state.turnNumber !== 1;

    dom.btnUndoPending.disabled = !myTurn || !hasPending;
    dom.btnConfirmTurn.classList.toggle("hidden", state.phase !== "placing" || state.replayActive || state.draftMode || state.editingHoles);
    dom.btnConfirmTurn.disabled = !myTurn || state.pendingPlacements.length !== need || need === 0;

    const canCallImp =
      myTurn && state.turnNumber >= 2 && Boolean(state.lastMover) && !hasPending;
    dom.btnCallImpossible.disabled = !canCallImp;
    dom.btnCallImpossible.classList.toggle("hidden", state.phase !== "placing" || state.replayActive || state.editingHoles);

    const canNextRound =
      state.phase === "round_over" && (state.mode !== "online" || state.onlineRole === "host");
    dom.btnNextRound.classList.toggle("hidden", !canNextRound);

    const canRematch =
      state.phase === "match_over" && (state.mode !== "online" || state.onlineRole === "host");
    dom.btnRematch.classList.toggle("hidden", !canRematch);
  }

  function renderReplayBar() {
    const show = (state.phase === "round_over" || state.phase === "match_over") && state.history.length > 0;
    dom.replayBar.classList.toggle("hidden", !show);
    if (!show) return;
    dom.replaySlider.max = String(Math.max(0, state.history.length - 1));
    dom.replaySlider.value = String(state.replayIndex);
    dom.replayStep.textContent = `Step ${state.replayIndex + 1} / ${state.history.length}`;
  }

  function renderMoveLog() {
    dom.logCount.textContent = `${state.moveLog.length} events`;
    if (state.moveLog.length === 0) {
      dom.moveLog.innerHTML = `<div class="log-empty">Place the opening stone to begin.</div>`;
      return;
    }
    dom.moveLog.innerHTML = "";
    for (const item of state.moveLog) {
      const row = document.createElement("div");
      row.className = `log-row ${item.player === 1 ? "p1" : item.player === 2 ? "p2" : "sys"}`;
      row.innerHTML = `<span class="log-num">#${item.turn}</span><span>${item.text}</span>`;
      dom.moveLog.appendChild(row);
    }
    dom.moveLog.scrollTop = dom.moveLog.scrollHeight;
  }

  function renderP2PPanel() {
    const isOnline = state.mode === "online";
    dom.p2pPanel.classList.toggle("hidden", !isOnline);
    dom.groupAiDiff.classList.toggle("hidden", state.mode !== "ai");
    dom.connBadge.classList.toggle("hidden", !isOnline);
    if (!isOnline) return;

    const active = Boolean(state.onlineRole);
    dom.p2pIdleView.classList.toggle("hidden", active);
    dom.p2pActiveView.classList.toggle("hidden", !active);
    dom.inviteBox.classList.toggle("hidden", state.onlineRole !== "host");

    if (active) {
      dom.p2pRoleLabel.textContent =
        state.onlineRole === "host"
          ? `Host (Red) · ${state.onlineConnected ? "Connected" : "Waiting…"}`
          : `Guest (Blue) · ${state.onlineConnected ? "Connected" : "Connecting…"}`;
    }
  }

  function syncSegmentedUI(container, val) {
    container.querySelectorAll(".seg-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.val === String(val));
    });
  }

  // =========================================================================
  // Event Listeners
  // =========================================================================
  function bindEvents() {
    dom.btnAuth.addEventListener("click", async () => {
      if (state.puterUser) toast(`Signed in as @${state.puterUser.username}`, "info");
      else await ensurePuterSignedIn();
    });

    dom.btnSound.addEventListener("click", () => {
      stats.soundOn = !stats.soundOn;
      saveStats();
      renderAll();
    });

    dom.btnRules.addEventListener("click", () => dom.rulesModal.classList.remove("hidden"));
    dom.btnCloseRules.addEventListener("click", () => dom.rulesModal.classList.add("hidden"));
    dom.rulesModal.addEventListener("click", (e) => {
      if (e.target === dom.rulesModal) dom.rulesModal.classList.add("hidden");
    });

    // Pointer events on board for both placement clicks and smooth proof dragging
    dom.boardCanvasWrap.addEventListener("pointerdown", handleBoardPointerDown);
    window.addEventListener("pointermove", handleBoardPointerMove);
    window.addEventListener("pointerup", handleBoardPointerUp);
    dom.boardCanvasWrap.addEventListener("contextmenu", (e) => {
      const pathStore = getActivePathStore();
      if (!pathStore) return;
      e.preventDefault();
      const pt = cellFromPointerEvent(e);
      if (!pt) return;
      const cell = state.board[pt.r][pt.c];
      if (cell && cell.color) {
        delete pathStore[cell.color];
        if (isMyProofDefense()) syncProofPathsIfOnline();
        renderBoardAndPaths();
        renderProofChecklist();
        renderStageActions();
      }
    });

    // Draft Mode controls
    dom.btnDraftToggle.addEventListener("click", () => {
      if (state.phase !== "placing" || state.editingHoles) return;
      state.draftMode = !state.draftMode;
      if (state.draftMode) state.draftVisible = true;
      renderAll();
    });

    dom.btnDraftDone.addEventListener("click", () => {
      state.draftMode = false;
      renderAll();
    });

    dom.btnDraftClear.addEventListener("click", () => {
      state.draftPaths = {};
      renderAll();
    });

    dom.btnDraftEye.addEventListener("click", () => {
      state.draftVisible = !state.draftVisible;
      renderAll();
    });

    dom.btnProofImportDraft.addEventListener("click", () => {
      if (!isMyProofDefense()) return;
      pruneCollidingDraftPaths();
      state.proofPaths = clonePaths(state.draftPaths);
      syncProofPathsIfOnline();
      toast("Imported your private draft links into Proof!", "success");
      renderBoardAndPaths();
      renderProofChecklist();
    });

    // Custom Hole Editor controls
    dom.btnEditHoles.addEventListener("click", () => {
      if (state.phase !== "placing" || state.turnNumber !== 1) return;
      state.draftMode = false;
      state.editingHoles = true;
      renderAll();
    });

    dom.btnHolesClear.addEventListener("click", () => {
      state.customHoles = [];
      for (let r = 0; r < state.size; r++) {
        for (let c = 0; c < state.size; c++) {
          if (state.board[r][c]?.blocked) state.board[r][c] = null;
        }
      }
      renderBoardAndPaths();
    });

    dom.btnHolesRandom.addEventListener("click", () => {
      const holes = generatePatternHoles(state.size, "random", state.randomHoleCount);
      state.customHoles = holes;
      const { board } = createBoardWithHoles(state.size, holes);
      state.board = board;
      renderBoardAndPaths();
    });

    dom.btnHolesDone.addEventListener("click", () => {
      state.editingHoles = false;
      if (state.mode === "online" && state.onlineConnected && state.onlineRole === "host") {
        startNewMatch({ remoteBlocked: state.customHoles });
      } else {
        renderAll();
      }
    });

    // Stage Actions
    dom.btnNewGame.addEventListener("click", () => {
      if (state.mode === "online" && state.onlineRole === "guest") {
        toast("Only the room Host can start a new online match.", "info");
        return;
      }
      startNewMatch();
    });

    dom.btnUndoPending.addEventListener("click", () => {
      state.pendingPlacements = [];
      pickFirstAvailableColor();
      renderAll();
    });

    dom.btnConfirmTurn.addEventListener("click", () => {
      if (!isMyPlacementTurn()) return;
      const need = getRequiredPlacementsThisTurn();
      if (state.pendingPlacements.length !== need) return;
      commitTurnPlacements(state.currentPlayer, [...state.pendingPlacements], false);
    });

    dom.btnCallImpossible.addEventListener("click", () => {
      if (!isMyPlacementTurn() || !state.lastMover) return;
      callImpossible(state.currentPlayer, false);
    });

    dom.btnProofClear.addEventListener("click", () => {
      if (!isMyProofDefense()) return;
      state.proofPaths = {};
      syncProofPathsIfOnline();
      renderBoardAndPaths();
      renderProofChecklist();
    });

    dom.btnProofSubmit.addEventListener("click", () => submitProof(false));
    dom.btnProofConcede.addEventListener("click", () => concedeProof(false));

    dom.btnNextRound.addEventListener("click", () => {
      state.roundNumber += 1;
      // Loser of previous round gets first turn (official show rule!)
      state.roundFirstPlayer = state.winner ? 3 - state.winner : 3 - state.roundFirstPlayer;
      startRound();
    });

    dom.btnRematch.addEventListener("click", () => {
      startNewMatch({ firstPlayer: 3 - state.roundFirstPlayer });
    });

    // Replay
    dom.btnRepStart.addEventListener("click", () => { stopReplayPlayback(); setReplayStep(0); });
    dom.btnRepPrev.addEventListener("click", () => { stopReplayPlayback(); setReplayStep(state.replayIndex - 1); });
    dom.btnRepNext.addEventListener("click", () => { stopReplayPlayback(); setReplayStep(state.replayIndex + 1); });
    dom.btnRepEnd.addEventListener("click", () => { stopReplayPlayback(); setReplayStep(state.history.length - 1); });
    dom.btnRepPlay.addEventListener("click", () => toggleReplayPlayback());
    dom.replaySlider.addEventListener("input", (e) => { stopReplayPlayback(); setReplayStep(Number(e.target.value)); });

    // Settings
    dom.segMode.addEventListener("click", (e) => {
      const btn = e.target.closest(".seg-btn");
      if (!btn || btn.dataset.val === state.mode) return;
      if (state.mode === "online") cleanupOnlineSession(true);
      state.mode = btn.dataset.val;
      syncSegmentedUI(dom.segMode, state.mode);
      if (state.mode === "online") {
        setConnBadge("error", "P2P Idle");
        renderAll();
      } else {
        startNewMatch();
      }
    });

    dom.segAi.addEventListener("click", (e) => {
      const btn = e.target.closest(".seg-btn");
      if (!btn) return;
      state.aiDifficulty = btn.dataset.val;
      syncSegmentedUI(dom.segAi, state.aiDifficulty);
      toast(`AI strength: ${btn.textContent}`, "info");
    });

    dom.segBoard.addEventListener("click", (e) => {
      const btn = e.target.closest(".seg-btn");
      if (!btn) return;
      state.boardSize = Number(btn.dataset.val) || 7;
      state.customHoles = [];
      syncSegmentedUI(dom.segBoard, String(state.boardSize));
      if (state.mode !== "online" || state.onlineRole === "host") startNewMatch();
    });

    dom.segPattern.addEventListener("click", (e) => {
      const btn = e.target.closest(".seg-btn");
      if (!btn) return;
      state.boardPattern = btn.dataset.val;
      syncSegmentedUI(dom.segPattern, state.boardPattern);
      if (state.mode !== "online" || state.onlineRole === "host") {
        startNewMatch();
        if (state.boardPattern === "custom") {
          state.editingHoles = true;
          renderAll();
        }
      }
    });

    dom.inputHoleCount.addEventListener("input", (e) => {
      state.randomHoleCount = Number(e.target.value) || 8;
      dom.holeCountVal.textContent = String(state.randomHoleCount);
    });

    dom.inputHoleCount.addEventListener("change", () => {
      if (state.boardPattern === "random" && (state.mode !== "online" || state.onlineRole === "host")) {
        startNewMatch();
      }
    });

    dom.btnRerollHoles.addEventListener("click", () => {
      if (state.mode !== "online" || state.onlineRole === "host") {
        startNewMatch();
      }
    });

    dom.segMinlen.addEventListener("click", (e) => {
      const btn = e.target.closest(".seg-btn");
      if (!btn) return;
      state.minPathLen = Number(btn.dataset.val);
      syncSegmentedUI(dom.segMinlen, String(state.minPathLen));
      if (state.mode !== "online" || state.onlineRole === "host") startNewMatch();
    });

    dom.segFormat.addEventListener("click", (e) => {
      const btn = e.target.closest(".seg-btn");
      if (!btn) return;
      state.matchFormat = Number(btn.dataset.val);
      syncSegmentedUI(dom.segFormat, String(state.matchFormat));
      if (state.mode !== "online" || state.onlineRole === "host") startNewMatch();
    });

    dom.segProofTimer.addEventListener("click", (e) => {
      const btn = e.target.closest(".seg-btn");
      if (!btn) return;
      state.proofTimerSeconds = Number(btn.dataset.val);
      syncSegmentedUI(dom.segProofTimer, String(state.proofTimerSeconds));
    });

    // P2P Controls
    dom.btnP2pHost.addEventListener("click", () => startHostingRoom());
    dom.btnP2pJoin.addEventListener("click", () => joinRoomByCode(dom.inputInviteCode.value));
    dom.btnP2pLeave.addEventListener("click", () => { cleanupOnlineSession(false); renderAll(); });

    dom.btnCopyCode.addEventListener("click", async () => {
      if (!state.inviteCode) return;
      try { await navigator.clipboard.writeText(state.inviteCode); toast("Invite code copied!", "success"); }
      catch { toast("Clipboard unavailable.", "error"); }
    });

    dom.btnCopyLink.addEventListener("click", async () => {
      if (!state.inviteCode) return;
      const url = `${window.location.origin}${window.location.pathname}?join=${encodeURIComponent(state.inviteCode)}`;
      try { await navigator.clipboard.writeText(url); toast("Shareable P2P join link copied!", "success"); }
      catch { toast("Clipboard unavailable.", "error"); }
    });

    dom.chatForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const text = dom.chatInput.value.trim();
      if (!text || !state.onlineConnected) return;
      const myP = state.myOnlinePlayer || 1;
      const myName = playerName(myP);
      appendChatMessage(myP, myName, text);
      sendPeer({ type: "CHAT", player: myP, name: myName, text });
      dom.chatInput.value = "";
    });

    // Auto-hide sticky header when scrolling down to maximize board & palette space
    const siteHeader = document.querySelector(".site-header");
    if (siteHeader) {
      let lastScrollY = window.scrollY;
      let ticking = false;
      window.addEventListener(
        "scroll",
        () => {
          if (ticking) return;
          ticking = true;
          window.requestAnimationFrame(() => {
            const currentY = window.scrollY;
            const delta = currentY - lastScrollY;
            if (currentY <= 16) {
              siteHeader.classList.remove("header-hidden");
            } else if (delta > 6 && currentY > 32) {
              siteHeader.classList.add("header-hidden");
            } else if (delta < -6) {
              siteHeader.classList.remove("header-hidden");
            }
            lastScrollY = currentY;
            ticking = false;
          });
        },
        { passive: true }
      );
    }
  }

  // =========================================================================
  // Init
  // =========================================================================
  function init() {
    bindEvents();
    refreshPuterAuth();

    const params = new URLSearchParams(window.location.search);
    const joinCode = params.get("join");
    if (joinCode) {
      state.mode = "online";
      syncSegmentedUI(dom.segMode, "online");
      dom.inputInviteCode.value = joinCode;
      setConnBadge("waiting", "Invite Ready");
      startRound({ skipRemoteSync: true });
      toast("Invite code loaded! Click Join to connect via Puter.js Peer.", "info");
    } else {
      startNewMatch();
    }
  }

  init();
})();
