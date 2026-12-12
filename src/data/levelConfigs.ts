import { WORLD_TILES_KEY } from '../world/worldTextures';
import type { LevelTemplate } from './levelData';
import {
  TMPL_SURFACE_OPS,
  TMPL_TRADE_LANES,
  TMPL_DEEP_FACILITY,
  TMPL_ORBITAL,
  TMPL_NEXUS_CORE,
} from './levelData';
import type { BossType } from '../entities/foes/bosses';
import type { RadioLineId } from './radioScript';

export type MusicTheme = 'surface' | 'trade-lanes' | 'deep-facility' | 'orbital' | 'nexus-core';
export type EnemyMix = 'balanced' | 'aerial' | 'ground-heavy' | 'elite' | 'boss-rush';

type MovingPlatformSpec = {
  x: number;
  y: number;
  width: number;
  axis: 'x' | 'y';
  travel: number;
  speed: number;
  startForward?: boolean;
};

export type LevelConfig = {
  nodeIndex: number;
  label: string;
  tilesetKey: string;
  template: LevelTemplate;
  waveCount: number;
  bossType: BossType;
  musicTheme: MusicTheme;
  enemyMix: EnemyMix;
  voidBottom: boolean;
  movingPlatforms: MovingPlatformSpec[];
  spawnCol?: number;
  spawnRow?: number;
  radioLines: RadioLineId[];
  bossWarning: RadioLineId;
  introLine: RadioLineId;
  winLine: RadioLineId;
};

export const LEVEL_CONFIGS: LevelConfig[] = [
  {
    nodeIndex: 0,
    label: 'LUNA / ION FRONT',
    tilesetKey: WORLD_TILES_KEY,
    template: TMPL_SURFACE_OPS,
    waveCount: 3,
    bossType: 'nexus-red',
    musicTheme: 'surface',
    enemyMix: 'balanced',
    voidBottom: false,
    movingPlatforms: [],
    radioLines: ['chat-survey-1', 'chat-dock-1', 'chat-control-1', 'chat-habitat-1', 'chat-survey-2'],
    bossWarning: 'surf-boss',
    introLine: 'tut-intro',
    winLine: 'surf-win',
  },

  {
    nodeIndex: 1,
    label: 'MARS / RED LINE',
    tilesetKey: 'industrial-tileset-blue',
    template: TMPL_TRADE_LANES,
    waveCount: 2,
    bossType: 'nexus-blue',
    musicTheme: 'trade-lanes',
    enemyMix: 'aerial',
    voidBottom: true,
    movingPlatforms: [
      { x: 1024, y: 690, width: 128, axis: 'y', travel: -176, speed: 88 },
      { x: 4224, y: 690, width: 128, axis: 'y', travel: -176, speed: 88, startForward: false },
    ],
    spawnCol: 8,
    spawnRow: 21,
    radioLines: ['lanes-w1', 'lanes-w2', 'lanes-w3', 'lanes-w4', 'lanes-w5'],
    bossWarning: 'lanes-boss',
    introLine: 'lanes-intro',
    winLine: 'lanes-win',
  },

  {
    nodeIndex: 2,
    label: 'NEPTUNE / BLACK TIDE',
    tilesetKey: 'industrial-tileset-violet',
    template: TMPL_DEEP_FACILITY,
    waveCount: 2,
    bossType: 'nexus-violet',
    musicTheme: 'deep-facility',
    enemyMix: 'ground-heavy',
    voidBottom: false,
    movingPlatforms: [{ x: 4690, y: 738, width: 128, axis: 'y', travel: -170, speed: 84 }],
    spawnCol: 9,
    spawnRow: 25,
    radioLines: ['deep-w1', 'deep-w2', 'deep-w3', 'deep-w4', 'deep-w5'],
    bossWarning: 'deep-boss',
    introLine: 'deep-intro',
    winLine: 'deep-win',
  },

  {
    nodeIndex: 3,
    label: 'JUPITER / VORTEX',
    tilesetKey: 'industrial-tileset-blue',
    template: TMPL_ORBITAL,
    waveCount: 2,
    bossType: 'nexus-cyan',
    musicTheme: 'orbital',
    enemyMix: 'elite',
    voidBottom: true,
    movingPlatforms: [
      { x: 1632, y: 680, width: 144, axis: 'x', travel: 160, speed: 92 },
      { x: 4896, y: 650, width: 144, axis: 'x', travel: 160, speed: 92, startForward: false },
    ],
    spawnCol: 9,
    spawnRow: 22,
    radioLines: ['orbit-w1', 'orbit-w2', 'orbit-w3', 'orbit-w4', 'orbit-w5'],
    bossWarning: 'orbit-boss',
    introLine: 'orbit-intro',
    winLine: 'orbit-win',
  },

  {
    nodeIndex: 4,
    label: 'IO / NEXUS',
    tilesetKey: 'industrial-tileset',
    template: TMPL_NEXUS_CORE,
    waveCount: 2,
    bossType: 'nexus-core',
    musicTheme: 'nexus-core',
    enemyMix: 'boss-rush',
    voidBottom: false,
    movingPlatforms: [],
    radioLines: ['nexus-w1', 'nexus-w2', 'nexus-w3', 'nexus-w4', 'nexus-w5'],
    bossWarning: 'nexus-boss',
    introLine: 'nexus-intro',
    winLine: 'nexus-win',
  },
];

export function spawnPoint(config: LevelConfig, defaultGroundY: number): { x: number; y: number } {
  const s = config.template.map?.spawn;
  if (s) return { x: s.col * 32 + 16, y: (s.row + 1) * 32 - 5 };
  return {
    x: config.spawnCol !== undefined ? config.spawnCol * 32 : 300,
    y: config.spawnRow !== undefined ? config.spawnRow * 32 - 4 : defaultGroundY - 5,
  };
}

export const NODE_GRAPH: { nextNodes: number[]; requiredNodes: number[] }[] = [
  { nextNodes: [1, 2], requiredNodes: [] },
  { nextNodes: [3], requiredNodes: [0] },
  { nextNodes: [3], requiredNodes: [0] },
  { nextNodes: [4], requiredNodes: [1, 2] },
  { nextNodes: [], requiredNodes: [3] },
];
