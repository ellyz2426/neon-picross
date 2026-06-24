// ============================================================
// NEON PICROSS VR — Nonogram / Picture Logic Puzzle
// First nonogram genre in the IWSDK portfolio
// ============================================================

import {
  World,
  createSystem,
  PanelUI,
  PanelDocument,
  UIKitDocument,
  UIKit,
  eq,
  BoxGeometry,
  MeshStandardMaterial,
  MeshBasicMaterial,
  Mesh,
  Raycaster,
  Vector2,
  Vector3,
  Color,
  Group,
  PointLight,
  DirectionalLight,
  AmbientLight,
  FogExp2,
  LineSegments,
  BufferGeometry,
  Float32BufferAttribute,
  LineBasicMaterial,
  SphereGeometry,
  TorusGeometry,
  ConeGeometry,
  CylinderGeometry,
  AdditiveBlending,
  DoubleSide,
  PlaneGeometry,
  EdgesGeometry,
  Object3D,
  Follower,
  ScreenSpace,
} from '@iwsdk/core';

// Runtime input interface (typed at runtime, not in SDK types)
interface RuntimeInput {
  keyboard?: {
    getKeyDown(key: string): boolean;
    getKeyPressed(key: string): boolean;
  };
  gamepads: Record<'left'|'right', {
    getButtonDown(id: string): boolean;
    getButtonValue(id: string): number;
    getAxesValues(id: string): { x: number; y: number } | undefined;
  } | undefined>;
}

// ============================================================
// CONSTANTS
// ============================================================
const CELL_SIZE = 0.072;
const CELL_GAP = 0.008;
const CELL_SPACING = CELL_SIZE + CELL_GAP;
const CELL_DEPTH = 0.008;
const GRID_Z = -2.0;
const GRID_Y = 1.5;

enum CellState { Empty = 0, Filled = 1, Marked = 2 }
type GameScreen = 'title'|'modeselect'|'difficulty'|'puzzleselect'|'playing'|'paused'|'gameover'|'leaderboard'|'achievements'|'stats'|'settings'|'help'|'skins'|'countdown';

// ============================================================
// THEMES
// ============================================================
interface Theme {
  name: string;
  grid: string; accent: string; bg: string; fog: string;
  wall: string; filled: string; empty: string; marked: string;
  glow: string; clue: string; highlight: string;
}
const THEMES: Theme[] = [
  { name:'Neon Holodeck', grid:'#003344', accent:'#00ffff', bg:'#000a0f', fog:'#000a0f', wall:'#004455', filled:'#00ffff', empty:'#0a1520', marked:'#1a2530', glow:'#00ffff', clue:'#00dddd', highlight:'#00ff88' },
  { name:'Crimson Grid', grid:'#330011', accent:'#ff3366', bg:'#0f0005', fog:'#0f0005', wall:'#440011', filled:'#ff3366', empty:'#1a0a10', marked:'#2a1520', glow:'#ff3366', clue:'#dd2244', highlight:'#ff6688' },
  { name:'Toxic Neon', grid:'#003300', accent:'#33ff33', bg:'#000f00', fog:'#000f00', wall:'#004400', filled:'#33ff33', empty:'#0a1a0a', marked:'#1a2a1a', glow:'#33ff33', clue:'#22dd22', highlight:'#88ff88' },
  { name:'Ultra Violet', grid:'#110033', accent:'#aa55ff', bg:'#05000f', fog:'#05000f', wall:'#220044', filled:'#aa55ff', empty:'#100a1a', marked:'#201a2a', glow:'#aa55ff', clue:'#8833dd', highlight:'#cc88ff' },
  { name:'Solar Blaze', grid:'#331100', accent:'#ff8800', bg:'#0f0500', fog:'#0f0500', wall:'#442200', filled:'#ff8800', empty:'#1a100a', marked:'#2a201a', glow:'#ff8800', clue:'#dd6600', highlight:'#ffaa44' },
];

// ============================================================
// SKINS
// ============================================================
interface Skin { name: string; color: string; glow: string; unlock: string; req: (s: SaveData) => boolean; }
const SKINS: Skin[] = [
  { name:'Neon Cyan', color:'#00ffff', glow:'#00ffff', unlock:'Default', req:()=>true },
  { name:'Solar Flare', color:'#ff6600', glow:'#ff8800', unlock:'Solve 10 puzzles', req:s=>s.totalSolves>=10 },
  { name:'Plasma Pink', color:'#ff33aa', glow:'#ff55cc', unlock:'Score 5000+', req:s=>s.bestScore>=5000 },
  { name:'Frost Blue', color:'#3388ff', glow:'#55aaff', unlock:'Play 20 games', req:s=>s.totalGames>=20 },
  { name:'Toxic Green', color:'#33ff33', glow:'#55ff55', unlock:'5x combo', req:s=>s.bestCombo>=5 },
  { name:'Royal Gold', color:'#ffcc00', glow:'#ffdd44', unlock:'Perfect solve (0 mistakes)', req:s=>s.perfectSolves>=1 },
  { name:'Void Purple', color:'#aa33ff', glow:'#cc66ff', unlock:'Solve 10x10', req:s=>s.mediumSolves>=1 },
  { name:'Inferno Red', color:'#ff2222', glow:'#ff4444', unlock:'All modes played', req:s=>s.modesPlayed.size>=7 },
];

// ============================================================
// PUZZLE DATA
// ============================================================
interface PuzzleDef { name: string; cat: string; rows: string[]; }

const PUZZLES_5: PuzzleDef[] = [
  { name:'Heart', cat:'Symbols', rows:['01010','11111','11111','01110','00100'] },
  { name:'Plus', cat:'Symbols', rows:['00100','00100','11111','00100','00100'] },
  { name:'Cross', cat:'Symbols', rows:['10001','01010','00100','01010','10001'] },
  { name:'Diamond', cat:'Symbols', rows:['00100','01010','10001','01010','00100'] },
  { name:'Frame', cat:'Shapes', rows:['11111','10001','10001','10001','11111'] },
  { name:'Arrow', cat:'Symbols', rows:['00100','01110','10101','00100','00100'] },
  { name:'Shield', cat:'Shapes', rows:['11111','11111','11111','01110','00100'] },
  { name:'Steps', cat:'Shapes', rows:['10000','11000','11100','11110','11111'] },
  { name:'Zigzag', cat:'Shapes', rows:['11000','01100','00110','00011','00001'] },
  { name:'Checker', cat:'Patterns', rows:['10101','01010','10101','01010','10101'] },
];

const PUZZLES_10: PuzzleDef[] = [
  { name:'House', cat:'Objects', rows:['0000110000','0001111000','0011111100','0111111110','1111111111','0100110010','0100110010','0100110010','0100110010','0111111110'] },
  { name:'Tree', cat:'Nature', rows:['0000110000','0001111000','0011111100','0111111110','1111111111','0011111100','0111111110','1111111111','0000110000','0000110000'] },
  { name:'Mushroom', cat:'Nature', rows:['0001111000','0011111100','0111111110','1111111111','1111111111','0001111000','0001111000','0001111000','0011111100','0011111100'] },
  { name:'Cup', cat:'Objects', rows:['0000000000','0111111110','0111111110','0111111110','0111111110','0111111110','0011111100','0011111100','0001111000','0000110000'] },
  { name:'Skull', cat:'Symbols', rows:['0011111100','0111111110','1111111111','1101111011','1111111111','1111111111','0111111110','0011001100','0011111100','0001111000'] },
  { name:'Anchor', cat:'Objects', rows:['0000110000','0001111000','0000110000','0000110000','0000110000','0100110010','1000110001','1000110001','0100110010','0011111100'] },
  { name:'Flower', cat:'Nature', rows:['0001110000','0011111000','0111111100','0011111000','1100110011','1100110011','0011111000','0111111100','0011111000','0001110000'] },
  { name:'Boat', cat:'Objects', rows:['0000100000','0001100000','0001100000','0001111110','1111111111','1111111111','0111111110','0011111100','0001111000','0000110000'] },
  { name:'Robot', cat:'Tech', rows:['0001111000','0010000100','0011111100','0010010100','0011111100','0001111000','0010010100','0011111100','0010000100','0011001100'] },
  { name:'Star', cat:'Symbols', rows:['0000110000','0000110000','0001111000','1111111111','0111111110','0011111100','0011111100','0110000110','0100000010','1000000001'] },
];

function parsePuzzle(def: PuzzleDef): boolean[][] {
  return def.rows.map(r => [...r].map(c => c === '1'));
}

function computeClues(grid: boolean[][]): { rows: number[][]; cols: number[][] } {
  const size = grid.length;
  const rows: number[][] = [];
  const cols: number[][] = [];
  for (let r = 0; r < size; r++) {
    const clue: number[] = [];
    let run = 0;
    for (let c = 0; c < size; c++) {
      if (grid[r][c]) { run++; } else if (run > 0) { clue.push(run); run = 0; }
    }
    if (run > 0) clue.push(run);
    rows.push(clue.length ? clue : [0]);
  }
  for (let c = 0; c < size; c++) {
    const clue: number[] = [];
    let run = 0;
    for (let r = 0; r < size; r++) {
      if (grid[r][c]) { run++; } else if (run > 0) { clue.push(run); run = 0; }
    }
    if (run > 0) clue.push(run);
    cols.push(clue.length ? clue : [0]);
  }
  return { rows, cols };
}

