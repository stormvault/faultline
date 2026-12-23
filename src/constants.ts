import {SpriteConfig} from './utils/helper';

export const THEME = {
  bgObsidian: '#0E141B',
  bgPanel: '#121A24',
  bgNode: '#15202B',
  gridLine: '#1A2430',
  borderMuted: '#26384B',
  cyan: '#2DE2E6',
  emerald: '#38E58B',
  amber: '#F6AE2D',
  crimson: '#FF4D6D',
  violet: '#9B87F5',
  textPrimary: '#E6F1F8',
  textMuted: '#8AA0B4',
  fontDisplay: "'Space Grotesk', system-ui, sans-serif",
  fontMono: "'JetBrains Mono', ui-monospace, monospace",
  portRadius: 9,
  portSnapRadius: 36,
  cableWidth: 3.5,
  cableHitWidth: 22,
} as const;

export const CONFIG = {
  // Preserved template key
  playerSprite: {
    value: undefined as SpriteConfig | undefined,
    type: 'sprite',
    label: 'Player Sprite',
    group: 'Visuals',
  },

  // GAME
  title: {
    value: 'Faultline',
    type: 'string',
    label: 'Game Title',
    group: 'GAME',
  },
  baseCanvasWidth: {
    value: 1376,
    type: 'number',
    label: 'Base Canvas Width',
    group: 'GAME',
  },
  baseCanvasHeight: {
    value: 768,
    type: 'number',
    label: 'Base Canvas Height',
    group: 'GAME',
  },

  // SYSTEM
  targetFPS: {
    value: 60,
    type: 'number',
    label: 'Target FPS',
    group: 'SYSTEM',
  },
  stepMs: {
    value: 1000 / 60,
    type: 'number',
    label: 'Step MS',
    group: 'SYSTEM',
  },
  maxSubSteps: {
    value: 5,
    type: 'number',
    label: 'Max Sub Steps',
    group: 'SYSTEM',
  },

  // THEME
  backgroundColor: {
    value: '#0E141B',
    type: 'color',
    label: 'Background Color',
    group: 'THEME',
  },
  primaryColor: {
    value: '#2DE2E6',
    type: 'color',
    label: 'Primary Color',
    group: 'THEME',
  },
  fontFamily: {
    value: "'Space Grotesk', system-ui, sans-serif",
    type: 'string',
    label: 'Font Family',
    group: 'THEME',
  },

  // AUDIO
  defaultMusicVolume: {
    value: 0.18,
    type: 'number',
    label: 'Default Music Volume',
    group: 'AUDIO',
  },
  defaultSfxVolume: {
    value: 0.6,
    type: 'number',
    label: 'Default SFX Volume',
    group: 'AUDIO',
  },

  // RULES (impactful gameplay tunables)
  p99LimitMs: {
    value: 1800,
    type: 'number',
    label: 'p99 Latency Cap (ms)',
    group: 'Rules',
  },
  ticksPerWave: {
    value: 4,
    type: 'number',
    label: 'Fault Ticks Per Wave',
    group: 'Rules',
  },
  scenario1Budget: {
    value: 180,
    type: 'number',
    label: 'Scenario 1 Credits',
    group: 'Rules',
  },
  scenario2Budget: {
    value: 240,
    type: 'number',
    label: 'Scenario 2 Credits',
    group: 'Rules',
  },
  scenario3Budget: {
    value: 300,
    type: 'number',
    label: 'Scenario 3 Credits',
    group: 'Rules',
  },
  basePacketSpeed: {
    value: 0.48,
    type: 'number',
    label: 'Packet Flow Speed',
    group: 'Rules',
  },
  assistToleranceMs: {
    value: 250,
    type: 'number',
    label: 'Assist Latency Margin (ms)',
    group: 'Rules',
  },
  semanticProbeSeconds: {
    value: 8,
    type: 'number',
    label: 'Semantic Vise Timer (s)',
    group: 'Rules',
  },
  toneBreakerThreshold: {
    value: 0.4,
    type: 'number',
    label: 'Tone Fragility Cutoff',
    group: 'Rules',
  },
  causalBreakerDepth: {
    value: 2,
    type: 'number',
    label: 'Causal Depth Cutoff',
    group: 'Rules',
  },
  maxRetryTicks: {
    value: 3,
    type: 'number',
    label: 'Max Saturation Ticks',
    group: 'Rules',
  },

  // ASSETS (exact aspect ratios & logical draw sizes derived from read_assets_metadata)
  assetBgIncidentBridgeAspectRatio: {
    value: 1.792, // 1376 / 768
    type: 'number',
    label: 'Background Aspect Ratio',
    group: 'ASSETS',
  },
  assetBgIncidentBridgeWidth: {
    value: 1376,
    type: 'number',
    label: 'Background Width',
    group: 'ASSETS',
  },
  assetBgIncidentBridgeHeight: {
    value: 768,
    type: 'number',
    label: 'Background Height',
    group: 'ASSETS',
  },
  assetNodeIntakeAspectRatio: {
    value: 1.19,
    type: 'number',
    label: 'Intake Aspect Ratio',
    group: 'ASSETS',
  },
  assetNodeIntakeWidth: {
    value: 100,
    type: 'number',
    label: 'Intake Width',
    group: 'ASSETS',
  },
  assetNodeIntakeHeight: {
    value: 84,
    type: 'number',
    label: 'Intake Height',
    group: 'ASSETS',
  },
  assetNodeOrchestratorAspectRatio: {
    value: 0.843,
    type: 'number',
    label: 'Orchestrator Aspect Ratio',
    group: 'ASSETS',
  },
  assetNodeOrchestratorWidth: {
    value: 92,
    type: 'number',
    label: 'Orchestrator Width',
    group: 'ASSETS',
  },
  assetNodeOrchestratorHeight: {
    value: 109,
    type: 'number',
    label: 'Orchestrator Height',
    group: 'ASSETS',
  },
  assetNodeWorkerAspectRatio: {
    value: 1.019,
    type: 'number',
    label: 'Worker Aspect Ratio',
    group: 'ASSETS',
  },
  assetNodeWorkerWidth: {
    value: 90,
    type: 'number',
    label: 'Worker Width',
    group: 'ASSETS',
  },
  assetNodeWorkerHeight: {
    value: 88,
    type: 'number',
    label: 'Worker Height',
    group: 'ASSETS',
  },
  assetNodeVaultAspectRatio: {
    value: 1.021,
    type: 'number',
    label: 'Vault Aspect Ratio',
    group: 'ASSETS',
  },
  assetNodeVaultWidth: {
    value: 90,
    type: 'number',
    label: 'Vault Width',
    group: 'ASSETS',
  },
  assetNodeVaultHeight: {
    value: 88,
    type: 'number',
    label: 'Vault Height',
    group: 'ASSETS',
  },
  assetNodeVectorCacheAspectRatio: {
    value: 1.034,
    type: 'number',
    label: 'Vector Cache Aspect Ratio',
    group: 'ASSETS',
  },
  assetNodeVectorCacheWidth: {
    value: 92,
    type: 'number',
    label: 'Vector Cache Width',
    group: 'ASSETS',
  },
  assetNodeVectorCacheHeight: {
    value: 89,
    type: 'number',
    label: 'Vector Cache Height',
    group: 'ASSETS',
  },
  assetNodeWarehouseDbAspectRatio: {
    value: 1.026,
    type: 'number',
    label: 'Warehouse DB Aspect Ratio',
    group: 'ASSETS',
  },
  assetNodeWarehouseDbWidth: {
    value: 98,
    type: 'number',
    label: 'Warehouse DB Width',
    group: 'ASSETS',
  },
  assetNodeWarehouseDbHeight: {
    value: 95,
    type: 'number',
    label: 'Warehouse DB Height',
    group: 'ASSETS',
  },
  assetNodeSearchStoreAspectRatio: {
    value: 1.019,
    type: 'number',
    label: 'Search Store Aspect Ratio',
    group: 'ASSETS',
  },
  assetNodeSearchStoreWidth: {
    value: 88,
    type: 'number',
    label: 'Search Store Width',
    group: 'ASSETS',
  },
  assetNodeSearchStoreHeight: {
    value: 86,
    type: 'number',
    label: 'Search Store Height',
    group: 'ASSETS',
  },
  assetModToolProxyAspectRatio: {
    value: 1.024,
    type: 'number',
    label: 'Tool Proxy Aspect Ratio',
    group: 'ASSETS',
  },
  assetModPromptShieldAspectRatio: {
    value: 1.005,
    type: 'number',
    label: 'Prompt Shield Aspect Ratio',
    group: 'ASSETS',
  },
  assetModIsolatedSandboxAspectRatio: {
    value: 1.024,
    type: 'number',
    label: 'Isolated Sandbox Aspect Ratio',
    group: 'ASSETS',
  },
  assetModHumanGateAspectRatio: {
    value: 1.021,
    type: 'number',
    label: 'Human Gate Aspect Ratio',
    group: 'ASSETS',
  },
  assetModEvalGateAspectRatio: {
    value: 1.128,
    type: 'number',
    label: 'Eval Gate Aspect Ratio',
    group: 'ASSETS',
  },
  assetModFinopsTapAspectRatio: {
    value: 1.021,
    type: 'number',
    label: 'FinOps Tap Aspect Ratio',
    group: 'ASSETS',
  },
  assetPacketHealthyAspectRatio: {
    value: 1.024,
    type: 'number',
    label: 'Healthy Packet Aspect Ratio',
    group: 'ASSETS',
  },
  assetHazardRetryAspectRatio: {
    value: 0.983,
    type: 'number',
    label: 'Retry Hazard Aspect Ratio',
    group: 'ASSETS',
  },
  assetHazardInjectionAspectRatio: {
    value: 1.15,
    type: 'number',
    label: 'Injection Hazard Aspect Ratio',
    group: 'ASSETS',
  },
  assetDataCourierAspectRatio: {
    value: 1.035,
    type: 'number',
    label: 'Data Courier Aspect Ratio',
    group: 'ASSETS',
  },
};

// Merge customized config values if present (injected by Playground)
const {playgroundConfig} = globalThis as {
  playgroundConfig?: Record<string, unknown>;
};
if (playgroundConfig) {
  for (const [key, value] of Object.entries(playgroundConfig)) {
    if (key in CONFIG) {
      Object.assign(CONFIG[key as keyof typeof CONFIG], {value});
    }
  }
}

export type ConfigKey = keyof typeof CONFIG;

export function getConfig<K extends ConfigKey>(
  key: K,
): (typeof CONFIG)[K]['value'] {
  return CONFIG[key].value;
}

export const PRESETS = {};

export const TOTAL_SCENARIOS = 3;
export const BACKGROUND_MUSIC_URL = 'assets/audio/bgm_incident_bridge.mp3';