// ============================================================
// SAVE DATA
// ============================================================
interface SaveData {
  bestScore: number; totalScore: number; totalGames: number; totalSolves: number;
  perfectSolves: number; bestCombo: number; totalCells: number; totalMistakes: number;
  playTime: number; modesPlayed: Set<string>; level: number; xp: number;
  achievements: Set<string>; solvedPuzzles: Set<string>; skinIdx: number; themeIdx: number;
  masterVol: number; sfxVol: number; musicVol: number;
  leaderboard: { score: number; puzzle: string; mode: string; time: number; date: string }[];
  mediumSolves: number; easySolves: number; dailyStreak: number; lastDaily: string;
  hintCount: number; fastestSolve: number;
}
function defaultSave(): SaveData {
  return {
    bestScore:0, totalScore:0, totalGames:0, totalSolves:0, perfectSolves:0,
    bestCombo:0, totalCells:0, totalMistakes:0, playTime:0,
    modesPlayed:new Set(), level:1, xp:0, achievements:new Set(),
    solvedPuzzles:new Set(), skinIdx:0, themeIdx:0,
    masterVol:0.8, sfxVol:0.8, musicVol:0.5,
    leaderboard:[], mediumSolves:0, easySolves:0,
    dailyStreak:0, lastDaily:'', hintCount:0, fastestSolve:Infinity,
  };
}
function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem('neon-picross-save');
    if (!raw) return defaultSave();
    const j = JSON.parse(raw);
    const s = defaultSave();
    for (const k of Object.keys(s) as (keyof SaveData)[]) {
      if (j[k] !== undefined) {
        if (k === 'modesPlayed' || k === 'achievements' || k === 'solvedPuzzles') {
          (s as any)[k] = new Set(j[k]);
        } else { (s as any)[k] = j[k]; }
      }
    }
    return s;
  } catch { return defaultSave(); }
}
function saveSave(s: SaveData) {
  const j: any = {};
  for (const k of Object.keys(s) as (keyof SaveData)[]) {
    const v = s[k];
    if (v instanceof Set) j[k] = [...v]; else j[k] = v;
  }
  try { localStorage.setItem('neon-picross-save', JSON.stringify(j)); } catch {}
}

// ============================================================
// ACHIEVEMENTS
// ============================================================
interface Achievement { id: string; name: string; desc: string; check: (s: SaveData) => boolean; }
const ACHIEVEMENTS: Achievement[] = [
  { id:'first_solve', name:'First Solve', desc:'Complete your first puzzle', check:s=>s.totalSolves>=1 },
  { id:'ten_solves', name:'Puzzle Addict', desc:'Solve 10 puzzles', check:s=>s.totalSolves>=10 },
  { id:'fifty_solves', name:'Puzzle Master', desc:'Solve 50 puzzles', check:s=>s.totalSolves>=50 },
  { id:'hundred_cells', name:'Cell Filler', desc:'Fill 100 cells total', check:s=>s.totalCells>=100 },
  { id:'five_hundred_cells', name:'Grid Warrior', desc:'Fill 500 cells total', check:s=>s.totalCells>=500 },
  { id:'thousand_cells', name:'Pixel Painter', desc:'Fill 1000 cells total', check:s=>s.totalCells>=1000 },
  { id:'perfect', name:'Perfect Eye', desc:'Solve with 0 mistakes', check:s=>s.perfectSolves>=1 },
  { id:'five_perfect', name:'Flawless', desc:'5 perfect solves', check:s=>s.perfectSolves>=5 },
  { id:'combo_3', name:'Combo Starter', desc:'Reach 3x combo', check:s=>s.bestCombo>=3 },
  { id:'combo_5', name:'Combo Chain', desc:'Reach 5x combo', check:s=>s.bestCombo>=5 },
  { id:'combo_8', name:'Combo Frenzy', desc:'Reach 8x combo', check:s=>s.bestCombo>=8 },
  { id:'combo_10', name:'Combo King', desc:'Reach 10x combo', check:s=>s.bestCombo>=10 },
  { id:'score_1k', name:'Score 1K', desc:'Score 1000+ in one game', check:s=>s.bestScore>=1000 },
  { id:'score_5k', name:'Score 5K', desc:'Score 5000+ in one game', check:s=>s.bestScore>=5000 },
  { id:'score_10k', name:'Score Legend', desc:'Score 10000+ in one game', check:s=>s.bestScore>=10000 },
  { id:'easy_clear', name:'Easy Breeze', desc:'Solve a 5x5 puzzle', check:s=>s.easySolves>=1 },
  { id:'medium_clear', name:'Stepping Up', desc:'Solve a 10x10 puzzle', check:s=>s.mediumSolves>=1 },
  { id:'ten_games', name:'Regular', desc:'Play 10 games', check:s=>s.totalGames>=10 },
  { id:'fifty_games', name:'Dedicated', desc:'Play 50 games', check:s=>s.totalGames>=50 },
  { id:'ten_easy', name:'Easy Expert', desc:'Solve 10 easy puzzles', check:s=>s.easySolves>=10 },
  { id:'five_medium', name:'Medium Master', desc:'Solve 5 medium puzzles', check:s=>s.mediumSolves>=5 },
  { id:'all_easy', name:'Easy Complete', desc:'Solve all 5x5 puzzles', check:s=>s.solvedPuzzles.size>=10 && PUZZLES_5.every(p=>s.solvedPuzzles.has(p.name)) },
  { id:'all_medium', name:'Medium Complete', desc:'Solve all 10x10 puzzles', check:s=>s.solvedPuzzles.size>=20 },
  { id:'hint_used', name:'Hint Seeker', desc:'Use a hint', check:s=>s.hintCount>=1 },
  { id:'no_hints', name:'Pure Logic', desc:'Solve 5 puzzles without hints', check:s=>s.totalSolves>=5 },
  { id:'speed_60', name:'Speed Solver', desc:'Solve in under 60 seconds', check:s=>s.fastestSolve<=60 },
  { id:'speed_30', name:'Lightning', desc:'Solve in under 30 seconds', check:s=>s.fastestSolve<=30 },
  { id:'daily_done', name:'Daily Player', desc:'Complete a daily challenge', check:s=>s.lastDaily!=='' },
  { id:'daily_3', name:'Daily Streak', desc:'3-day daily streak', check:s=>s.dailyStreak>=3 },
  { id:'daily_7', name:'Weekly Warrior', desc:'7-day daily streak', check:s=>s.dailyStreak>=7 },
  { id:'skin_unlock', name:'Fashionista', desc:'Unlock a new skin', check:s=>SKINS.some((sk,i)=>i>0&&sk.req(s)) },
  { id:'theme_all', name:'Theme Tourist', desc:'Try all themes', check:()=>false },
  { id:'mode_3', name:'Mode Explorer', desc:'Play 3 different modes', check:s=>s.modesPlayed.size>=3 },
  { id:'mode_all', name:'Mode Master', desc:'Play all 7 modes', check:s=>s.modesPlayed.size>=7 },
  { id:'level_5', name:'Apprentice', desc:'Reach Level 5', check:s=>s.level>=5 },
  { id:'level_10', name:'Adept', desc:'Reach Level 10', check:s=>s.level>=10 },
  { id:'level_25', name:'Expert', desc:'Reach Level 25', check:s=>s.level>=25 },
  { id:'level_50', name:'Grandmaster', desc:'Reach Level 50', check:s=>s.level>=50 },
  { id:'play_1h', name:'Time Invested', desc:'Play for 1 hour total', check:s=>s.playTime>=3600 },
  { id:'zero_mistakes_medium', name:'Precision Master', desc:'Perfect solve on 10x10', check:()=>false },
];

// ============================================================
// AUDIO MANAGER
// ============================================================
class AudioManager {
  ctx: AudioContext | null = null;
  masterGain!: GainNode; sfxGain!: GainNode; musicGain!: GainNode;
  droneOscs: OscillatorNode[] = [];
  init() {
    this.ctx = new AudioContext();
    this.masterGain = this.ctx.createGain(); this.masterGain.connect(this.ctx.destination);
    this.sfxGain = this.ctx.createGain(); this.sfxGain.connect(this.masterGain);
    this.musicGain = this.ctx.createGain(); this.musicGain.connect(this.masterGain);
    this.setVol(save.masterVol, save.sfxVol, save.musicVol);
  }
  setVol(m: number, s: number, mu: number) {
    if (!this.ctx) return;
    this.masterGain.gain.setValueAtTime(m, this.ctx.currentTime);
    this.sfxGain.gain.setValueAtTime(s, this.ctx.currentTime);
    this.musicGain.gain.setValueAtTime(mu, this.ctx.currentTime);
  }
  ensure() { if (!this.ctx) this.init(); if (this.ctx?.state==='suspended') this.ctx.resume(); }
  private tone(freq: number, type: OscillatorType, dur: number, vol: number, dest?: GainNode) {
    if (!this.ctx) return;
    const o = this.ctx.createOscillator(); const g = this.ctx.createGain();
    o.type = type; o.frequency.value = freq * (0.97 + Math.random() * 0.06);
    g.gain.setValueAtTime(vol, this.ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur);
    o.connect(g); g.connect(dest || this.sfxGain);
    o.start(); o.stop(this.ctx.currentTime + dur);
  }
  fill() { this.tone(880, 'sine', 0.15, 0.3); this.tone(1100, 'triangle', 0.1, 0.15); }
  mark() { this.tone(440, 'square', 0.08, 0.15); }
  unfill() { this.tone(330, 'triangle', 0.1, 0.2); }
  mistake() { this.tone(220, 'sawtooth', 0.3, 0.25); this.tone(180, 'square', 0.25, 0.15); }
  solve() {
    if (!this.ctx) return;
    [660,880,1100,1320,1540].forEach((f,i) => {
      setTimeout(() => this.tone(f, 'sine', 0.3, 0.25), i * 80);
    });
  }
  combo(level: number) {
    const base = 660 + level * 110;
    this.tone(base, 'triangle', 0.2, 0.2);
    setTimeout(() => this.tone(base * 1.25, 'triangle', 0.15, 0.15), 60);
  }
  click() { this.tone(1000, 'sine', 0.05, 0.15); }
  countdown() { this.tone(550, 'sine', 0.15, 0.2); }
  go() { this.tone(880, 'sine', 0.25, 0.3); }
  hint() { this.tone(660, 'sine', 0.15, 0.2); this.tone(880, 'sine', 0.15, 0.15); }
  achievement() {
    [880,1100,1320,1540,1760].forEach((f,i) =>
      setTimeout(() => this.tone(f, 'sine', 0.25, 0.2), i * 70));
  }
  levelUp() {
    [440,550,660,770,880,1100].forEach((f,i) =>
      setTimeout(() => this.tone(f, 'triangle', 0.3, 0.2), i * 60));
  }
  startDrone() {
    if (!this.ctx) return;
    const freqs = [55, 82.5, 110];
    freqs.forEach(f => {
      const o = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      o.type = f === 82.5 ? 'triangle' : 'sine';
      o.frequency.value = f;
      const lfo = this.ctx!.createOscillator();
      const lfoGain = this.ctx!.createGain();
      lfo.frequency.value = 0.15; lfoGain.gain.value = 0.03;
      lfo.connect(lfoGain); lfoGain.connect(g.gain);
      g.gain.value = 0.06;
      const lp = this.ctx!.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 400;
      o.connect(lp); lp.connect(g); g.connect(this.musicGain);
      o.start(); lfo.start();
      this.droneOscs.push(o);
    });
  }
}
const audio = new AudioManager();

// ============================================================
// GAME MODE & STATE
// ============================================================
type GameMode = 'campaign'|'freeplay'|'timed'|'zen'|'daily'|'practice'|'speedrun';
const MODE_NAMES: Record<GameMode, string> = {
  campaign:'Campaign', freeplay:'Free Play', timed:'Timed', zen:'Zen',
  daily:'Daily Challenge', practice:'Practice', speedrun:'Speed Run',
};

interface ActiveGame {
  puzzle: PuzzleDef;
  solution: boolean[][];
  clues: { rows: number[][]; cols: number[][] };
  cells: CellState[][];
  size: number;
  mistakes: number;
  score: number;
  combo: number;
  maxCombo: number;
  startTime: number;
  elapsed: number;
  timeLimit: number; // 0 = no limit
  hintsUsed: number;
  mode: GameMode;
  completed: boolean;
  puzzleIdx: number;
}

let save = loadSave();
let game: ActiveGame | null = null;
let screen: GameScreen = 'title';
let selectedMode: GameMode = 'campaign';
let selectedDifficulty: 'easy' | 'medium' = 'easy';
let puzzleListPage = 0;
let achievementPage = 0;

// ============================================================
// SEEDED RNG FOR DAILY
// ============================================================
function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function getDailySeed(): number {
  const d = new Date();
  return d.getFullYear() * 10000 + (d.getMonth()+1) * 100 + d.getDate();
}

// ============================================================
// GET PUZZLES
// ============================================================
function getPuzzleList(): PuzzleDef[] {
  if (selectedDifficulty === 'easy') return PUZZLES_5;
  return PUZZLES_10;
}
function getDailyPuzzle(): PuzzleDef {
  const rng = mulberry32(getDailySeed());
  const all = [...PUZZLES_5, ...PUZZLES_10];
  return all[Math.floor(rng() * all.length)];
}

// ============================================================
// START / END GAME
// ============================================================
function startGame(puzzle: PuzzleDef, mode: GameMode, idx: number) {
  const solution = parsePuzzle(puzzle);
  const size = solution.length;
  const cells: CellState[][] = [];
  for (let r = 0; r < size; r++) cells.push(new Array(size).fill(CellState.Empty));
  game = {
    puzzle, solution, clues: computeClues(solution), cells, size,
    mistakes: 0, score: 0, combo: 0, maxCombo: 0,
    startTime: Date.now(), elapsed: 0,
    timeLimit: mode === 'timed' ? (size <= 5 ? 120 : 300) : 0,
    hintsUsed: 0, mode, completed: false, puzzleIdx: idx,
  };
  save.modesPlayed.add(mode);
  save.totalGames++;
  saveSave(save);
}

function endGame(won: boolean) {
  if (!game) return;
  game.completed = true;
  const elapsed = game.elapsed;
  if (won) {
    save.totalSolves++;
    save.solvedPuzzles.add(game.puzzle.name);
    if (game.size <= 5) save.easySolves++;
    else save.mediumSolves++;
    if (game.mistakes === 0) {
      save.perfectSolves++;
      if (game.size >= 10) {
        // Check zero_mistakes_medium
        ACHIEVEMENTS.find(a=>a.id==='zero_mistakes_medium')!.check = s=>s.perfectSolves>=1&&s.mediumSolves>=1;
      }
    }
    // Score: base + time bonus + combo bonus - mistake penalty
    const base = game.size * game.size * 10;
    const timeBonus = Math.max(0, Math.floor((game.timeLimit > 0 ? game.timeLimit - elapsed : 300 - elapsed) * 2));
    const comboBonus = game.maxCombo * 50;
    const mistakePenalty = game.mistakes * 100;
    game.score = Math.max(0, base + timeBonus + comboBonus - mistakePenalty);
    save.totalScore += game.score;
    if (game.score > save.bestScore) save.bestScore = game.score;
    if (game.maxCombo > save.bestCombo) save.bestCombo = game.maxCombo;
    if (elapsed < save.fastestSolve) save.fastestSolve = elapsed;
    // Daily streak
    if (game.mode === 'daily') {
      const today = new Date().toISOString().slice(0, 10);
      if (save.lastDaily !== today) {
        const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
        save.dailyStreak = save.lastDaily === yesterday ? save.dailyStreak + 1 : 1;
        save.lastDaily = today;
      }
    }
    // XP
    const xpGain = Math.floor(game.score / 10) + game.size * 5;
    save.xp += xpGain;
    const xpNeeded = () => 100 + save.level * 50;
    while (save.xp >= xpNeeded() && save.level < 50) {
      save.xp -= xpNeeded();
      save.level++;
      audio.levelUp();
    }
    // Leaderboard
    save.leaderboard.push({
      score: game.score, puzzle: game.puzzle.name, mode: game.mode,
      time: elapsed, date: new Date().toISOString().slice(0, 10),
    });
    save.leaderboard.sort((a, b) => b.score - a.score);
    if (save.leaderboard.length > 20) save.leaderboard.length = 20;
    audio.solve();
  }
  saveSave(save);
  checkAchievements();
}

// ============================================================
// CELL INTERACTION
// ============================================================
function fillCell(r: number, c: number): boolean {
  if (!game || game.completed) return false;
  if (game.cells[r][c] === CellState.Filled) return false;
  if (game.cells[r][c] === CellState.Marked) {
    game.cells[r][c] = CellState.Empty;
    audio.unfill();
    return true;
  }
  if (game.solution[r][c]) {
    game.cells[r][c] = CellState.Filled;
    save.totalCells++;
    game.combo++;
    if (game.combo > game.maxCombo) game.maxCombo = game.combo;
    if (game.combo >= 3) audio.combo(game.combo);
    else audio.fill();
    // Check completion
    if (checkSolved()) {
      endGame(true);
    }
    return true;
  } else {
    // Mistake!
    if (game.mode !== 'zen' && game.mode !== 'practice') {
      game.mistakes++;
      save.totalMistakes++;
      game.combo = 0;
      audio.mistake();
    } else {
      // In zen/practice, just mark as X silently
      game.cells[r][c] = CellState.Marked;
      audio.mark();
    }
    return true;
  }
}

function markCell(r: number, c: number): boolean {
  if (!game || game.completed) return false;
  if (game.cells[r][c] === CellState.Filled) return false;
  if (game.cells[r][c] === CellState.Marked) {
    game.cells[r][c] = CellState.Empty;
    audio.unfill();
  } else {
    game.cells[r][c] = CellState.Marked;
    audio.mark();
  }
  return true;
}

function useHint(): boolean {
  if (!game || game.completed) return false;
  // Find a random unfilled correct cell
  const empty: [number, number][] = [];
  for (let r = 0; r < game.size; r++) {
    for (let c = 0; c < game.size; c++) {
      if (game.solution[r][c] && game.cells[r][c] !== CellState.Filled) {
        empty.push([r, c]);
      }
    }
  }
  if (empty.length === 0) return false;
  const [r, c] = empty[Math.floor(Math.random() * empty.length)];
  game.cells[r][c] = CellState.Filled;
  save.totalCells++;
  game.hintsUsed++;
  save.hintCount++;
  audio.hint();
  if (checkSolved()) endGame(true);
  return true;
}

function checkSolved(): boolean {
  if (!game) return false;
  for (let r = 0; r < game.size; r++) {
    for (let c = 0; c < game.size; c++) {
      if (game.solution[r][c] && game.cells[r][c] !== CellState.Filled) return false;
    }
  }
  return true;
}

// ============================================================
// ACHIEVEMENT CHECKING
// ============================================================
function checkAchievements() {
  let newUnlocks = 0;
  for (const a of ACHIEVEMENTS) {
    if (!save.achievements.has(a.id) && a.check(save)) {
      save.achievements.add(a.id);
      newUnlocks++;
      queueToast('Achievement: ' + a.name);
      audio.achievement();
    }
  }
  if (newUnlocks) saveSave(save);
}

// ============================================================
// TOAST SYSTEM
// ============================================================
const toastQueue: string[] = [];
let toastTimer = 0;
function queueToast(msg: string) { toastQueue.push(msg); }

// ============================================================
// PARTICLES
// ============================================================
interface Particle { mesh: Mesh; vx: number; vy: number; vz: number; life: number; maxLife: number; }
const particles: Particle[] = [];
const PARTICLE_POOL_SIZE = 150;
let particleGroup: Group;
const particleGeo = new SphereGeometry(0.008, 4, 4);

function initParticles(scene: Object3D) {
  particleGroup = new Group();
  scene.add(particleGroup);
  for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
    const mat = new MeshBasicMaterial({ color: 0x00ffff, transparent: true, blending: AdditiveBlending });
    const mesh = new Mesh(particleGeo, mat);
    mesh.visible = false;
    particleGroup.add(mesh);
    particles.push({ mesh, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0 });
  }
}

function spawnParticles(x: number, y: number, z: number, color: number, count: number) {
  let spawned = 0;
  for (const p of particles) {
    if (spawned >= count) break;
    if (p.life <= 0) {
      p.mesh.position.set(x, y, z);
      p.vx = (Math.random() - 0.5) * 2;
      p.vy = Math.random() * 2 + 0.5;
      p.vz = (Math.random() - 0.5) * 1;
      p.life = 0.6 + Math.random() * 0.4;
      p.maxLife = p.life;
      (p.mesh.material as MeshBasicMaterial).color.set(color);
      p.mesh.visible = true;
      spawned++;
    }
  }
}

function updateParticles(dt: number) {
  for (const p of particles) {
    if (p.life <= 0) continue;
    p.life -= dt;
    if (p.life <= 0) { p.mesh.visible = false; continue; }
    p.mesh.position.x += p.vx * dt;
    p.mesh.position.y += p.vy * dt;
    p.mesh.position.z += p.vz * dt;
    p.vy -= 3 * dt;
    const alpha = p.life / p.maxLife;
    (p.mesh.material as MeshBasicMaterial).opacity = alpha;
  }
}

// ============================================================
// 3D GRID
// ============================================================
let gridGroup: Group;
let cellMeshes: Mesh[][] = [];
let cellXMarks: Group[][] = [];
let hoverR = -1, hoverC = -1;
let clueRowEntities: any[] = [];
let clueColEntities: any[] = [];
const raycaster = new Raycaster();
const mouse = new Vector2();
let mouseDown = false;
let rightMouseDown = false;

function getTheme(): Theme { return THEMES[save.themeIdx]; }
function getSkin(): Skin { return SKINS[save.skinIdx]; }

function buildGrid(world: World) {
  if (gridGroup) { world.scene.remove(gridGroup); }
  gridGroup = new Group();
  world.scene.add(gridGroup);
  cellMeshes = [];
  cellXMarks = [];

  if (!game) return;
  const t = getTheme();
  const sk = getSkin();
  const size = game.size;
  const totalWidth = size * CELL_SPACING;
  const offsetX = -totalWidth / 2 + CELL_SPACING / 2;
  const offsetY = GRID_Y + totalWidth / 2 - CELL_SPACING / 2;

  // Grid background
  const bgGeo = new PlaneGeometry(totalWidth + 0.04, totalWidth + 0.04);
  const bgMat = new MeshBasicMaterial({ color: new Color(t.grid), transparent: true, opacity: 0.3 });
  const bgMesh = new Mesh(bgGeo, bgMat);
  bgMesh.position.set(0, GRID_Y, GRID_Z - 0.01);
  gridGroup.add(bgMesh);

  // Grid border
  const borderGeo = new EdgesGeometry(new BoxGeometry(totalWidth + 0.02, totalWidth + 0.02, 0.002));
  const borderMat = new LineBasicMaterial({ color: new Color(t.accent) });
  const border = new LineSegments(borderGeo, borderMat);
  border.position.set(0, GRID_Y, GRID_Z);
  gridGroup.add(border);

  // Grid section lines (every 5 cells for readability)
  const lineColor = new Color(t.accent);
  for (let i = 0; i <= size; i++) {
    const thick = i % 5 === 0 && size >= 10;
    const pts: number[] = [];
    // Horizontal line
    const yy = offsetY - i * CELL_SPACING + CELL_SPACING / 2 + CELL_GAP / 2;
    pts.push(-totalWidth / 2, yy, GRID_Z + 0.001, totalWidth / 2, yy, GRID_Z + 0.001);
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(pts, 3));
    const mat = new LineBasicMaterial({ color: lineColor, transparent: true, opacity: thick ? 0.5 : 0.15 });
    gridGroup.add(new LineSegments(geo, mat));
    // Vertical line
    const pts2: number[] = [];
    const xx = offsetX + i * CELL_SPACING - CELL_SPACING / 2 - CELL_GAP / 2;
    pts2.push(xx, GRID_Y - totalWidth / 2, GRID_Z + 0.001, xx, GRID_Y + totalWidth / 2, GRID_Z + 0.001);
    const geo2 = new BufferGeometry();
    geo2.setAttribute('position', new Float32BufferAttribute(pts2, 3));
    gridGroup.add(new LineSegments(geo2, new LineBasicMaterial({ color: lineColor, transparent: true, opacity: thick ? 0.5 : 0.15 })));
  }

  // Cells
  const cellGeo = new BoxGeometry(CELL_SIZE, CELL_SIZE, CELL_DEPTH);
  const emptyColor = new Color(t.empty);
  for (let r = 0; r < size; r++) {
    const row: Mesh[] = [];
    const xRow: Group[] = [];
    for (let c = 0; c < size; c++) {
      const mat = new MeshStandardMaterial({ color: emptyColor.clone(), emissive: emptyColor.clone(), emissiveIntensity: 0.2, metalness: 0.3, roughness: 0.7 });
      const mesh = new Mesh(cellGeo, mat);
      const x = offsetX + c * CELL_SPACING;
      const y = offsetY - r * CELL_SPACING;
      mesh.position.set(x, y, GRID_Z);
      mesh.userData = { row: r, col: c };
      gridGroup.add(mesh);
      row.push(mesh);
      // X mark (hidden by default)
      const xGroup = new Group();
      const xLen = CELL_SIZE * 0.6;
      const xThick = 0.003;
      const xGeo = new BoxGeometry(xLen, xThick, xThick);
      const xMat = new MeshBasicMaterial({ color: new Color(t.marked), transparent: true, opacity: 0.6 });
      const x1 = new Mesh(xGeo, xMat);
      x1.rotation.z = Math.PI / 4;
      const x2 = new Mesh(xGeo, xMat.clone());
      x2.rotation.z = -Math.PI / 4;
      xGroup.add(x1, x2);
      xGroup.position.set(x, y, GRID_Z + CELL_DEPTH);
      xGroup.visible = false;
      gridGroup.add(xGroup);
      xRow.push(xGroup);
    }
    cellMeshes.push(row);
    cellXMarks.push(xRow);
  }
}

function updateGridVisuals() {
  if (!game) return;
  const t = getTheme();
  const sk = getSkin();
  const filledColor = new Color(sk.color);
  const filledGlow = new Color(sk.glow);
  const emptyColor = new Color(t.empty);
  const markedColor = new Color(t.marked);
  const highlightColor = new Color(t.highlight);

  for (let r = 0; r < game.size; r++) {
    for (let c = 0; c < game.size; c++) {
      const mesh = cellMeshes[r]?.[c];
      if (!mesh) continue;
      const mat = mesh.material as MeshStandardMaterial;
      const state = game.cells[r][c];
      const isHover = r === hoverR && c === hoverC;

      if (state === CellState.Filled) {
        mat.color.copy(filledColor);
        mat.emissive.copy(filledGlow);
        mat.emissiveIntensity = isHover ? 1.0 : 0.6;
      } else if (state === CellState.Marked) {
        mat.color.copy(markedColor);
        mat.emissive.copy(markedColor);
        mat.emissiveIntensity = isHover ? 0.5 : 0.2;
      } else {
        mat.color.copy(isHover ? highlightColor : emptyColor);
        mat.emissive.copy(isHover ? highlightColor : emptyColor);
        mat.emissiveIntensity = isHover ? 0.4 : 0.1;
      }

      // X mark visibility
      if (cellXMarks[r]?.[c]) {
        cellXMarks[r][c].visible = state === CellState.Marked;
      }
    }
  }

  // Highlight active row/col
  if (hoverR >= 0 && hoverC >= 0) {
    for (let c = 0; c < game.size; c++) {
      if (c !== hoverC && game.cells[hoverR][c] === CellState.Empty) {
        const mat = cellMeshes[hoverR][c].material as MeshStandardMaterial;
        mat.emissiveIntensity = 0.2;
      }
    }
    for (let r = 0; r < game.size; r++) {
      if (r !== hoverR && game.cells[r][hoverC] === CellState.Empty) {
        const mat = cellMeshes[r][hoverC].material as MeshStandardMaterial;
        mat.emissiveIntensity = 0.2;
      }
    }
  }
}

// ============================================================
// HOLODECK ENVIRONMENT
// ============================================================
let envGroup: Group;
let floatingDecos: { mesh: Mesh; speed: number; bobSpeed: number; bobAmp: number; baseY: number }[] = [];
let ambientParticles: { mesh: Mesh; vx: number; vy: number; phase: number }[] = [];

function buildEnvironment(scene: Object3D) {
  envGroup = new Group();
  scene.add(envGroup);
  const t = getTheme();
  const gridColor = new Color(t.grid);
  const accentColor = new Color(t.accent);

  // Grid floor
  const floorSize = 20;
  for (let i = -floorSize; i <= floorSize; i++) {
    const pts: number[] = [i, 0, -floorSize, i, 0, floorSize];
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(pts, 3));
    envGroup.add(new LineSegments(geo, new LineBasicMaterial({ color: gridColor, transparent: true, opacity: 0.15 })));
    const pts2: number[] = [-floorSize, 0, i, floorSize, 0, i];
    const geo2 = new BufferGeometry();
    geo2.setAttribute('position', new Float32BufferAttribute(pts2, 3));
    envGroup.add(new LineSegments(geo2, new LineBasicMaterial({ color: gridColor, transparent: true, opacity: 0.15 })));
  }

  // Grid ceiling
  for (let i = -floorSize; i <= floorSize; i++) {
    const pts: number[] = [i, 4, -floorSize, i, 4, floorSize];
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(pts, 3));
    envGroup.add(new LineSegments(geo, new LineBasicMaterial({ color: gridColor, transparent: true, opacity: 0.08 })));
    const pts2: number[] = [-floorSize, 4, i, floorSize, 4, i];
    const geo2 = new BufferGeometry();
    geo2.setAttribute('position', new Float32BufferAttribute(pts2, 3));
    envGroup.add(new LineSegments(geo2, new LineBasicMaterial({ color: gridColor, transparent: true, opacity: 0.08 })));
  }

  // Floating decorations
  floatingDecos = [];
  const decoGeos = [
    new TorusGeometry(0.15, 0.03, 6, 12),
    new BoxGeometry(0.2, 0.2, 0.2),
    new SphereGeometry(0.12, 8, 8),
    new ConeGeometry(0.1, 0.2, 6),
  ];
  for (let i = 0; i < 14; i++) {
    const geo = decoGeos[i % decoGeos.length];
    const mat = new MeshBasicMaterial({ color: accentColor, wireframe: true, transparent: true, opacity: 0.15 });
    const mesh = new Mesh(geo, mat);
    const angle = (i / 14) * Math.PI * 2;
    const dist = 4 + Math.random() * 6;
    mesh.position.set(Math.cos(angle) * dist, 1 + Math.random() * 2.5, Math.sin(angle) * dist - 3);
    envGroup.add(mesh);
    floatingDecos.push({ mesh, speed: 0.2 + Math.random() * 0.4, bobSpeed: 0.3 + Math.random() * 0.3, bobAmp: 0.1 + Math.random() * 0.15, baseY: mesh.position.y });
  }

  // Ambient particles
  ambientParticles = [];
  const pGeo = new SphereGeometry(0.005, 4, 4);
  for (let i = 0; i < 40; i++) {
    const mat = new MeshBasicMaterial({ color: accentColor, transparent: true, opacity: 0.2, blending: AdditiveBlending });
    const mesh = new Mesh(pGeo, mat);
    mesh.position.set((Math.random()-0.5)*16, Math.random()*3.5+0.3, (Math.random()-0.5)*16-3);
    envGroup.add(mesh);
    ambientParticles.push({ mesh, vx: (Math.random()-0.5)*0.1, vy: (Math.random()-0.5)*0.05, phase: Math.random()*Math.PI*2 });
  }

  // Lights
  const ambient = new AmbientLight(0x111122, 0.4);
  envGroup.add(ambient);
  const dir = new DirectionalLight(0xffffff, 0.3);
  dir.position.set(2, 4, 1);
  envGroup.add(dir);
  const accentLight1 = new PointLight(new Color(t.accent).getHex(), 1, 15);
  accentLight1.position.set(-3, 2.5, -1);
  envGroup.add(accentLight1);
  const accentLight2 = new PointLight(0xff00ff, 0.5, 10);
  accentLight2.position.set(3, 2, -3);
  envGroup.add(accentLight2);
}

function updateEnvironment(time: number) {
  for (const d of floatingDecos) {
    d.mesh.rotation.x += d.speed * 0.01;
    d.mesh.rotation.y += d.speed * 0.015;
    d.mesh.position.y = d.baseY + Math.sin(time * d.bobSpeed) * d.bobAmp;
  }
  for (const p of ambientParticles) {
    p.mesh.position.x += p.vx * 0.01;
    p.mesh.position.y += p.vy * 0.01;
    (p.mesh.material as MeshBasicMaterial).opacity = 0.15 + 0.1 * Math.sin(time * 0.5 + p.phase);
    if (p.mesh.position.x > 8) p.mesh.position.x = -8;
    if (p.mesh.position.x < -8) p.mesh.position.x = 8;
    if (p.mesh.position.y > 3.8) p.mesh.position.y = 0.3;
    if (p.mesh.position.y < 0.3) p.mesh.position.y = 3.8;
  }
}

// ============================================================
// CLUE DISPLAY PANELS
// ============================================================
function buildClueEntities(world: World) {
  // Clean up old clue entities
  for (const e of clueRowEntities) { if (e?.object3D) world.scene.remove(e.object3D); }
  for (const e of clueColEntities) { if (e?.object3D) world.scene.remove(e.object3D); }
  clueRowEntities = [];
  clueColEntities = [];
  // Clues are displayed via PanelUI panels: rowclues and colclues
  // These are updated in the UI system
}

// ============================================================
// UI HELPER
// ============================================================
const getDoc = (e: any) => e?.getValue?.(PanelDocument, 'document') as UIKitDocument | undefined;
const setText = (e: any, id: string, text: string) => {
  const doc = getDoc(e);
  if (!doc) return;
  const el = doc.getElementById(id) as UIKit.Text | undefined;
  el?.setProperties({ text });
};
const setVis = (e: any, id: string, vis: boolean) => {
  const doc = getDoc(e);
  if (!doc) return;
  const el = doc.getElementById(id) as UIKit.Text | undefined;
  el?.setProperties({ opacity: vis ? 1 : 0 });
};

// ============================================================
// FORMAT TIME
// ============================================================
function fmtTime(s: number): string {
  const m = Math.floor(s / 60);
  const ss = Math.floor(s % 60);
  return m + ':' + (ss < 10 ? '0' : '') + ss;
}

// ============================================================
// SCREEN MANAGEMENT
// ============================================================
function setScreen(s: GameScreen) {
  screen = s;
  screenChanged = true;
}
let screenChanged = true;

// ============================================================
// MAIN GAME SYSTEM
// ============================================================
let worldRef: World;
let countdownValue = 3;
let countdownTimer = 0;
let pendingPuzzle: PuzzleDef | null = null;
let pendingMode: GameMode = 'campaign';
let pendingIdx = 0;

class GameSystem extends createSystem({
  menu: { required: [PanelUI, PanelDocument], where: [eq(PanelUI, 'config', './ui/menu.json')] },
  modesel: { required: [PanelUI, PanelDocument], where: [eq(PanelUI, 'config', './ui/modeselect.json')] },
  diff: { required: [PanelUI, PanelDocument], where: [eq(PanelUI, 'config', './ui/difficulty.json')] },
  puzzsel: { required: [PanelUI, PanelDocument], where: [eq(PanelUI, 'config', './ui/puzzleselect.json')] },
  hud: { required: [PanelUI, PanelDocument], where: [eq(PanelUI, 'config', './ui/hud.json')] },
  rowclues: { required: [PanelUI, PanelDocument], where: [eq(PanelUI, 'config', './ui/rowclues.json')] },
  colclues: { required: [PanelUI, PanelDocument], where: [eq(PanelUI, 'config', './ui/colclues.json')] },
  pause: { required: [PanelUI, PanelDocument], where: [eq(PanelUI, 'config', './ui/pause.json')] },
  gameover: { required: [PanelUI, PanelDocument], where: [eq(PanelUI, 'config', './ui/gameover.json')] },
  lb: { required: [PanelUI, PanelDocument], where: [eq(PanelUI, 'config', './ui/leaderboard.json')] },
  ach: { required: [PanelUI, PanelDocument], where: [eq(PanelUI, 'config', './ui/achievements.json')] },
  stats: { required: [PanelUI, PanelDocument], where: [eq(PanelUI, 'config', './ui/stats.json')] },
  settings: { required: [PanelUI, PanelDocument], where: [eq(PanelUI, 'config', './ui/settings.json')] },
  help: { required: [PanelUI, PanelDocument], where: [eq(PanelUI, 'config', './ui/help.json')] },
  toast: { required: [PanelUI, PanelDocument], where: [eq(PanelUI, 'config', './ui/toast.json')] },
  skins: { required: [PanelUI, PanelDocument], where: [eq(PanelUI, 'config', './ui/skins.json')] },
  countdown: { required: [PanelUI, PanelDocument], where: [eq(PanelUI, 'config', './ui/countdown.json')] },
}) {
  // Entity refs after qualify
  menuE: any = null; modeE: any = null; diffE: any = null; puzzE: any = null;
  hudE: any = null; rowE: any = null; colE: any = null; pauseE: any = null;
  goE: any = null; lbE: any = null; achE: any = null; statsE: any = null;
  settE: any = null; helpE: any = null; toastE: any = null; skinsE: any = null;
  cdE: any = null;

  init() {
    const w = this.world as World;
    worldRef = w;

    // Wire all panel qualify events
    this.queries.menu.subscribe('qualify', e => { this.menuE = e; this.wireMenu(e); });
    this.queries.modesel.subscribe('qualify', e => { this.modeE = e; this.wireModeSelect(e); });
    this.queries.diff.subscribe('qualify', e => { this.diffE = e; this.wireDifficulty(e); });
    this.queries.puzzsel.subscribe('qualify', e => { this.puzzE = e; this.wirePuzzleSelect(e); });
    this.queries.hud.subscribe('qualify', e => { this.hudE = e; this.wireHud(e); });
    this.queries.rowclues.subscribe('qualify', e => { this.rowE = e; });
    this.queries.colclues.subscribe('qualify', e => { this.colE = e; });
    this.queries.pause.subscribe('qualify', e => { this.pauseE = e; this.wirePause(e); });
    this.queries.gameover.subscribe('qualify', e => { this.goE = e; this.wireGameOver(e); });
    this.queries.lb.subscribe('qualify', e => { this.lbE = e; this.wireLeaderboard(e); });
    this.queries.ach.subscribe('qualify', e => { this.achE = e; this.wireAchievements(e); });
    this.queries.stats.subscribe('qualify', e => { this.statsE = e; });
    this.queries.settings.subscribe('qualify', e => { this.settE = e; this.wireSettings(e); });
    this.queries.help.subscribe('qualify', e => { this.helpE = e; this.wireHelp(e); });
    this.queries.toast.subscribe('qualify', e => { this.toastE = e; });
    this.queries.skins.subscribe('qualify', e => { this.skinsE = e; this.wireSkins(e); });
    this.queries.countdown.subscribe('qualify', e => { this.cdE = e; });

    // Mouse events
    const canvas = w.renderer.domElement;
    canvas.addEventListener('mousemove', (ev: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      mouse.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    });
    canvas.addEventListener('mousedown', (ev: MouseEvent) => {
      audio.ensure();
      if (ev.button === 0) mouseDown = true;
      if (ev.button === 2) rightMouseDown = true;
    });
    canvas.addEventListener('contextmenu', (ev: Event) => ev.preventDefault());
  }

  // ---- WIRE PANELS ----
  wireMenu(e: any) {
    const doc = getDoc(e); if (!doc) return;
    const btn = (id: string, fn: () => void) => {
      const el = doc.getElementById(id) as UIKit.Text | undefined;
      el?.addEventListener('click', () => { audio.click(); fn(); });
    };
    btn('btn-play', () => setScreen('modeselect'));
    btn('btn-scores', () => { this.updateLeaderboard(); setScreen('leaderboard'); });
    btn('btn-achievements', () => { achievementPage = 0; this.updateAchievements(); setScreen('achievements'); });
    btn('btn-stats', () => { this.updateStats(); setScreen('stats'); });
    btn('btn-skins', () => { this.updateSkins(); setScreen('skins'); });
    btn('btn-settings', () => { this.updateSettings(); setScreen('settings'); });
    btn('btn-help', () => setScreen('help'));
  }
  wireModeSelect(e: any) {
    const doc = getDoc(e); if (!doc) return;
    const btn = (id: string, fn: () => void) => {
      const el = doc.getElementById(id) as UIKit.Text | undefined;
      el?.addEventListener('click', () => { audio.click(); fn(); });
    };
    btn('btn-campaign', () => { selectedMode = 'campaign'; setScreen('difficulty'); });
    btn('btn-freeplay', () => { selectedMode = 'freeplay'; setScreen('difficulty'); });
    btn('btn-timed', () => { selectedMode = 'timed'; setScreen('difficulty'); });
    btn('btn-zen', () => { selectedMode = 'zen'; setScreen('difficulty'); });
    btn('btn-daily', () => { selectedMode = 'daily'; this.startDaily(); });
    btn('btn-practice', () => { selectedMode = 'practice'; selectedDifficulty = 'easy'; this.goToPuzzleSelect(); });
    btn('btn-speedrun', () => { selectedMode = 'speedrun'; setScreen('difficulty'); });
    btn('btn-back-mode', () => setScreen('title'));
  }
  wireDifficulty(e: any) {
    const doc = getDoc(e); if (!doc) return;
    const btn = (id: string, fn: () => void) => {
      const el = doc.getElementById(id) as UIKit.Text | undefined;
      el?.addEventListener('click', () => { audio.click(); fn(); });
    };
    btn('btn-easy', () => { selectedDifficulty = 'easy'; this.goToPuzzleSelect(); });
    btn('btn-medium', () => { selectedDifficulty = 'medium'; this.goToPuzzleSelect(); });
    btn('btn-back-diff', () => setScreen('modeselect'));
  }
  wirePuzzleSelect(e: any) {
    const doc = getDoc(e); if (!doc) return;
    const btn = (id: string, fn: () => void) => {
      const el = doc.getElementById(id) as UIKit.Text | undefined;
      el?.addEventListener('click', () => { audio.click(); fn(); });
    };
    for (let i = 0; i < 10; i++) {
      const idx = i;
      btn('btn-puz-' + i, () => {
        const list = getPuzzleList();
        const realIdx = puzzleListPage * 10 + idx;
        if (realIdx < list.length) {
          this.beginPuzzle(list[realIdx], selectedMode, realIdx);
        }
      });
    }
    btn('btn-back-puz', () => setScreen('difficulty'));
  }
  wireHud(e: any) {
    const doc = getDoc(e); if (!doc) return;
    const btn = (id: string, fn: () => void) => {
      const el = doc.getElementById(id) as UIKit.Text | undefined;
      el?.addEventListener('click', () => { audio.click(); fn(); });
    };
    btn('btn-hint', () => useHint());
  }
  wirePause(e: any) {
    const doc = getDoc(e); if (!doc) return;
    const btn = (id: string, fn: () => void) => {
      const el = doc.getElementById(id) as UIKit.Text | undefined;
      el?.addEventListener('click', () => { audio.click(); fn(); });
    };
    btn('btn-resume', () => setScreen('playing'));
    btn('btn-quit', () => { game = null; setScreen('title'); });
  }
  wireGameOver(e: any) {
    const doc = getDoc(e); if (!doc) return;
    const btn = (id: string, fn: () => void) => {
      const el = doc.getElementById(id) as UIKit.Text | undefined;
      el?.addEventListener('click', () => { audio.click(); fn(); });
    };
    btn('btn-rematch', () => {
      if (game) this.beginPuzzle(game.puzzle, game.mode, game.puzzleIdx);
    });
    btn('btn-menu', () => { game = null; setScreen('title'); });
    btn('btn-next', () => {
      if (!game) return;
      const list = getPuzzleList();
      const nextIdx = game.puzzleIdx + 1;
      if (nextIdx < list.length) {
        this.beginPuzzle(list[nextIdx], game.mode, nextIdx);
      } else { game = null; setScreen('title'); }
    });
  }
  wireLeaderboard(e: any) {
    const doc = getDoc(e); if (!doc) return;
    const btn = (id: string, fn: () => void) => {
      const el = doc.getElementById(id) as UIKit.Text | undefined;
      el?.addEventListener('click', () => { audio.click(); fn(); });
    };
    btn('btn-back-lb', () => setScreen('title'));
  }
  wireAchievements(e: any) {
    const doc = getDoc(e); if (!doc) return;
    const btn = (id: string, fn: () => void) => {
      const el = doc.getElementById(id) as UIKit.Text | undefined;
      el?.addEventListener('click', () => { audio.click(); fn(); });
    };
    btn('btn-back-ach', () => setScreen('title'));
    btn('btn-ach-prev', () => { if (achievementPage > 0) { achievementPage--; this.updateAchievements(); } });
    btn('btn-ach-next', () => { if ((achievementPage + 1) * 15 < ACHIEVEMENTS.length) { achievementPage++; this.updateAchievements(); } });
  }
  wireSettings(e: any) {
    const doc = getDoc(e); if (!doc) return;
    const btn = (id: string, fn: () => void) => {
      const el = doc.getElementById(id) as UIKit.Text | undefined;
      el?.addEventListener('click', () => { audio.click(); fn(); });
    };
    btn('btn-master-up', () => { save.masterVol = Math.min(1, save.masterVol + 0.1); this.applyVol(); });
    btn('btn-master-dn', () => { save.masterVol = Math.max(0, save.masterVol - 0.1); this.applyVol(); });
    btn('btn-sfx-up', () => { save.sfxVol = Math.min(1, save.sfxVol + 0.1); this.applyVol(); });
    btn('btn-sfx-dn', () => { save.sfxVol = Math.max(0, save.sfxVol - 0.1); this.applyVol(); });
    btn('btn-music-up', () => { save.musicVol = Math.min(1, save.musicVol + 0.1); this.applyVol(); });
    btn('btn-music-dn', () => { save.musicVol = Math.max(0, save.musicVol - 0.1); this.applyVol(); });
    btn('btn-theme-prev', () => { save.themeIdx = (save.themeIdx - 1 + THEMES.length) % THEMES.length; saveSave(save); this.updateSettings(); });
    btn('btn-theme-next', () => { save.themeIdx = (save.themeIdx + 1) % THEMES.length; saveSave(save); this.updateSettings(); });
    btn('btn-back-sett', () => setScreen('title'));
  }
  wireHelp(e: any) {
    const doc = getDoc(e); if (!doc) return;
    (doc.getElementById('btn-back-help') as UIKit.Text | undefined)?.addEventListener('click', () => { audio.click(); setScreen('title'); });
  }
  wireSkins(e: any) {
    const doc = getDoc(e); if (!doc) return;
    const btn = (id: string, fn: () => void) => {
      const el = doc.getElementById(id) as UIKit.Text | undefined;
      el?.addEventListener('click', () => { audio.click(); fn(); });
    };
    for (let i = 0; i < 8; i++) {
      const idx = i;
      btn('btn-skin-' + i, () => {
        if (SKINS[idx].req(save)) { save.skinIdx = idx; saveSave(save); this.updateSkins(); }
      });
    }
    btn('btn-back-skins', () => setScreen('title'));
  }

  // ---- NAVIGATION ----
  goToPuzzleSelect() { puzzleListPage = 0; this.updatePuzzleSelect(); setScreen('puzzleselect'); }
  startDaily() {
    const p = getDailyPuzzle();
    this.beginPuzzle(p, 'daily', 0);
  }
  beginPuzzle(puzzle: PuzzleDef, mode: GameMode, idx: number) {
    pendingPuzzle = puzzle;
    pendingMode = mode;
    pendingIdx = idx;
    countdownValue = 3;
    countdownTimer = 0;
    setScreen('countdown');
  }
  actuallyStartGame() {
    if (!pendingPuzzle) return;
    startGame(pendingPuzzle, pendingMode, pendingIdx);
    buildGrid(worldRef);
    this.updateClues();
    pendingPuzzle = null;
    setScreen('playing');
  }

  // ---- UPDATE PANELS ----
  updateMenu() {
    if (!this.menuE) return;
    setText(this.menuE, 'level-text', 'Level ' + save.level);
  }
  updateModeSelect() { /* static labels */ }
  updateDifficulty() { /* static labels */ }
  updatePuzzleSelect() {
    if (!this.puzzE) return;
    const list = getPuzzleList();
    for (let i = 0; i < 10; i++) {
      const idx = puzzleListPage * 10 + i;
      if (idx < list.length) {
        const solved = save.solvedPuzzles.has(list[idx].name);
        setText(this.puzzE, 'puz-' + i, (solved ? '[*] ' : '[ ] ') + list[idx].name);
      } else {
        setText(this.puzzE, 'puz-' + i, '');
      }
    }
    setText(this.puzzE, 'page-info', 'Page ' + (puzzleListPage + 1));
  }
  updateHud() {
    if (!this.hudE || !game) return;
    game.elapsed = (Date.now() - game.startTime) / 1000;
    const timeStr = game.timeLimit > 0 ? fmtTime(Math.max(0, game.timeLimit - game.elapsed)) : fmtTime(game.elapsed);
    setText(this.hudE, 'time', timeStr);
    setText(this.hudE, 'mistakes', 'Mistakes: ' + game.mistakes);
    const filled = game.cells.flat().filter(c => c === CellState.Filled).length;
    const total = game.solution.flat().filter(c => c).length;
    const pct = total > 0 ? Math.floor(filled / total * 100) : 0;
    setText(this.hudE, 'progress', pct + '%');
    setText(this.hudE, 'combo', game.combo >= 2 ? 'x' + game.combo : '');
    setText(this.hudE, 'puzzle-name', game.puzzle.name + ' (' + game.size + 'x' + game.size + ')');
    setText(this.hudE, 'mode-name', MODE_NAMES[game.mode]);
    // Row/col clue for hovered cell
    if (hoverR >= 0 && hoverC >= 0) {
      setText(this.hudE, 'row-hint', 'Row: ' + game.clues.rows[hoverR].join(' '));
      setText(this.hudE, 'col-hint', 'Col: ' + game.clues.cols[hoverC].join(' '));
    } else {
      setText(this.hudE, 'row-hint', '');
      setText(this.hudE, 'col-hint', '');
    }
  }
  updateClues() {
    if (!game) return;
    // Update row clues panel
    if (this.rowE) {
      for (let r = 0; r < 10; r++) {
        if (r < game.size) {
          setText(this.rowE, 'r' + r, game.clues.rows[r].join(' '));
        } else {
          setText(this.rowE, 'r' + r, '');
        }
      }
    }
    // Update col clues panel
    if (this.colE) {
      for (let c = 0; c < 10; c++) {
        if (c < game.size) {
          setText(this.colE, 'c' + c, game.clues.cols[c].join(' '));
        } else {
          setText(this.colE, 'c' + c, '');
        }
      }
    }
  }
  updatePause() { /* static */ }
  updateGameOver() {
    if (!this.goE || !game) return;
    const won = game.completed && checkSolved();
    setText(this.goE, 'result-title', won ? 'SOLVED!' : 'TIME UP');
    setText(this.goE, 'result-puzzle', game.puzzle.name);
    setText(this.goE, 'result-score', 'Score: ' + game.score);
    setText(this.goE, 'result-time', 'Time: ' + fmtTime(game.elapsed));
    setText(this.goE, 'result-mistakes', 'Mistakes: ' + game.mistakes);
    setText(this.goE, 'result-combo', 'Best Combo: ' + game.maxCombo);
    setText(this.goE, 'result-hints', 'Hints: ' + game.hintsUsed);
    // Star rating
    const stars = game.mistakes === 0 ? 3 : game.mistakes <= 3 ? 2 : 1;
    setText(this.goE, 'result-stars', '* '.repeat(stars).trim());
  }
  updateLeaderboard() {
    if (!this.lbE) return;
    for (let i = 0; i < 10; i++) {
      if (i < save.leaderboard.length) {
        const e = save.leaderboard[i];
        setText(this.lbE, 'lb-' + i, '#' + (i+1) + '  ' + e.score + '  ' + e.puzzle + '  ' + e.mode + '  ' + fmtTime(e.time));
      } else {
        setText(this.lbE, 'lb-' + i, '');
      }
    }
  }
  updateAchievements() {
    if (!this.achE) return;
    const start = achievementPage * 15;
    for (let i = 0; i < 15; i++) {
      const idx = start + i;
      if (idx < ACHIEVEMENTS.length) {
        const a = ACHIEVEMENTS[idx];
        const unlocked = save.achievements.has(a.id);
        setText(this.achE, 'ach-' + i, (unlocked ? '[x] ' : '[ ] ') + a.name + ' - ' + a.desc);
      } else {
        setText(this.achE, 'ach-' + i, '');
      }
    }
    setText(this.achE, 'ach-page', 'Page ' + (achievementPage + 1) + '/' + Math.ceil(ACHIEVEMENTS.length / 15));
    setText(this.achE, 'ach-count', save.achievements.size + '/' + ACHIEVEMENTS.length);
  }
  updateStats() {
    if (!this.statsE) return;
    setText(this.statsE, 'stat-0', 'Games Played: ' + save.totalGames);
    setText(this.statsE, 'stat-1', 'Puzzles Solved: ' + save.totalSolves);
    setText(this.statsE, 'stat-2', 'Perfect Solves: ' + save.perfectSolves);
    setText(this.statsE, 'stat-3', 'Best Score: ' + save.bestScore);
    setText(this.statsE, 'stat-4', 'Total Cells: ' + save.totalCells);
    setText(this.statsE, 'stat-5', 'Best Combo: ' + save.bestCombo);
    setText(this.statsE, 'stat-6', 'Fastest Solve: ' + (save.fastestSolve < Infinity ? fmtTime(save.fastestSolve) : '--'));
    setText(this.statsE, 'stat-7', 'Play Time: ' + fmtTime(save.playTime));
    setText(this.statsE, 'stat-8', 'Daily Streak: ' + save.dailyStreak);
    setText(this.statsE, 'stat-9', 'Level: ' + save.level + ' (XP: ' + save.xp + ')');
  }
  updateSettings() {
    if (!this.settE) return;
    setText(this.settE, 'vol-master', 'Master: ' + Math.round(save.masterVol * 100) + '%');
    setText(this.settE, 'vol-sfx', 'SFX: ' + Math.round(save.sfxVol * 100) + '%');
    setText(this.settE, 'vol-music', 'Music: ' + Math.round(save.musicVol * 100) + '%');
    setText(this.settE, 'theme-name', THEMES[save.themeIdx].name);
  }
  updateSkins() {
    if (!this.skinsE) return;
    for (let i = 0; i < SKINS.length; i++) {
      const sk = SKINS[i];
      const unlocked = sk.req(save);
      const equipped = save.skinIdx === i;
      let label = sk.name;
      if (equipped) label += ' [ON]';
      else if (!unlocked) label += ' [' + sk.unlock + ']';
      setText(this.skinsE, 'skin-' + i, label);
    }
  }
  updateToast() {
    if (!this.toastE) return;
    if (toastTimer > 0) return;
    if (toastQueue.length > 0) {
      const msg = toastQueue.shift()!;
      setText(this.toastE, 'toast-text', msg);
      toastTimer = 2.5;
    } else {
      setText(this.toastE, 'toast-text', '');
    }
  }
  applyVol() {
    audio.setVol(save.masterVol, save.sfxVol, save.musicVol);
    saveSave(save);
    this.updateSettings();
  }

  // ---- VISIBILITY ----
  setPanelVisibility() {
    const vis = (e: any, show: boolean) => { if (e?.object3D) e.object3D.visible = show; };
    vis(this.menuE, screen === 'title');
    vis(this.modeE, screen === 'modeselect');
    vis(this.diffE, screen === 'difficulty');
    vis(this.puzzE, screen === 'puzzleselect');
    vis(this.hudE, screen === 'playing');
    vis(this.rowE, screen === 'playing');
    vis(this.colE, screen === 'playing');
    vis(this.pauseE, screen === 'paused');
    vis(this.goE, screen === 'gameover');
    vis(this.lbE, screen === 'leaderboard');
    vis(this.achE, screen === 'achievements');
    vis(this.statsE, screen === 'stats');
    vis(this.settE, screen === 'settings');
    vis(this.helpE, screen === 'help');
    vis(this.skinsE, screen === 'skins');
    vis(this.cdE, screen === 'countdown');
    // Grid visible only during play
    if (gridGroup) gridGroup.visible = (screen === 'playing' || screen === 'paused' || screen === 'gameover');
  }

  // ---- MAIN UPDATE ----
  update(delta: number, time: number) {
    const w = this.world as World;
    const inputMgr = (w as any).input as RuntimeInput;
    const kb = inputMgr?.keyboard;

    // Update environment
    updateEnvironment(time);
    updateParticles(delta);

    // Toast
    if (toastTimer > 0) { toastTimer -= delta; if (toastTimer <= 0) this.updateToast(); }
    else this.updateToast();

    // Countdown
    if (screen === 'countdown') {
      countdownTimer += delta;
      if (countdownTimer >= 1) {
        countdownTimer -= 1;
        countdownValue--;
        if (countdownValue > 0) {
          audio.countdown();
          if (this.cdE) setText(this.cdE, 'cd-text', '' + countdownValue);
        } else {
          audio.go();
          this.actuallyStartGame();
        }
      } else if (this.cdE) {
        setText(this.cdE, 'cd-text', countdownValue <= 0 ? 'SOLVE!' : '' + countdownValue);
      }
    }

    // Playing
    if (screen === 'playing' && game && !game.completed) {
      game.elapsed = (Date.now() - game.startTime) / 1000;
      save.playTime += delta;

      // Time limit check
      if (game.timeLimit > 0 && game.elapsed >= game.timeLimit) {
        endGame(false);
        this.updateGameOver();
        setScreen('gameover');
      }

      // Raycasting for cell hover
      raycaster.setFromCamera(mouse, w.camera);
      const targets = cellMeshes.flat();
      const hits = raycaster.intersectObjects(targets, false);
      hoverR = -1; hoverC = -1;
      if (hits.length > 0) {
        const ud = hits[0].object.userData;
        if (ud && ud.row !== undefined) {
          hoverR = ud.row;
          hoverC = ud.col;
        }
      }

      // Mouse input
      if (hoverR >= 0 && hoverC >= 0) {
        if (mouseDown) {
          fillCell(hoverR, hoverC);
          if (game.completed) { this.updateGameOver(); setScreen('gameover'); }
        }
        if (rightMouseDown) {
          markCell(hoverR, hoverC);
        }
      }
      mouseDown = false;
      rightMouseDown = false;

      // XR controller input
      if (inputMgr?.gamepads?.right?.getButtonDown('xr-standard-trigger')) {
        audio.ensure();
        if (hoverR >= 0 && hoverC >= 0) {
          fillCell(hoverR, hoverC);
          if (game?.completed) { this.updateGameOver(); setScreen('gameover'); }
        }
      }
      if (inputMgr?.gamepads?.right?.getButtonDown('xr-standard-squeeze')) {
        if (hoverR >= 0 && hoverC >= 0) markCell(hoverR, hoverC);
      }

      // Keyboard: ESC/P = pause, H = hint
      if (kb?.getKeyDown('Escape') || kb?.getKeyDown('KeyP')) setScreen('paused');
      if (kb?.getKeyDown('KeyH')) useHint();

      this.updateHud();
      updateGridVisuals();
    }

    // Paused: ESC to resume
    if (screen === 'paused') {
      if (kb?.getKeyDown('Escape') || kb?.getKeyDown('KeyP')) setScreen('playing');
    }
    // XR B button = pause/resume
    if (inputMgr?.gamepads?.right?.getButtonDown('b-button')) {
      if (screen === 'playing') setScreen('paused');
      else if (screen === 'paused') setScreen('playing');
    }

    // Game over: R = rematch, M = menu
    if (screen === 'gameover') {
      if (kb?.getKeyDown('KeyR') && game) this.beginPuzzle(game.puzzle, game.mode, game.puzzleIdx);
      if (kb?.getKeyDown('KeyM')) { game = null; setScreen('title'); }
    }

    // Panel visibility
    if (screenChanged) {
      this.setPanelVisibility();
      if (screen === 'title') this.updateMenu();
      screenChanged = false;
    }

    // Solve particle burst
    if (game?.completed && screen === 'gameover') {
      // one-time burst already triggered by audio.solve
    }
  }
}

// ============================================================
// WORLD SETUP
// ============================================================
async function main() {
  const container = document.getElementById('app')! as HTMLDivElement;
  const world = await World.create(container, {
    xr: { offer: 'once' },
    browserControls: true,
    canvasPointerEvents: true,
  } as any);

  // Fog
  const t = getTheme();
  world.scene.fog = new FogExp2(new Color(t.fog).getHex(), 0.04);
  world.scene.background = new Color(t.bg);

  // Environment
  buildEnvironment(world.scene);
  initParticles(world.scene);

  // Create all UI panel entities
  const panelConfigs = [
    { config: './ui/menu.json', pos: [0, 1.6, -3], scale: 0.002, screen: true },
    { config: './ui/modeselect.json', pos: [0, 1.6, -3], scale: 0.002, screen: true },
    { config: './ui/difficulty.json', pos: [0, 1.6, -3], scale: 0.002, screen: true },
    { config: './ui/puzzleselect.json', pos: [0, 1.6, -3], scale: 0.002, screen: true },
    { config: './ui/hud.json', pos: [0, 0.3, -0.6], scale: 0.001, follower: true },
    { config: './ui/rowclues.json', pos: [-0.55, 1.5, GRID_Z + 0.01], scale: 0.001, world: true },
    { config: './ui/colclues.json', pos: [0, 2.1, GRID_Z + 0.01], scale: 0.001, world: true },
    { config: './ui/pause.json', pos: [0, 1.6, -3], scale: 0.002, screen: true },
    { config: './ui/gameover.json', pos: [0, 1.6, -3], scale: 0.002, screen: true },
    { config: './ui/leaderboard.json', pos: [0, 1.6, -3], scale: 0.002, screen: true },
    { config: './ui/achievements.json', pos: [0, 1.6, -3], scale: 0.002, screen: true },
    { config: './ui/stats.json', pos: [0, 1.6, -3], scale: 0.002, screen: true },
    { config: './ui/settings.json', pos: [0, 1.6, -3], scale: 0.002, screen: true },
    { config: './ui/help.json', pos: [0, 1.6, -3], scale: 0.002, screen: true },
    { config: './ui/toast.json', pos: [0, 0.15, -0.5], scale: 0.001, follower: true },
    { config: './ui/skins.json', pos: [0, 1.6, -3], scale: 0.002, screen: true },
    { config: './ui/countdown.json', pos: [0, 0.1, -0.5], scale: 0.002, follower: true },
  ];

  for (const cfg of panelConfigs) {
    const entity = world.createTransformEntity();
    entity.addComponent(PanelUI, { config: cfg.config });
    if (cfg.follower) {
      entity.addComponent(Follower, { target: world.player.head });
    } else if (cfg.screen) {
      entity.addComponent(ScreenSpace, {});
    }
    if (entity.object3D) {
      entity.object3D.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
      entity.object3D.scale.setScalar(cfg.scale);
    }
  }

  // Register system
  world.registerSystem(GameSystem);

  // Start audio drone
  audio.ensure();
  audio.startDrone();
}

main().catch(console.error);
