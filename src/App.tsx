// tslint:disable
/* eslint-disable */
import {
  Activity,
  ArrowLeft,
  Check,
  Clock,
  HelpCircle,
  Home,
  Menu,
  Play,
  RotateCw,
  Shield,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  BACKGROUND_MUSIC_URL,
  getConfig,
  THEME,
  TOTAL_SCENARIOS,
} from './constants';
import {
  ASSETS_MANIFEST,
  DomainFilter,
  EdgeDef,
  getScenarioBudget,
  MODULE_CATALOG,
  ModuleType,
  ScenarioDef,
  ScenarioPhase,
  SCENARIOS,
  SPRITE_CONFIGS,
} from './gameData';
import {
  computeDigest,
  deriveNextSeed,
  generateProceduralScenario,
  generateSeedString,
  normalizeSeed,
} from './scenarioGenerator';
import {
  buildEdgeCurve,
  computeEdgeLabelLayouts,
  computeTopologyHealth,
  distanceToBezier,
  evalBezier,
  evalBezierTangent,
  evaluateTopology,
  getFaultChecklist,
  getNodeBox,
  getPortPos,
  getSuggestedModuleForNode,
  isEdgeFaulty,
  previewInstallModuleDelta,
  previewToggleEdgeDelta,
} from './simulation';
import {
  drawNodeGlyphOnCanvas,
  getNodeIconKey,
  inferDomainIcon,
  MODULE_ROLE_META,
  NODE_ROLE_META,
  ServiceIcon,
} from './ServiceIcons';
import {SpriteAnimationState, SpriteRenderer} from './SpriteRenderer';
import BackgroundMusic from './utils/BackgroundMusic';
import {
  createFixedStepper,
  drawBackground,
  gameAudio,
  GameState,
  MenuOverlay,
  Overlay,
  prepareCanvas,
  useAssets,
  usePageVisibility,
} from './utils/helper';
import {
  usePlayground,
  usePlaygroundGameLifecycle,
  usePlaygroundResume,
  useRpc,
} from './utils/usePlayground';

interface CustomWindow extends Window {
  canHandleBackKey?: boolean;
}

interface PacketEntity {
  id: number;
  edgeId: string;
  t: number;
  speed: number;
  kind: 'healthy' | 'retry' | 'injection';
  deflected: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
  kind: 'spark' | 'ring';
}

interface FloatingBadge {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

interface BestRecord {
  score: number;
  completed: boolean;
}

interface RecentGeneratedEntry {
  digest: string;
  seed: string;
  domainFocus: DomainFilter;
  tier: number;
  title: string;
  codename: string;
  bestScore: number;
  cleared: boolean;
}

interface ProceduralStats {
  generatedStabilizedCount: number;
  highestTierCleared: number;
  recentGeneratedDigests: RecentGeneratedEntry[];
  bestScoresByDigest: Record<string, number>;
}

const DOMAIN_FILTERS: DomainFilter[] = ['ALL', 'S1', 'S2', 'S3', 'S4', 'S5'];
const STORAGE_KEY = 'faultline_progress_v1';
const PROCEDURAL_STORAGE_KEY = 'faultline_procedural_v1';

const MODULE_SHORT_BADGE: Record<ModuleType, string> = {
  prompt_shield: 'SHIELD',
  tool_proxy: 'OAUTH',
  isolated_sandbox: 'SANDBOX',
  eval_gate: 'EVAL',
  human_gate: 'GATE',
  finops_tap: 'FINOPS',
};

const DEFAULT_PROCEDURAL_STATS: ProceduralStats = {
  generatedStabilizedCount: 0,
  highestTierCleared: 0,
  recentGeneratedDigests: [],
  bestScoresByDigest: {},
};

function loadProgress(): Record<number, BestRecord> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<number, BestRecord>;
  } catch {
    return {};
  }
}

function saveProgress(records: Record<number, BestRecord>): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage quota errors
  }
}

function loadProceduralStats(): ProceduralStats {
  try {
    const raw = localStorage.getItem(PROCEDURAL_STORAGE_KEY);
    if (!raw) return DEFAULT_PROCEDURAL_STATS;
    const parsed = JSON.parse(raw) as Partial<ProceduralStats>;
    return {
      generatedStabilizedCount: Math.max(
        0,
        Number(parsed.generatedStabilizedCount ?? 0),
      ),
      highestTierCleared: Math.max(0, Number(parsed.highestTierCleared ?? 0)),
      recentGeneratedDigests: Array.isArray(parsed.recentGeneratedDigests)
        ? parsed.recentGeneratedDigests.slice(0, 8)
        : [],
      bestScoresByDigest:
        parsed.bestScoresByDigest &&
        typeof parsed.bestScoresByDigest === 'object'
          ? parsed.bestScoresByDigest
          : {},
    };
  } catch {
    return DEFAULT_PROCEDURAL_STATS;
  }
}

function saveProceduralStats(stats: ProceduralStats): void {
  try {
    localStorage.setItem(PROCEDURAL_STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage quota errors
  }
}

// Primary pointer only (no virtual pads on this direct-manipulation puzzle game)
const isCoarsePointer = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(pointer: coarse)').matches ?? false);

function useTouchMode(): boolean {
  const [showTouchControls, setShowTouchControls] = useState(isCoarsePointer);
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      const isTouch = e.pointerType === 'touch' || e.pointerType === 'pen';
      setShowTouchControls(isTouch);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (
        e.isComposing ||
        e.keyCode === 229 ||
        el?.isContentEditable ||
        el?.closest?.('input, textarea, select')
      ) {
        return;
      }
      if (
        e.key === 'Unidentified' ||
        e.key.startsWith('AudioVolume') ||
        e.key.startsWith('Media')
      ) {
        return;
      }
      setShowTouchControls(false);
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, []);
  return showTouchControls;
}

function createInitialAnimState(action = 'idle'): SpriteAnimationState {
  return {currentAction: action, currentFrame: 0, timer: 0};
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function ScissorsGlyph({size = 14}: {size?: number}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true">
      <circle cx="6" cy="6" r="3" />
      <circle cx="6" cy="18" r="3" />
      <path d="M20 4L8.12 15.88" />
      <path d="M14.47 14.48L20 20" />
      <path d="M8.12 8.12L12 12" />
    </svg>
  );
}

/** Light syntax highlighter for Forensic Diff policy lines */
function renderHighlightedDiffCode(code: string, isBugFound: boolean): React.ReactNode {
  const commentIdx = code.indexOf('#');
  const mainPart = commentIdx >= 0 ? code.slice(0, commentIdx) : code;
  const commentPart = commentIdx >= 0 ? code.slice(commentIdx) : '';
  const colonIdx = mainPart.indexOf(':');

  if (colonIdx > 0) {
    const leadingPrefix = mainPart.startsWith('+') ? '+' : '';
    const keySlice = mainPart.slice(leadingPrefix ? 1 : 0, colonIdx);
    const valSlice = mainPart.slice(colonIdx + 1);
    return (
      <>
        {leadingPrefix && (
          <span className={isBugFound ? 'text-[#FF4D6D] font-bold' : 'text-[#38E58B] font-bold'}>
            +
          </span>
        )}
        <span className={isBugFound ? 'text-[#FFB3C1]' : 'text-[#7DD9DF]'}>
          {keySlice}:
        </span>
        <span className={isBugFound ? 'text-[#FFDE8A]' : 'text-[#DCEBF5]'}>
          {valSlice}
        </span>
        {commentPart && (
          <span className={isBugFound ? 'text-[#FF859B]/85' : 'text-[#6A849C]'}>
            {commentPart}
          </span>
        )}
      </>
    );
  }
  return (
    <>
      <span>{mainPart}</span>
      {commentPart && <span className="text-[#6A849C]">{commentPart}</span>}
    </>
  );
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stepperRef = useRef<ReturnType<typeof createFixedStepper>>();

  // --- PLAYGROUND SDK ---
  const {sdk, isReady} = usePlayground();
  const [exitChat] = useRpc<Record<string, unknown>, void>('ExitChat');

  // --- ASSETS ---
  const {assets, isReady: assetsReady} = useAssets(ASSETS_MANIFEST);
  const isPageVisible = usePageVisibility();

  const canvasWidth = getConfig('baseCanvasWidth') as number;
  const canvasHeight = getConfig('baseCanvasHeight') as number;

  // --- SAVE / RESUME (Do not remove) ---
  const initGameRef = useRef<() => void>(() => {});
  const {initialLevel, initialScore, persistenceEnabled, autoStartPending} =
    usePlaygroundResume({
      isReady,
      assetsReady,
      onAutoStart: () => {
        if (gameStateRef.current.status === 'START') {
          initGameRef.current();
        }
      },
    });

  const clampedStartLevel = Math.max(
    1,
    Math.min(initialLevel || 1, TOTAL_SCENARIOS),
  );
  const startScore = initialScore || 0;

  const levelStartScoreRef = useRef(startScore);
  const prevLevelRef = useRef(clampedStartLevel);
  const runWonRef = useRef(false);

  const [gameState, setGameState] = useState<GameState>({
    status: 'START',
    score: startScore,
    level: clampedStartLevel,
  });

  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;

  useEffect(() => {
    if (gameState.level !== prevLevelRef.current) {
      prevLevelRef.current = gameState.level;
      levelStartScoreRef.current = gameStateRef.current.score;
    }
  }, [gameState.level]);

  useEffect(() => {
    if (gameState.status === 'VICTORY') {
      runWonRef.current = true;
    }
  }, [gameState.status]);

  // --- SHARED MENU & ACCESSIBILITY STATES ---
  const [isGameMenuOpen, setIsGameMenuOpen] = useState(false);
  const [isHowToPlayOpen, setIsHowToPlayOpen] = useState(false);
  const [showDagSelector, setShowDagSelector] = useState(false);
  const [sfxMuted, setSfxMuted] = useState(false);
  const [musicMuted, setMusicMuted] = useState(false);
  const [bgmDuck, setBgmDuck] = useState(1);
  const bgmDuckTimerRef = useRef<number | null>(null);
  const [assistOn, setAssistOn] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [progress, setProgress] = useState<Record<number, BestRecord>>(() =>
    loadProgress(),
  );
  const [proceduralStats, setProceduralStats] = useState<ProceduralStats>(() =>
    loadProceduralStats(),
  );
  const showTouchControls = useTouchMode();

  // --- PROCEDURAL GENERATOR CONTROLS ---
  const [genDomain, setGenDomain] = useState<DomainFilter>('ALL');
  const [genTier, setGenTier] = useState<number>(0); // 0 = Auto (highestCleared + 1)
  const [genSeed, setGenSeed] = useState<string>(() => generateSeedString());

  // --- SCENARIO & PHASE STATE ---
  const [activeScenario, setActiveScenario] = useState<ScenarioDef>(
    () => SCENARIOS[clampedStartLevel - 1],
  );
  const [phase, setPhase] = useState<ScenarioPhase>('SEMANTIC_VISE');
  const [probeIndex, setProbeIndex] = useState(0);
  const [probeTimer, setProbeTimer] = useState(8);
  const [probeFeedback, setProbeFeedback] = useState<{
    ok: boolean;
    text: string;
    chosenId: string;
  } | null>(null);

  const [flaggedDiffIds, setFlaggedDiffIds] = useState<string[]>([]);
  const [diffFeedback, setDiffFeedback] = useState<{
    tone: 'ok' | 'hint';
    text: string;
  } | null>(null);
  const [shakingLineId, setShakingLineId] = useState<string | null>(null);

  // --- LIVE FAULTLINE BOARD STATE ---
  const [edges, setEdges] = useState<EdgeDef[]>(() =>
    SCENARIOS[clampedStartLevel - 1].edges.map((e) => ({...e})),
  );
  const [installed, setInstalled] = useState<
    Record<string, ModuleType | undefined>
  >({});
  const [undoStack, setUndoStack] = useState<
    Array<{edges: EdgeDef[]; installed: Record<string, ModuleType | undefined>}>
  >([]);
  const [selectedModule, setSelectedModule] = useState<ModuleType | null>(null);
  const [cutMode, setCutMode] = useState(false);
  const [focusedNodeIdx, setFocusedNodeIdx] = useState(0);
  const [inspectorNodeId, setInspectorNodeId] = useState<string | null>(null);
  const [showHintBanner, setShowHintBanner] = useState(false);

  // --- WAVE SIMULATION STATE ---
  const [isSimRunning, setIsSimRunning] = useState(false);
  const [autoAdvanceTicks, setAutoAdvanceTicks] = useState(true);
  const [simTick, setSimTick] = useState(0);
  const [tokenPool, setTokenPool] = useState(
    SCENARIOS[clampedStartLevel - 1].startingTokenPool,
  );
  const [saturationStreak, setSaturationStreak] = useState(0);
  const [simStatusMsg, setSimStatusMsg] = useState<{
    tone: 'ok' | 'warn' | 'bad' | 'info';
    text: string;
  } | null>(null);
  const [causalReplay, setCausalReplay] = useState<{
    active: boolean;
    reason: string;
    nodeId: string | null;
    edgeIds: string[];
    step: number;
  } | null>(null);

  // --- WARGAME / CLEAR STATE ---
  const [tradeoffResult, setTradeoffResult] = useState<string | null>(null);
  const [lastFailureReason, setLastFailureReason] = useState<string>('');
  const [breakerBanner, setBreakerBanner] = useState<string | null>(null);

  const currentScenario: ScenarioDef = activeScenario;

  const resolvedGenTier =
    genTier > 0 ? genTier : Math.max(1, proceduralStats.highestTierCleared + 1);
  const previewDigest = useMemo(
    () => computeDigest(normalizeSeed(genSeed), genDomain, resolvedGenTier),
    [genSeed, genDomain, resolvedGenTier],
  );

  const budget = getScenarioBudget(currentScenario);
  const latencyCap =
    (getConfig('p99LimitMs') as number) +
    (assistOn ? (getConfig('assistToleranceMs') as number) : 0);
  const ticksPerWave = getConfig('ticksPerWave') as number;

  const forecast = useMemo(
    () => evaluateTopology(currentScenario, edges, installed, budget, assistOn),
    [currentScenario, edges, installed, budget, assistOn],
  );

  const faultChecklist = useMemo(
    () => getFaultChecklist(forecast, latencyCap),
    [forecast, latencyCap],
  );

  const inspectorNode = useMemo(
    () =>
      inspectorNodeId
        ? currentScenario.nodes.find((n) => n.id === inspectorNodeId) ?? null
        : null,
    [currentScenario.nodes, inspectorNodeId],
  );

  // --- HIGH-FREQUENCY SIMULATION REFS ---
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const edgesRef = useRef(edges);
  edgesRef.current = edges;
  const installedRef = useRef(installed);
  installedRef.current = installed;
  const scenarioRef = useRef(currentScenario);
  scenarioRef.current = currentScenario;
  const forecastRef = useRef(forecast);
  forecastRef.current = forecast;
  const selectedModuleRef = useRef(selectedModule);
  selectedModuleRef.current = selectedModule;
  const cutModeRef = useRef(cutMode);
  cutModeRef.current = cutMode;
  const focusedNodeIdxRef = useRef(focusedNodeIdx);
  focusedNodeIdxRef.current = focusedNodeIdx;
  const inspectorNodeIdRef = useRef(inspectorNodeId);
  inspectorNodeIdRef.current = inspectorNodeId;
  const isSimRunningRef = useRef(isSimRunning);
  isSimRunningRef.current = isSimRunning;
  const autoAdvanceTicksRef = useRef(autoAdvanceTicks);
  autoAdvanceTicksRef.current = autoAdvanceTicks;
  const isGameMenuOpenRef = useRef(isGameMenuOpen);
  isGameMenuOpenRef.current = isGameMenuOpen;
  const reduceMotionRef = useRef(reduceMotion);
  reduceMotionRef.current = reduceMotion;
  const assistOnRef = useRef(assistOn);
  assistOnRef.current = assistOn;
  const causalReplayRef = useRef(causalReplay);
  causalReplayRef.current = causalReplay;
  const tokenPoolRef = useRef(tokenPool);
  tokenPoolRef.current = tokenPool;
  const simTickRef = useRef(simTick);
  simTickRef.current = simTick;
  const saturationStreakRef = useRef(saturationStreak);
  saturationStreakRef.current = saturationStreak;

  const packetsRef = useRef<PacketEntity[]>([]);
  const nextPacketIdRef = useRef(1);
  const particlesRef = useRef<Particle[]>([]);
  const floatingBadgesRef = useRef<FloatingBadge[]>([]);
  const nextBadgeIdRef = useRef(1);
  const spawnTimerRef = useRef(0);
  const simTickTimerRef = useRef(0);
  const replayTimerRef = useRef(0);
  const hitStopRef = useRef(0);
  const shakeRef = useRef({time: 0, amp: 0});
  const elapsedRef = useRef(0);
  const pointerPosRef = useRef({x: -999, y: -999});
  const hoveredEdgeIdRef = useRef<string | null>(null);
  const hoveredNodeIdRef = useRef<string | null>(null);
  const lastHoverPortRef = useRef<string | null>(null);
  const lastSnapTargetRef = useRef<string | null>(null);
  const lastDeflectBadgeRef = useRef(0);
  const faultStreakRef = useRef(0);
  const probeStreakRef = useRef(0);
  const dragRef = useRef<{
    active: boolean;
    fromNodeId: string | null;
    startX: number;
    startY: number;
    curX: number;
    curY: number;
    moved: boolean;
    snapTargetId: string | null;
  }>({
    active: false,
    fromNodeId: null,
    startX: 0,
    startY: 0,
    curX: 0,
    curY: 0,
    moved: false,
    snapTargetId: null,
  });
  const pendingFromRef = useRef<string | null>(null);

  const renderersRef = useRef<Record<string, SpriteRenderer> | null>(null);
  const animStatesRef = useRef<Record<string, SpriteAnimationState>>({});

  if (!renderersRef.current) {
    const built: Record<string, SpriteRenderer> = {};
    for (const [k, cfg] of Object.entries(SPRITE_CONFIGS)) {
      built[k] = new SpriteRenderer(cfg);
    }
    renderersRef.current = built;
  }

  // --- GOOGLE FONTS + UX MICRO-KEYFRAMES ---
  useEffect(() => {
    const fontId = 'faultline-google-fonts';
    if (!document.getElementById(fontId)) {
      const link = document.createElement('link');
      link.id = fontId;
      link.rel = 'stylesheet';
      link.href =
        'https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;600;700&family=Space+Grotesk:wght@400;600;700&display=swap';
      document.head.appendChild(link);
    }
    const styleId = 'faultline-ux-styles';
    if (!document.getElementById(styleId)) {
      const style = document.createElement('style');
      style.id = styleId;
      style.textContent = `
        @keyframes faultlineShake {
          0%, 100% { transform: translateX(0); }
          25% { transform: translateX(-5px); }
          75% { transform: translateX(5px); }
        }
        @keyframes faultlineEmeraldGlow {
          0%, 100% { box-shadow: 0 0 12px rgba(56, 229, 139, 0.42); }
          50% { box-shadow: 0 0 22px rgba(56, 229, 139, 0.78); }
        }
        @keyframes faultlineAmberPulse {
          0%, 100% { box-shadow: 0 0 8px rgba(246, 174, 45, 0.35); }
          50% { box-shadow: 0 0 18px rgba(246, 174, 45, 0.72); }
        }
        .fl-shake { animation: faultlineShake 0.28s ease-in-out; }
        .fl-glow-emerald { animation: faultlineEmeraldGlow 1.9s ease-in-out infinite; }
        .fl-glow-amber { animation: faultlineAmberPulse 1.6s ease-in-out infinite; }
      `;
      document.head.appendChild(style);
    }
    gameAudio.setVolume(getConfig('defaultSfxVolume') as number);
    gameAudio.setDuckListener((factor, durationMs) => {
      setBgmDuck((prev) => Math.min(prev, factor));
      if (bgmDuckTimerRef.current !== null) {
        window.clearTimeout(bgmDuckTimerRef.current);
      }
      bgmDuckTimerRef.current = window.setTimeout(() => {
        bgmDuckTimerRef.current = null;
        setBgmDuck(1);
      }, durationMs);
    });
    return () => {
      gameAudio.setDuckListener(null);
      if (bgmDuckTimerRef.current !== null) {
        window.clearTimeout(bgmDuckTimerRef.current);
      }
    };
  }, []);

  // Auto-fade transient status messages after 3.8s when idle
  useEffect(() => {
    if (!simStatusMsg || isSimRunning) return;
    const t = window.setTimeout(() => setSimStatusMsg(null), 3800);
    return () => window.clearTimeout(t);
  }, [simStatusMsg, isSimRunning]);

  // --- AUDIO STINGERS ON TERMINAL STATUS ---
  useEffect(() => {
    if (gameState.status === 'GAME_OVER') {
      gameAudio.playDefeatMotif();
    } else if (gameState.status === 'VICTORY') {
      gameAudio.playVictoryFanfare();
    }
  }, [gameState.status]);

  // --- ANDROID BACK KEY HANDSHAKE ---
  useEffect(() => {
    const canHandleBackKey = gameState.status !== 'START' || showDagSelector;
    (window as CustomWindow).canHandleBackKey = canHandleBackKey;
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(
        {
          type: 'PLAYGROUND_CAN_HANDLE_BACK_KEY',
          value: canHandleBackKey,
        },
        '*',
      );
    }
  }, [gameState.status, showDagSelector]);

  // --- SDK LIFECYCLE ---
  usePlaygroundGameLifecycle(gameState, sdk);

  // --- HELPER: SPAWN PARTICLES & FLOATING MICRO-FEEDBACK ---
  const spawnBurst = useCallback(
    (x: number, y: number, color: string, count = 10, ring = true) => {
      if (reduceMotionRef.current) return;
      if (ring) {
        particlesRef.current.push({
          x,
          y,
          vx: 0,
          vy: 0,
          radius: 8,
          maxRadius: 56,
          color,
          life: 0.42,
          maxLife: 0.42,
          kind: 'ring',
        });
      }
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
        const speed = 70 + Math.random() * 145;
        particlesRef.current.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          radius: 2 + Math.random() * 3,
          maxRadius: 4,
          color,
          life: 0.35 + Math.random() * 0.25,
          maxLife: 0.6,
          kind: 'spark',
        });
      }
    },
    [],
  );

  const spawnFloatingBadge = useCallback(
    (x: number, y: number, text: string, color: string, dur = 1.25) => {
      const clampedX = Math.max(85, Math.min(canvasWidth - 85, x));
      const clampedY = Math.max(105, Math.min(canvasHeight - 135, y));
      floatingBadgesRef.current = [
        ...floatingBadgesRef.current.slice(-7),
        {
          id: nextBadgeIdRef.current++,
          x: clampedX,
          y: clampedY,
          text,
          color,
          life: dur,
          maxLife: dur,
        },
      ];
    },
    [canvasWidth, canvasHeight],
  );

  // --- CENTRALIZED SCENARIO SETUP ---
  const launchScenarioDef = useCallback(
    (sc: ScenarioDef, scoreNum: number, startPhase?: ScenarioPhase) => {
      const levelVal = sc.isGenerated
        ? Math.max(1, sc.tier ?? 1)
        : Math.max(1, Math.min(sc.index, TOTAL_SCENARIOS));
      levelStartScoreRef.current = scoreNum;
      prevLevelRef.current = levelVal;
      runWonRef.current = false;

      setActiveScenario(sc);
      const freshEdges = sc.edges.map((e) => ({...e}));
      setEdges(freshEdges);
      setInstalled({});
      setUndoStack([]);
      setSelectedModule(null);
      setCutMode(false);
      setFocusedNodeIdx(0);
      setInspectorNodeId(null);
      setShowHintBanner(false);
      setIsSimRunning(false);
      setAutoAdvanceTicks(true);
      setSimTick(0);
      setTokenPool(sc.startingTokenPool);
      setSaturationStreak(0);
      setSimStatusMsg(null);
      setCausalReplay(null);
      setLastFailureReason('');
      setTradeoffResult(null);
      setProbeIndex(0);
      setProbeFeedback(null);
      setProbeTimer(getConfig('semanticProbeSeconds') as number);
      setFlaggedDiffIds([]);
      setDiffFeedback(null);
      setShakingLineId(null);
      setShowDagSelector(false);
      setIsGameMenuOpen(false);
      setIsHowToPlayOpen(false);

      packetsRef.current = [];
      particlesRef.current = [];
      floatingBadgesRef.current = [];
      pendingFromRef.current = null;
      dragRef.current.active = false;
      dragRef.current.snapTargetId = null;
      simTickTimerRef.current = 0;
      replayTimerRef.current = 0;
      hitStopRef.current = 0;
      shakeRef.current = {time: 0, amp: 0};
      faultStreakRef.current = 0;
      probeStreakRef.current = 0;
      lastSnapTargetRef.current = null;
      lastHoverPortRef.current = null;

      const targetPhase: ScenarioPhase = startPhase ?? 'SEMANTIC_VISE';
      setPhase(targetPhase);
      if (targetPhase === 'FORENSIC_DIFF') {
        setBreakerBanner('CIRCUIT BREAKER 1: ZERO-IRONY DIFF AUDIT');
        gameAudio.playCircuitBreakerFlip(1);
      } else if (targetPhase === 'LIVE_BOARD') {
        setBreakerBanner('CIRCUIT BREAKER 2: LIVE TOPOLOGY BOARD');
        gameAudio.playCircuitBreakerFlip(2);
      } else {
        setBreakerBanner(null);
      }

      setGameState({
        status: 'PLAYING',
        level: levelVal,
        score: scoreNum,
      });

      if (sdk) {
        sdk.startGame();
      }
    },
    [sdk],
  );

  const loadScenario = useCallback(
    (levelNum: number, scoreNum: number, startPhase?: ScenarioPhase) => {
      const clamped = Math.max(1, Math.min(levelNum, TOTAL_SCENARIOS));
      launchScenarioDef(SCENARIOS[clamped - 1], scoreNum, startPhase);
    },
    [launchScenarioDef],
  );

  const launchGeneratedScenario = useCallback(
    (opts?: {
      seed?: string;
      domainFocus?: DomainFilter;
      tier?: number;
      scoreNum?: number;
      startPhase?: ScenarioPhase;
    }) => {
      const targetSeed = normalizeSeed(opts?.seed ?? genSeed);
      const targetDomain = opts?.domainFocus ?? genDomain;
      const targetTier = opts?.tier ?? resolvedGenTier;
      const sc = generateProceduralScenario({
        seed: targetSeed,
        domainFocus: targetDomain,
        tier: targetTier,
      });

      setProceduralStats((prev) => {
        const existing = prev.recentGeneratedDigests.find(
          (r) => r.digest === sc.digest,
        );
        const entry: RecentGeneratedEntry = {
          digest: sc.digest,
          seed: targetSeed,
          domainFocus: targetDomain,
          tier: targetTier,
          title: sc.title,
          codename: sc.codename ?? sc.digest,
          bestScore:
            existing?.bestScore ?? prev.bestScoresByDigest[sc.digest] ?? 0,
          cleared: existing?.cleared ?? false,
        };
        const updated: ProceduralStats = {
          ...prev,
          recentGeneratedDigests: [
            entry,
            ...prev.recentGeneratedDigests.filter((r) => r.digest !== sc.digest),
          ].slice(0, 8),
        };
        saveProceduralStats(updated);
        return updated;
      });

      setGenSeed(targetSeed);
      setGenDomain(targetDomain);
      launchScenarioDef(sc, opts?.scoreNum ?? 0, opts?.startPhase);
    },
    [genDomain, genSeed, launchScenarioDef, resolvedGenTier],
  );

  const launchNextGeneratedIncident = useCallback(
    (preserveScore = true) => {
      gameAudio.playCrispClick();
      const cur = scenarioRef.current;
      const nextTier = cur.isGenerated
        ? (cur.tier ?? 1) + 1
        : Math.max(1, proceduralStats.highestTierCleared + 1);
      const nextSeed = cur.isGenerated
        ? deriveNextSeed(cur.seed ?? genSeed, nextTier)
        : generateSeedString();
      launchGeneratedScenario({
        seed: nextSeed,
        domainFocus: genDomain,
        tier: nextTier,
        scoreNum: preserveScore ? gameStateRef.current.score : 0,
      });
    },
    [
      genDomain,
      genSeed,
      launchGeneratedScenario,
      proceduralStats.highestTierCleared,
    ],
  );

  const initGame = useCallback(() => {
    gameAudio.playCrispClick();
    if (scenarioRef.current.isGenerated) {
      launchScenarioDef(scenarioRef.current, levelStartScoreRef.current);
      return;
    }
    if (persistenceEnabled && !runWonRef.current) {
      loadScenario(gameStateRef.current.level, levelStartScoreRef.current);
    } else {
      loadScenario(1, 0);
    }
  }, [launchScenarioDef, loadScenario, persistenceEnabled]);
  initGameRef.current = initGame;

  const resetGame = useCallback(() => {
    gameAudio.playCrispClick();
    loadScenario(1, 0);
  }, [loadScenario]);

  const retryAtBoard = useCallback(() => {
    gameAudio.playCrispClick();
    if (scenarioRef.current.isGenerated) {
      launchScenarioDef(
        scenarioRef.current,
        levelStartScoreRef.current,
        'LIVE_BOARD',
      );
      setShowHintBanner(true);
      return;
    }
    loadScenario(
      gameStateRef.current.level,
      levelStartScoreRef.current,
      'LIVE_BOARD',
    );
    setShowHintBanner(true);
  }, [launchScenarioDef, loadScenario]);

  const repairPrerequisite = useCallback(() => {
    gameAudio.playCrispClick();
    const sc = scenarioRef.current;
    const targetPhase: ScenarioPhase =
      sc.diffLines &&
      sc.toneFragility > (getConfig('toneBreakerThreshold') as number)
        ? 'FORENSIC_DIFF'
        : 'SEMANTIC_VISE';
    launchScenarioDef(sc, levelStartScoreRef.current, targetPhase);
  }, [launchScenarioDef]);

  const quitToMenu = useCallback(() => {
    gameAudio.playCrispClick();
    setIsGameMenuOpen(false);
    setIsHowToPlayOpen(false);
    setShowDagSelector(false);
    setIsSimRunning(false);
    setCausalReplay(null);
    setInspectorNodeId(null);
    setGameState((prev) => ({...prev, status: 'START'}));
  }, []);

  // Auto-dismiss breaker banner after 2.2s
  useEffect(() => {
    if (!breakerBanner) return;
    const t = window.setTimeout(() => setBreakerBanner(null), 2200);
    return () => window.clearTimeout(t);
  }, [breakerBanner]);

  // Auto-start when ?autoplay is in URL
  const hasAutoplayed = useRef(false);
  useEffect(() => {
    if (
      !hasAutoplayed.current &&
      new URLSearchParams(window.location.search).has('autoplay')
    ) {
      hasAutoplayed.current = true;
      loadScenario(1, 0, 'LIVE_BOARD');
    }
  }, [loadScenario]);

  // --- SEMANTIC VISE PROBE TIMER ---
  useEffect(() => {
    if (
      gameState.status !== 'PLAYING' ||
      phase !== 'SEMANTIC_VISE' ||
      isGameMenuOpen ||
      probeFeedback !== null
    ) {
      return;
    }
    const id = window.setInterval(() => {
      setProbeTimer((prev) => {
        if (prev === 1) {
          gameAudio.playSemanticTimeoutHint();
          return 0;
        }
        if (prev <= 0) return 0;
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [gameState.status, phase, isGameMenuOpen, probeFeedback, probeIndex]);

  // --- EDIT HELPERS ---
  const pushUndo = useCallback(() => {
    setUndoStack((prev) => [
      ...prev.slice(-14),
      {
        edges: edgesRef.current.map((e) => ({...e})),
        installed: {...installedRef.current},
      },
    ]);
  }, []);

  const handleUndo = useCallback(() => {
    if (isSimRunningRef.current || causalReplayRef.current?.active) return;
    setUndoStack((prev) => {
      if (prev.length === 0) {
        gameAudio.playModulePlace('blocked', 0);
        return prev;
      }
      const last = prev[prev.length - 1];
      setEdges(last.edges);
      setInstalled(last.installed);
      faultStreakRef.current = 0;
      gameAudio.playUndoRewind();
      setSimStatusMsg({tone: 'info', text: 'Reverted last edit.'});
      return prev.slice(0, -1);
    });
  }, []);

  const toggleEdge = useCallback(
    (edgeId: string) => {
      if (isSimRunningRef.current || causalReplayRef.current?.active) return;
      const sc = scenarioRef.current;
      const prevEdges = edgesRef.current;
      const target = prevEdges.find((e) => e.id === edgeId);
      if (!target) return;
      pushUndo();
      const willActivate = !target.active;
      const nextEdges = prevEdges.map((e) =>
        e.id === edgeId ? {...e, active: willActivate} : e,
      );
      const curBudget = getScenarioBudget(sc);
      const cap =
        (getConfig('p99LimitMs') as number) +
        (assistOnRef.current ? (getConfig('assistToleranceMs') as number) : 0);
      const beforeFc = evaluateTopology(
        sc,
        prevEdges,
        installedRef.current,
        curBudget,
        assistOnRef.current,
      );
      const afterFc = evaluateTopology(
        sc,
        nextEdges,
        installedRef.current,
        curBudget,
        assistOnRef.current,
      );
      const beforeH = computeTopologyHealth(beforeFc, cap);
      const afterH = computeTopologyHealth(afterFc, cap);

      setEdges(nextEdges);
      const fromNode = sc.nodes.find((n) => n.id === target.from);
      const toNode = sc.nodes.find((n) => n.id === target.to);
      const mid =
        fromNode && toNode
          ? evalBezier(buildEdgeCurve(fromNode, toNode, target), 0.5)
          : {x: canvasWidth / 2, y: canvasHeight / 2};

      const p99Delta = afterFc.p99Ms - beforeFc.p99Ms;
      spawnBurst(
        mid.x,
        mid.y,
        willActivate
          ? THEME.cyan
          : isEdgeFaulty(target)
            ? THEME.emerald
            : THEME.amber,
        isEdgeFaulty(target) && !willActivate ? 16 : 9,
        true,
      );

      if (!willActivate) {
        const removedFault =
          isEdgeFaulty(target) ||
          afterFc.retryEdgeIds.length < beforeFc.retryEdgeIds.length ||
          afterFc.stallEdgeIds.length < beforeFc.stallEdgeIds.length ||
          (beforeFc.hasCachePollution && !afterFc.hasCachePollution) ||
          (afterH.issueCount < beforeH.issueCount && !afterFc.disconnectedDb) ||
          (p99Delta < -30 && !afterFc.disconnectedDb);

        if (removedFault) {
          const streak = faultStreakRef.current;
          faultStreakRef.current = streak + 1;
          gameAudio.playCableCut('fault', streak);
          if (target.isRetryLoop) {
            hitStopRef.current = 0.05;
            shakeRef.current = {time: 0.2, amp: 4};
            spawnFloatingBadge(mid.x, mid.y - 18, 'LOOP SEVERED', THEME.emerald);
            if (p99Delta < -30) {
              spawnFloatingBadge(
                mid.x,
                mid.y + 10,
                `p99 ${p99Delta}ms`,
                THEME.cyan,
                1.4,
              );
            }
            setSimStatusMsg({tone: 'ok', text: `Loop severed (${p99Delta}ms p99).`});
          } else if (target.isStallEdge || target.latencyMs >= 2000) {
            hitStopRef.current = 0.04;
            spawnFloatingBadge(mid.x, mid.y - 18, 'STALL CLEARED', THEME.emerald);
            setSimStatusMsg({
              tone: 'ok',
              text: `Stalling edge cut (${p99Delta}ms p99).`,
            });
          } else if (target.isCachePollution) {
            spawnFloatingBadge(mid.x, mid.y - 18, 'STATE ISOLATED', THEME.emerald);
            setSimStatusMsg({
              tone: 'ok',
              text: 'Vector Cache isolated from Session Vault.',
            });
          } else {
            spawnFloatingBadge(mid.x, mid.y - 18, 'FAULT SEVERED', THEME.emerald);
            setSimStatusMsg({tone: 'ok', text: 'Fault edge severed.'});
          }
        } else {
          faultStreakRef.current = 0;
          const outcome =
            afterFc.disconnectedDb && !beforeFc.disconnectedDb
              ? 'harmful'
              : 'neutral';
          gameAudio.playCableCut(outcome, 0);
          spawnFloatingBadge(
            mid.x,
            mid.y - 18,
            outcome === 'harmful' ? 'DB SEVERED!' : 'EDGE CUT',
            outcome === 'harmful' ? THEME.crimson : THEME.amber,
          );
          setSimStatusMsg({
            tone: outcome === 'harmful' ? 'bad' : 'warn',
            text:
              outcome === 'harmful'
                ? 'Database path severed — tap dotted line to restore.'
                : 'Healthy edge cut.',
          });
        }
      } else {
        const introducedRisk =
          isEdgeFaulty(target) ||
          afterFc.retryEdgeIds.length > beforeFc.retryEdgeIds.length ||
          afterFc.stallEdgeIds.length > beforeFc.stallEdgeIds.length ||
          (!beforeFc.hasCachePollution && afterFc.hasCachePollution) ||
          (!beforeFc.hasUnmitigatedInjection && afterFc.hasUnmitigatedInjection) ||
          (!beforeFc.hasUnscopedDbWrite && afterFc.hasUnscopedDbWrite);
        const improved =
          !introducedRisk &&
          ((beforeFc.disconnectedDb && !afterFc.disconnectedDb) ||
            (beforeFc.missingGrounding && !afterFc.missingGrounding) ||
            afterH.issueCount < beforeH.issueCount ||
            p99Delta < -30);

        if (introducedRisk) {
          faultStreakRef.current = 0;
          gameAudio.playCableRewire('risky', 0);
          spawnFloatingBadge(mid.x, mid.y - 18, 'RISK RESTORED', THEME.amber);
          setSimStatusMsg({
            tone: 'warn',
            text: 'Caution: loop or risk edge re-enabled.',
          });
        } else if (improved) {
          const streak = faultStreakRef.current;
          faultStreakRef.current = streak + 1;
          gameAudio.playCableRewire('improve', streak);
          spawnFloatingBadge(mid.x, mid.y - 18, 'PATH RESTORED', THEME.emerald);
          setSimStatusMsg({tone: 'ok', text: 'Route restored — health improved.'});
        } else {
          gameAudio.playCableRewire('neutral', 0);
          setSimStatusMsg({tone: 'info', text: 'Cable reconnected.'});
        }
      }
    },
    [canvasHeight, canvasWidth, pushUndo, spawnBurst, spawnFloatingBadge],
  );

  const connectNodes = useCallback(
    (fromId: string, toId: string) => {
      if (fromId === toId || isSimRunningRef.current) return;
      const sc = scenarioRef.current;
      const prevEdges = edgesRef.current;
      const curBudget = getScenarioBudget(sc);
      const cap =
        (getConfig('p99LimitMs') as number) +
        (assistOnRef.current ? (getConfig('assistToleranceMs') as number) : 0);
      const beforeFc = evaluateTopology(
        sc,
        prevEdges,
        installedRef.current,
        curBudget,
        assistOnRef.current,
      );
      const beforeH = computeTopologyHealth(beforeFc, cap);

      const existing = prevEdges.find(
        (e) => e.from === fromId && e.to === toId,
      );
      if (existing) {
        if (!existing.active) {
          toggleEdge(existing.id);
        }
        return;
      }
      pushUndo();
      const isGrounding =
        sc.groundingFrom === fromId && sc.groundingTo === toId;
      const newEdge: EdgeDef = {
        id: `e-custom-${fromId}-${toId}-${Date.now()}`,
        from: fromId,
        to: toId,
        latencyMs: isGrounding ? 85 : 110,
        retryMult: 1,
        tokenBurn: isGrounding ? 20 : 25,
        active: true,
        label: isGrounding ? 'GROUNDED' : 'REROUTED',
      };
      const nextEdges = [...prevEdges, newEdge];
      const afterFc = evaluateTopology(
        sc,
        nextEdges,
        installedRef.current,
        curBudget,
        assistOnRef.current,
      );
      const afterH = computeTopologyHealth(afterFc, cap);

      setEdges(nextEdges);
      const toNode = sc.nodes.find((n) => n.id === toId);
      const introducedRisk =
        afterFc.retryEdgeIds.length > beforeFc.retryEdgeIds.length ||
        afterFc.stallEdgeIds.length > beforeFc.stallEdgeIds.length ||
        (!beforeFc.hasCachePollution && afterFc.hasCachePollution) ||
        (!beforeFc.hasUnscopedDbWrite && afterFc.hasUnscopedDbWrite);
      const improved =
        !introducedRisk &&
        (isGrounding ||
          (beforeFc.missingGrounding && !afterFc.missingGrounding) ||
          (beforeFc.disconnectedDb && !afterFc.disconnectedDb) ||
          afterH.issueCount < beforeH.issueCount ||
          afterH.breachCount < beforeH.breachCount ||
          afterFc.p99Ms < beforeFc.p99Ms - 25);

      if (toNode) {
        spawnBurst(
          toNode.x,
          toNode.y,
          introducedRisk ? THEME.amber : improved ? THEME.emerald : THEME.cyan,
          12,
          true,
        );
        spawnFloatingBadge(
          toNode.x,
          toNode.y - 54,
          introducedRisk
            ? 'CYCLE RISK'
            : isGrounding
              ? 'GROUNDED!'
              : improved
                ? 'ROUTED!'
                : 'WIRED',
          introducedRisk ? THEME.amber : improved ? THEME.emerald : THEME.cyan,
        );
      }

      if (introducedRisk) {
        faultStreakRef.current = 0;
        gameAudio.playCableRewire('risky', 0);
        setSimStatusMsg({
          tone: 'warn',
          text: `Wired ${fromId} → ${toId} (creates risk).`,
        });
      } else if (improved) {
        const streak = faultStreakRef.current;
        faultStreakRef.current = streak + 1;
        gameAudio.playCableRewire('improve', streak);
        setSimStatusMsg({
          tone: 'ok',
          text: isGrounding
            ? 'Search Store grounding link connected.'
            : `Routed ${fromId} → ${toId}.`,
        });
      } else {
        gameAudio.playCableRewire('neutral', 0);
        setSimStatusMsg({tone: 'info', text: `Wired ${fromId} → ${toId}.`});
      }
    },
    [pushUndo, spawnBurst, spawnFloatingBadge, toggleEdge],
  );

  const installModuleOnNode = useCallback(
    (nodeId: string, modType: ModuleType | null) => {
      if (isSimRunningRef.current || causalReplayRef.current?.active) return;
      const sc = scenarioRef.current;
      const node = sc.nodes.find((n) => n.id === nodeId);
      if (!node) return;
      const currentMod = installedRef.current[nodeId];

      if (!modType) {
        if (currentMod) {
          pushUndo();
          setInstalled((prev) => {
            const next = {...prev};
            delete next[nodeId];
            return next;
          });
          faultStreakRef.current = 0;
          gameAudio.playModuleRemove();
          spawnFloatingBadge(
            node.x,
            node.y - 52,
            `+${MODULE_CATALOG[currentMod].cost} CR`,
            THEME.amber,
          );
          setSimStatusMsg({
            tone: 'info',
            text: `Removed ${MODULE_CATALOG[currentMod].label} (+${MODULE_CATALOG[currentMod].cost} CR).`,
          });
        }
        return;
      }

      if (!node.acceptsSocket) {
        gameAudio.playModulePlace('blocked', 0);
        spawnFloatingBadge(node.x, node.y - 52, 'NO SOCKET', THEME.amber, 0.9);
        setSimStatusMsg({
          tone: 'warn',
          text: `${node.label} does not accept defense sockets.`,
        });
        return;
      }

      const modDef = MODULE_CATALOG[modType];
      if (!modDef.compatibleKinds.includes(node.kind)) {
        gameAudio.playModulePlace('blocked', 0);
        spawnFloatingBadge(node.x, node.y - 52, 'INVALID SLOT', THEME.amber, 0.9);
        setSimStatusMsg({
          tone: 'warn',
          text: `${modDef.label} mounts on glowing sockets only.`,
        });
        return;
      }

      if (currentMod === modType) {
        pushUndo();
        setInstalled((prev) => {
          const next = {...prev};
          delete next[nodeId];
          return next;
        });
        faultStreakRef.current = 0;
        gameAudio.playModuleRemove();
        spawnFloatingBadge(node.x, node.y - 52, `+${modDef.cost} CR`, THEME.amber);
        setSimStatusMsg({
          tone: 'info',
          text: `Refunded ${modDef.label} (+${modDef.cost} CR).`,
        });
        return;
      }

      const refund = currentMod ? MODULE_CATALOG[currentMod].cost : 0;
      const netCost = modDef.cost - refund;
      if (forecastRef.current.remainingCredits - netCost < 0) {
        gameAudio.playModulePlace('blocked', 0);
        spawnFloatingBadge(
          node.x,
          node.y - 52,
          `NEED +${netCost - forecastRef.current.remainingCredits} CR`,
          THEME.crimson,
          1.1,
        );
        setSimStatusMsg({
          tone: 'bad',
          text: `Insufficient credits (${forecastRef.current.remainingCredits} CR left).`,
        });
        return;
      }

      const curBudget = getScenarioBudget(sc);
      const cap =
        (getConfig('p99LimitMs') as number) +
        (assistOnRef.current ? (getConfig('assistToleranceMs') as number) : 0);
      const beforeFc = evaluateTopology(
        sc,
        edgesRef.current,
        installedRef.current,
        curBudget,
        assistOnRef.current,
      );
      const nextInstalled = {...installedRef.current, [nodeId]: modType};
      const afterFc = evaluateTopology(
        sc,
        edgesRef.current,
        nextInstalled,
        curBudget,
        assistOnRef.current,
      );
      const beforeH = computeTopologyHealth(beforeFc, cap);
      const afterH = computeTopologyHealth(afterFc, cap);

      const isEffective =
        afterH.issueCount < beforeH.issueCount ||
        afterH.breachCount < beforeH.breachCount ||
        afterFc.p99Ms < beforeFc.p99Ms - 20 ||
        afterFc.saturationPct < beforeFc.saturationPct - 2 ||
        afterFc.tokenBurnPerTick < beforeFc.tokenBurnPerTick - 15 ||
        (!beforeFc.isGoldenReady && afterFc.isGoldenReady);

      pushUndo();
      setInstalled(nextInstalled);
      spawnBurst(node.x, node.y, modDef.color, isEffective ? 16 : 9, true);

      let badgeText = `${MODULE_SHORT_BADGE[modType]} ON`;
      if (beforeFc.hasUnmitigatedInjection && !afterFc.hasUnmitigatedInjection) {
        badgeText = 'SHIELDED!';
      } else if (beforeFc.hasUnscopedDbWrite && !afterFc.hasUnscopedDbWrite) {
        badgeText = 'DB SCOPED!';
      } else if (beforeFc.missingSandbox && !afterFc.missingSandbox) {
        badgeText = 'SANDBOXED!';
      } else if (beforeFc.missingHumanGate && !afterFc.missingHumanGate) {
        badgeText = 'GATE ARMED!';
      } else if (beforeFc.missingFinopsOrEval && !afterFc.missingFinopsOrEval) {
        badgeText = 'CAP ACTIVE!';
      }
      spawnFloatingBadge(
        node.x,
        node.y - 54,
        badgeText,
        isEffective ? THEME.emerald : THEME.cyan,
      );

      if (isEffective) {
        faultStreakRef.current += 1;
        gameAudio.playModulePlace('effective', afterH.readiness);
        setSimStatusMsg({
          tone: 'ok',
          text: afterFc.isGoldenReady
            ? `${modDef.label} locked — READY to run ticks!`
            : `${modDef.label} mounted — fault mitigated.`,
        });
      } else {
        gameAudio.playModulePlace('neutral', afterH.readiness);
        setSimStatusMsg({
          tone: 'info',
          text: `Installed ${modDef.label} on ${node.label}.`,
        });
      }
      setSelectedModule(null);
    },
    [pushUndo, spawnBurst, spawnFloatingBadge],
  );

  // --- EXECUTE SINGLE SIMULATION TICK ---
  const executeSingleTick = useCallback(() => {
    const fc = forecastRef.current;
    const needed = getConfig('ticksPerWave') as number;
    const cap =
      (getConfig('p99LimitMs') as number) +
      (assistOnRef.current ? (getConfig('assistToleranceMs') as number) : 0);
    const maxSatTicks = getConfig('maxRetryTicks') as number;

    const nextTick = simTickRef.current + 1;
    const nextPool = Math.max(0, tokenPoolRef.current - fc.tokenBurnPerTick);
    const nextStreak =
      fc.saturationPct >= 95 ? saturationStreakRef.current + 1 : 0;

    setSimTick(nextTick);
    setTokenPool(nextPool);
    setSaturationStreak(nextStreak);

    const hasFaultTick =
      fc.hasRetryLoop ||
      fc.hasUnscopedDbWrite ||
      fc.hasUnmitigatedInjection ||
      fc.missingSandbox ||
      fc.hasStallEdge ||
      fc.hasCachePollution ||
      fc.missingGrounding ||
      fc.missingHumanGate ||
      fc.missingFinopsOrEval ||
      fc.disconnectedDb;
    const isAmberTick =
      !hasFaultTick &&
      (fc.saturationPct >= 70 || fc.p99Ms > cap * 0.85);
    const willBeFatal =
      nextPool <= 0 ||
      nextStreak >= maxSatTicks ||
      (nextTick >= 2 &&
        (fc.hasUnscopedDbWrite ||
          fc.hasUnmitigatedInjection ||
          fc.missingSandbox)) ||
      (nextTick >= needed && (Boolean(fc.breachReason) || fc.p99Ms > cap));

    if (!willBeFatal) {
      if (hasFaultTick) {
        shakeRef.current = {time: 0.25, amp: 4};
        gameAudio.playSimTickFault();
      } else if (isAmberTick) {
        gameAudio.playSimTickWarn();
      } else {
        gameAudio.playSimTickPass(nextTick, needed);
        const core =
          scenarioRef.current.nodes.find((n) => n.kind === 'orchestrator') ??
          scenarioRef.current.nodes[0];
        if (core) {
          spawnFloatingBadge(
            core.x,
            core.y - 62,
            `TICK ${nextTick} STABLE`,
            THEME.emerald,
            0.9,
          );
        }
      }
    }

    if (nextPool <= 0) {
      setIsSimRunning(false);
      setCausalReplay({
        active: true,
        reason:
          'Token Budget Exhausted: Runaway retry burn drained the incident pool to 0.',
        nodeId: fc.breachNodeId ?? 'orchestrator',
        edgeIds: fc.replayEdgeIds,
        step: 0,
      });
      replayTimerRef.current = 0;
      gameAudio.playCausalTrace();
      return;
    }
    if (nextStreak >= maxSatTicks) {
      setIsSimRunning(false);
      setCausalReplay({
        active: true,
        reason:
          'Concurrency Saturation: 100% overload sustained for 3 consecutive ticks.',
        nodeId: fc.breachNodeId ?? 'workerB',
        edgeIds: fc.replayEdgeIds,
        step: 0,
      });
      replayTimerRef.current = 0;
      gameAudio.playCausalTrace();
      return;
    }
    if (
      nextTick >= 2 &&
      (fc.hasUnscopedDbWrite ||
        fc.hasUnmitigatedInjection ||
        fc.missingSandbox)
    ) {
      setIsSimRunning(false);
      setCausalReplay({
        active: true,
        reason:
          fc.breachReason ?? 'Security boundary breached under live wave load.',
        nodeId: fc.breachNodeId,
        edgeIds: fc.replayEdgeIds,
        step: 0,
      });
      replayTimerRef.current = 0;
      shakeRef.current = {time: 0.35, amp: 7};
      gameAudio.playChiptuneExplosion();
      gameAudio.playCausalTrace();
      return;
    }

    if (nextTick >= needed) {
      setIsSimRunning(false);
      if (fc.breachReason) {
        setCausalReplay({
          active: true,
          reason: fc.breachReason,
          nodeId: fc.breachNodeId,
          edgeIds: fc.replayEdgeIds,
          step: 0,
        });
        replayTimerRef.current = 0;
        gameAudio.playCausalTrace();
        return;
      }
      if (fc.p99Ms > cap) {
        setCausalReplay({
          active: true,
          reason: `SLA Missed: p99 latency (${fc.p99Ms}ms) exceeded ${cap}ms cap.`,
          nodeId: fc.breachNodeId ?? 'orchestrator',
          edgeIds: fc.replayEdgeIds,
          step: 0,
        });
        replayTimerRef.current = 0;
        gameAudio.playCausalTrace();
        return;
      }

      const bonus =
        350 +
        Math.max(0, fc.remainingCredits) * 2 +
        Math.max(0, Math.round((cap - fc.p99Ms) * 0.25));
      setGameState((prev) => ({...prev, score: prev.score + bonus}));
      gameAudio.playLevelUpStinger();
      setSimStatusMsg({
        tone: 'ok',
        text: `Wave stabilized! +${bonus} pts.`,
      });
      setTradeoffResult(null);
      setPhase('WARGAME');
    }
  }, [spawnFloatingBadge]);

  const executeSingleTickRef = useRef(executeSingleTick);
  executeSingleTickRef.current = executeSingleTick;

  // --- TRIGGER ADVANCE CLOCK ---
  const triggerAdvanceClock = useCallback(() => {
    if (
      gameStateRef.current.status !== 'PLAYING' ||
      phaseRef.current !== 'LIVE_BOARD' ||
      isGameMenuOpenRef.current ||
      causalReplayRef.current?.active
    ) {
      return;
    }
    if (isSimRunningRef.current) {
      if (!autoAdvanceTicksRef.current) {
        gameAudio.playCrispClick();
        executeSingleTickRef.current();
      }
      return;
    }
    gameAudio.playConfirmSelect();
    setSelectedModule(null);
    setCutMode(false);
    setInspectorNodeId(null);
    setSimTick(0);
    setSaturationStreak(0);
    setIsSimRunning(true);
    simTickTimerRef.current = 0.08;
    setSimStatusMsg({tone: 'info', text: 'Running live fault ticks…'});
  }, []);

  // --- POINTER TO LOGICAL CANVAS COORDS ---
  const getCanvasPoint = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>): {x: number; y: number} => {
      const canvas = canvasRef.current;
      if (!canvas) return {x: 0, y: 0};
      const rect = canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * canvasWidth,
        y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * canvasHeight,
      };
    },
    [canvasWidth, canvasHeight],
  );

  const handleCanvasPointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (
        gameStateRef.current.status !== 'PLAYING' ||
        phaseRef.current !== 'LIVE_BOARD' ||
        isGameMenuOpenRef.current ||
        isSimRunningRef.current ||
        causalReplayRef.current?.active
      ) {
        return;
      }
      const pt = getCanvasPoint(e);
      pointerPosRef.current = pt;
      const sc = scenarioRef.current;
      const snapR = THEME.portSnapRadius;

      // 1. Check output ports first for wiring
      if (!selectedModuleRef.current && !cutModeRef.current) {
        for (const node of sc.nodes) {
          const outPort = getPortPos(node, 'out');
          if (Math.hypot(pt.x - outPort.x, pt.y - outPort.y) <= snapR * 0.95) {
            dragRef.current = {
              active: true,
              fromNodeId: node.id,
              startX: pt.x,
              startY: pt.y,
              curX: pt.x,
              curY: pt.y,
              moved: false,
              snapTargetId: null,
            };
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {}
            gameAudio.playPortSnap(true);
            return;
          }
        }
        // Tap-to-wire completion
        if (pendingFromRef.current) {
          for (const node of sc.nodes) {
            const inPort = getPortPos(node, 'in');
            const box = getNodeBox(node.kind);
            if (
              node.id !== pendingFromRef.current &&
              (Math.hypot(pt.x - inPort.x, pt.y - inPort.y) <= snapR + 4 ||
                Math.hypot(pt.x - node.x, pt.y - node.y) <=
                  Math.max(box.w, box.h) * 0.6)
            ) {
              connectNodes(pendingFromRef.current, node.id);
              pendingFromRef.current = null;
              return;
            }
          }
          pendingFromRef.current = null;
        }
      }

      // 2. Check nodes (module install OR open contextual mini inspector)
      for (let i = 0; i < sc.nodes.length; i++) {
        const node = sc.nodes[i];
        const box = getNodeBox(node.kind);
        if (
          Math.abs(pt.x - node.x) <= box.w * 0.6 &&
          Math.abs(pt.y - node.y) <= box.h * 0.6
        ) {
          setFocusedNodeIdx(i);
          if (selectedModuleRef.current) {
            installModuleOnNode(node.id, selectedModuleRef.current);
          } else {
            gameAudio.playCrispClick();
            setInspectorNodeId((prev) => (prev === node.id ? null : node.id));
          }
          return;
        }
      }

      // 3. Check edges (generous >= 22px hit radius)
      let bestEdge: EdgeDef | null = null;
      let bestDist: number = THEME.cableHitWidth + 2;
      for (const edge of edgesRef.current) {
        const from = sc.nodes.find((n) => n.id === edge.from);
        const to = sc.nodes.find((n) => n.id === edge.to);
        if (!from || !to) continue;
        const d = distanceToBezier(buildEdgeCurve(from, to, edge), pt.x, pt.y);
        if (d < bestDist) {
          bestDist = d;
          bestEdge = edge;
        }
      }
      if (bestEdge) {
        toggleEdge(bestEdge.id);
        return;
      }

      // Clicking empty canvas dismisses inspector & active tools cleanly
      setInspectorNodeId(null);
    },
    [connectNodes, getCanvasPoint, installModuleOnNode, toggleEdge],
  );

  const handleCanvasPointerMove = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const pt = getCanvasPoint(e);
      pointerPosRef.current = pt;

      const sc = scenarioRef.current;
      if (dragRef.current.active) {
        dragRef.current.curX = pt.x;
        dragRef.current.curY = pt.y;
        if (
          Math.hypot(
            pt.x - dragRef.current.startX,
            pt.y - dragRef.current.startY,
          ) > 10
        ) {
          dragRef.current.moved = true;
        }
        let snapKey: string | null = null;
        let snapValid = false;
        const snapThresh = THEME.portSnapRadius + 20;
        for (const node of sc.nodes) {
          const inPort = getPortPos(node, 'in');
          const dPort = Math.hypot(pt.x - inPort.x, pt.y - inPort.y);
          const dBody = Math.hypot(pt.x - node.x, pt.y - node.y);
          if (Math.min(dPort, dBody * 0.72) < snapThresh) {
            snapKey = node.id;
            snapValid = node.id !== dragRef.current.fromNodeId;
            break;
          }
        }
        dragRef.current.snapTargetId = snapKey;
        if (snapKey && snapKey !== lastSnapTargetRef.current) {
          gameAudio.playPortSnap(snapValid);
        }
        lastSnapTargetRef.current = snapKey;
        return;
      }
      lastSnapTargetRef.current = null;
      dragRef.current.snapTargetId = null;

      let foundNode: string | null = null;
      let foundPort: string | null = null;
      for (const node of sc.nodes) {
        const outPort = getPortPos(node, 'out');
        if (
          Math.hypot(pt.x - outPort.x, pt.y - outPort.y) <=
          THEME.portSnapRadius * 0.9
        ) {
          foundPort = `out:${node.id}`;
        }
        const box = getNodeBox(node.kind);
        if (
          Math.abs(pt.x - node.x) <= box.w * 0.62 &&
          Math.abs(pt.y - node.y) <= box.h * 0.62
        ) {
          foundNode = node.id;
          break;
        }
      }
      if (foundPort && foundPort !== lastHoverPortRef.current) {
        gameAudio.playHoverMicroTone();
      }
      lastHoverPortRef.current = foundPort;
      hoveredNodeIdRef.current = foundNode;

      if (!foundNode) {
        let bestEdge: string | null = null;
        let bestD: number = THEME.cableHitWidth + 2;
        for (const edge of edgesRef.current) {
          const from = sc.nodes.find((n) => n.id === edge.from);
          const to = sc.nodes.find((n) => n.id === edge.to);
          if (!from || !to) continue;
          const d = distanceToBezier(buildEdgeCurve(from, to, edge), pt.x, pt.y);
          if (d < bestD) {
            bestD = d;
            bestEdge = edge.id;
          }
        }
        hoveredEdgeIdRef.current = bestEdge;
      } else {
        hoveredEdgeIdRef.current = null;
      }
    },
    [getCanvasPoint],
  );

  const handleCanvasPointerUp = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!dragRef.current.active) return;
      try {
        if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {}
      const fromId = dragRef.current.fromNodeId;
      const moved = dragRef.current.moved;
      const pt = getCanvasPoint(e);
      dragRef.current.active = false;
      dragRef.current.fromNodeId = null;
      dragRef.current.snapTargetId = null;

      if (!fromId) return;
      if (!moved) {
        pendingFromRef.current = fromId;
        setSimStatusMsg({
          tone: 'info',
          text: `Tap destination node to wire from ${fromId}.`,
        });
        return;
      }

      const sc = scenarioRef.current;
      let targetNodeId: string | null = null;
      let bestDist = THEME.portSnapRadius + 20;
      for (const node of sc.nodes) {
        if (node.id === fromId) continue;
        const inPort = getPortPos(node, 'in');
        const dPort = Math.hypot(pt.x - inPort.x, pt.y - inPort.y);
        const dBody = Math.hypot(pt.x - node.x, pt.y - node.y);
        const d = Math.min(dPort, dBody * 0.72);
        if (d < bestDist) {
          bestDist = d;
          targetNodeId = node.id;
        }
      }
      if (targetNodeId) {
        connectNodes(fromId, targetNodeId);
      }
    },
    [connectNodes, getCanvasPoint],
  );

  // --- SEMANTIC VISE HANDLER ---
  const activeProbe = currentScenario.semanticProbes[probeIndex];
  const answerProbe = useCallback(
    (optionId: string) => {
      if (!activeProbe || probeFeedback) return;
      const chosen = activeProbe.options.find((o) => o.id === optionId);
      if (!chosen) return;
      if (chosen.isCollision) {
        const combo = probeStreakRef.current;
        probeStreakRef.current = combo + 1;
        gameAudio.playSemanticProbeResult(true, combo);
        const speedBonus = probeTimer > 0 ? probeTimer * 15 : 0;
        setGameState((prev) => ({
          ...prev,
          score: prev.score + 120 + speedBonus,
        }));
        setProbeFeedback({ok: true, text: chosen.note, chosenId: chosen.id});
      } else {
        probeStreakRef.current = 0;
        gameAudio.playSemanticProbeResult(false, 0);
        setProbeFeedback({ok: false, text: chosen.note, chosenId: chosen.id});
      }
    },
    [activeProbe, probeFeedback, probeTimer],
  );

  const toneBreakerTripped =
    currentScenario.toneFragility > (getConfig('toneBreakerThreshold') as number);
  const depthBreakerTripped =
    currentScenario.causalDepth >= (getConfig('causalBreakerDepth') as number);

  const advanceFromProbe = useCallback(() => {
    gameAudio.playCrispClick();
    if (probeIndex + 1 < currentScenario.semanticProbes.length) {
      setProbeIndex((i) => i + 1);
      setProbeFeedback(null);
      setProbeTimer(getConfig('semanticProbeSeconds') as number);
      return;
    }
    if (currentScenario.diffLines && toneBreakerTripped) {
      setPhase('FORENSIC_DIFF');
      setBreakerBanner('CIRCUIT BREAKER 1 FLIPPED: FORENSIC DIFF AUDIT');
      gameAudio.playCircuitBreakerFlip(1);
    } else {
      setPhase('LIVE_BOARD');
      setBreakerBanner('CIRCUIT BREAKER 2 FLIPPED: LIVE FAULTLINE BOARD');
      gameAudio.playCircuitBreakerFlip(2);
    }
  }, [currentScenario, probeIndex, toneBreakerTripped]);

  // --- FORENSIC DIFF HANDLER ---
  const totalDiffBugs = useMemo(
    () => (currentScenario.diffLines ?? []).filter((l) => l.isBug).length,
    [currentScenario],
  );
  const toggleDiffLine = (lineId: string) => {
    const line = currentScenario.diffLines?.find((l) => l.id === lineId);
    if (!line || flaggedDiffIds.includes(lineId)) return;
    if (line.isBug) {
      const next = [...flaggedDiffIds, lineId];
      gameAudio.playDiffFinding(next.length, totalDiffBugs);
      setFlaggedDiffIds(next);
      setGameState((prev) => ({...prev, score: prev.score + 110}));
      setDiffFeedback({
        tone: 'ok',
        text: `${line.severity}: ${line.explanation}`,
      });
    } else {
      gameAudio.playDiffCleanCheck();
      setShakingLineId(lineId);
      window.setTimeout(
        () => setShakingLineId((id) => (id === lineId ? null : id)),
        300,
      );
      setDiffFeedback({
        tone: 'hint',
        text: `Line ${line.lineNo} is safe. Check added (+) lines for wildcard scopes, disabled ACLs, or bypassed gates.`,
      });
    }
  };

  // --- WARGAME TRADEOFF HANDLER ---
  const answerTradeoff = (optionId: string) => {
    const opt = currentScenario.tradeoff.options.find((o) => o.id === optionId);
    if (!opt || tradeoffResult) return;
    gameAudio.playTradeoffPick(opt.optimal);
    setTradeoffResult(opt.rationale);
    const updatedScore = gameStateRef.current.score + opt.scoreBonus;
    setGameState((prev) => ({...prev, score: updatedScore}));

    if (currentScenario.isGenerated) {
      setProceduralStats((prev) => {
        const tier = currentScenario.tier ?? 1;
        const digest = currentScenario.digest;
        const prevBest = prev.bestScoresByDigest[digest] ?? 0;
        const bestScore = Math.max(prevBest, updatedScore);
        const entry: RecentGeneratedEntry = {
          digest,
          seed: currentScenario.seed ?? genSeed,
          domainFocus: currentScenario.domainFocus ?? genDomain,
          tier,
          title: currentScenario.title,
          codename: currentScenario.codename ?? digest,
          bestScore,
          cleared: true,
        };
        const updated: ProceduralStats = {
          generatedStabilizedCount: prev.generatedStabilizedCount + 1,
          highestTierCleared: Math.max(prev.highestTierCleared, tier),
          recentGeneratedDigests: [
            entry,
            ...prev.recentGeneratedDigests.filter((r) => r.digest !== digest),
          ].slice(0, 8),
          bestScoresByDigest: {
            ...prev.bestScoresByDigest,
            [digest]: bestScore,
          },
        };
        saveProceduralStats(updated);
        return updated;
      });
    } else {
      const nextProgress = {
        ...progress,
        [currentScenario.index]: {
          completed: true,
          score: Math.max(
            progress[currentScenario.index]?.score ?? 0,
            updatedScore,
          ),
        },
      };
      setProgress(nextProgress);
      saveProgress(nextProgress);
    }
  };

  const proceedAfterTradeoff = () => {
    gameAudio.playCrispClick();
    if (currentScenario.isGenerated) {
      setPhase('SCENARIO_CLEAR');
      return;
    }
    if (currentScenario.index >= TOTAL_SCENARIOS) {
      setGameState((prev) => ({...prev, status: 'VICTORY'}));
    } else {
      setPhase('SCENARIO_CLEAR');
    }
  };

  // --- KEYBOARD CONTROLS (Esc cancels active tool first, 1-6 modules, Space clock, R/C cut, U undo, A/D focus) ---
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const targetEl = e.target as HTMLElement | null;
      if (
        targetEl?.isContentEditable ||
        targetEl?.closest?.('input, textarea, select')
      ) {
        return;
      }

      if (e.key === 'Escape' || e.code === 'Escape') {
        if (isHowToPlayOpen) {
          e.preventDefault();
          setIsHowToPlayOpen(false);
          return;
        }
        // Cancel active tool / mode / inspector first before pausing!
        if (
          gameStateRef.current.status === 'PLAYING' &&
          !isGameMenuOpen &&
          (selectedModuleRef.current ||
            cutModeRef.current ||
            pendingFromRef.current ||
            inspectorNodeIdRef.current)
        ) {
          e.preventDefault();
          gameAudio.playCrispClick();
          setSelectedModule(null);
          setCutMode(false);
          pendingFromRef.current = null;
          setInspectorNodeId(null);
          return;
        }
        if (gameStateRef.current.status === 'PLAYING') {
          e.preventDefault();
          gameAudio.playCrispClick();
          setIsGameMenuOpen((prev) => !prev);
          return;
        }
        if (showDagSelector) {
          e.preventDefault();
          setShowDagSelector(false);
          return;
        }
        if (gameStateRef.current.status === 'START') {
          exitChat({}).catch(() => {});
          return;
        }
        return;
      }

      if (
        gameStateRef.current.status !== 'PLAYING' ||
        isGameMenuOpen ||
        isHowToPlayOpen
      ) {
        return;
      }

      // Keyboard shortcuts inside Semantic Vise phase (1-4 select, Enter/Space advance)
      if (phaseRef.current === 'SEMANTIC_VISE' && activeProbe) {
        const idx = Number(e.key) - 1;
        if (idx >= 0 && idx < activeProbe.options.length && !probeFeedback) {
          e.preventDefault();
          answerProbe(activeProbe.options[idx].id);
          return;
        }
        if ((e.key === 'Enter' || e.key === ' ') && probeFeedback) {
          e.preventDefault();
          advanceFromProbe();
          return;
        }
        return;
      }

      if (phaseRef.current !== 'LIVE_BOARD') return;

      const sc = scenarioRef.current;
      if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        triggerAdvanceClock();
        return;
      }
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        setFocusedNodeIdx((prev) => {
          const next = (prev + 1) % sc.nodes.length;
          gameAudio.playFocusTick(next);
          return next;
        });
        return;
      }
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        setFocusedNodeIdx((prev) => {
          const next = (prev - 1 + sc.nodes.length) % sc.nodes.length;
          gameAudio.playFocusTick(next);
          return next;
        });
        return;
      }
      if (e.key === 'u' || e.key === 'U') {
        handleUndo();
        return;
      }
      if (e.key === 'c' || e.key === 'C') {
        e.preventDefault();
        gameAudio.playCrispClick();
        setSelectedModule(null);
        setCutMode((v) => !v);
        return;
      }
      if (e.key === 'r' || e.key === 'R') {
        const faultEdge = edgesRef.current.find(
          (ed) =>
            ed.active &&
            (ed.isRetryLoop || ed.isCachePollution || ed.isStallEdge),
        );
        if (faultEdge) {
          toggleEdge(faultEdge.id);
        } else {
          setCutMode((prev) => !prev);
        }
        return;
      }
      if (e.key === 'Enter') {
        const node = sc.nodes[focusedNodeIdxRef.current];
        if (node && selectedModuleRef.current) {
          installModuleOnNode(node.id, selectedModuleRef.current);
        } else if (node) {
          setInspectorNodeId((prev) => (prev === node.id ? null : node.id));
        }
        return;
      }
      const numIdx = Number(e.key) - 1;
      if (numIdx >= 0 && numIdx < sc.availableModules.length) {
        const m = sc.availableModules[numIdx];
        setSelectedModule((prev) => (prev === m ? null : m));
        setCutMode(false);
        gameAudio.playEquipTick(numIdx);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeProbe,
    advanceFromProbe,
    answerProbe,
    exitChat,
    handleUndo,
    installModuleOnNode,
    isGameMenuOpen,
    isHowToPlayOpen,
    probeFeedback,
    showDagSelector,
    toggleEdge,
    triggerAdvanceClock,
  ]);

  // --- MAIN UPDATE & DRAW LOOP ---
  const update = (dt: number) => {
    elapsedRef.current += dt;

    if (shakeRef.current.time > 0) {
      shakeRef.current.time = Math.max(0, shakeRef.current.time - dt);
    }
    if (hitStopRef.current > 0) {
      hitStopRef.current = Math.max(0, hitStopRef.current - dt);
      return;
    }

    if (isGameMenuOpenRef.current) return;

    const sc = scenarioRef.current;
    const renderers = renderersRef.current;
    const activeEdges = edgesRef.current.filter((e) => e.active);
    const fc = forecastRef.current;

    if (renderers) {
      for (const node of sc.nodes) {
        const r = renderers[node.kind];
        if (!r) continue;
        const st =
          animStatesRef.current[node.id] ?? createInitialAnimState('idle');
        animStatesRef.current[node.id] = r.getNextState(st, dt);
      }
      for (const modKey of Object.keys(MODULE_CATALOG)) {
        const r = renderers[modKey];
        if (!r) continue;
        const st =
          animStatesRef.current[`mod_${modKey}`] ??
          createInitialAnimState('idle');
        animStatesRef.current[`mod_${modKey}`] = r.getNextState(st, dt);
      }
      for (const pKey of [
        'packet_healthy',
        'hazard_retry',
        'hazard_injection',
        'data_courier',
      ]) {
        const r = renderers[pKey];
        if (!r) continue;
        const st =
          animStatesRef.current[pKey] ?? createInitialAnimState('idle');
        animStatesRef.current[pKey] = r.getNextState(st, dt);
      }
    }

    const baseSpeed = getConfig('basePacketSpeed') as number;
    const spawnInterval = isSimRunningRef.current
      ? fc.hasRetryLoop
        ? 0.22
        : 0.38
      : 0.72;
    spawnTimerRef.current += dt;
    if (spawnTimerRef.current >= spawnInterval && activeEdges.length > 0) {
      spawnTimerRef.current = 0;
      const picked = activeEdges[Math.floor(Math.random() * activeEdges.length)];
      let kind: PacketEntity['kind'] = 'healthy';
      if (picked.isRetryLoop && fc.hasRetryLoop) kind = 'retry';
      else if (picked.isInjectionPath && fc.hasUnmitigatedInjection)
        kind = 'injection';
      else if (picked.isCachePollution && fc.hasCachePollution) kind = 'retry';
      else if (picked.isStallEdge && fc.hasStallEdge) kind = 'retry';
      else if (
        picked.isUnscopedWrite &&
        fc.hasUnscopedDbWrite &&
        Math.random() < 0.5
      ) {
        kind = 'injection';
      }

      if (packetsRef.current.length < 34) {
        packetsRef.current.push({
          id: nextPacketIdRef.current++,
          edgeId: picked.id,
          t: 0,
          speed:
            baseSpeed *
            (picked.isStallEdge && fc.hasStallEdge
              ? 0.38
              : kind === 'retry'
                ? 1.45
                : isSimRunningRef.current
                  ? 1.35
                  : 0.78),
          kind,
          deflected: false,
        });
      }
    }

    const keptPackets: PacketEntity[] = [];
    for (const pkt of packetsRef.current) {
      const ed = activeEdges.find((e) => e.id === pkt.edgeId);
      if (!ed) continue;
      pkt.t += pkt.speed * dt;
      if (pkt.t >= 1) {
        if (pkt.kind === 'injection') {
          const toNode = sc.nodes.find((n) => n.id === ed.to);
          if (
            toNode &&
            (installedRef.current[toNode.id] === 'prompt_shield' ||
              installedRef.current[toNode.id] === 'tool_proxy')
          ) {
            spawnBurst(toNode.x, toNode.y, THEME.cyan, 6, true);
            if (elapsedRef.current - lastDeflectBadgeRef.current > 0.9) {
              lastDeflectBadgeRef.current = elapsedRef.current;
              spawnFloatingBadge(
                toNode.x,
                toNode.y - 46,
                'BLOCKED',
                THEME.cyan,
                0.85,
              );
            }
            if (isSimRunningRef.current) gameAudio.playPacketDeflect();
          }
        }
        continue;
      }
      keptPackets.push(pkt);
    }
    packetsRef.current = keptPackets;

    const keptParticles: Particle[] = [];
    for (const pt of particlesRef.current) {
      pt.life -= dt;
      if (pt.life <= 0) continue;
      if (pt.kind === 'ring') {
        pt.radius =
          pt.maxRadius * (1 - Math.max(0, pt.life / Math.max(0.01, pt.maxLife)));
      } else {
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vx *= 0.94;
        pt.vy *= 0.94;
      }
      keptParticles.push(pt);
    }
    particlesRef.current = keptParticles;

    const keptBadges: FloatingBadge[] = [];
    for (const b of floatingBadgesRef.current) {
      b.life -= dt;
      if (b.life <= 0) continue;
      if (!reduceMotionRef.current) {
        b.y -= 28 * dt;
      }
      keptBadges.push(b);
    }
    floatingBadgesRef.current = keptBadges;

    // Causal Replay animated hop progression
    if (causalReplayRef.current?.active) {
      replayTimerRef.current += dt;
      const totalEdges = Math.max(1, causalReplayRef.current.edgeIds.length);
      const nextStep = Math.min(
        totalEdges - 1,
        Math.floor(replayTimerRef.current / 0.72),
      );
      if (nextStep !== causalReplayRef.current.step) {
        setCausalReplay((prev) =>
          prev ? {...prev, step: nextStep} : prev,
        );
      }
      if (replayTimerRef.current >= 2.8) {
        const reason = causalReplayRef.current.reason;
        setCausalReplay(null);
        setLastFailureReason(reason);
        setGameState((prev) => ({...prev, status: 'GAME_OVER'}));
      }
      return;
    }

    // Discrete-event simulation wave ticks
    if (
      isSimRunningRef.current &&
      autoAdvanceTicksRef.current &&
      gameStateRef.current.status === 'PLAYING'
    ) {
      simTickTimerRef.current -= dt;
      if (simTickTimerRef.current <= 0) {
        simTickTimerRef.current = 0.78;
        executeSingleTickRef.current();
      }
    }
  };

  const draw = (ctx: CanvasRenderingContext2D) => {
    prepareCanvas(ctx, canvasWidth, canvasHeight);
    ctx.imageSmoothingEnabled = true;

    ctx.save();
    if (shakeRef.current.time > 0 && !reduceMotionRef.current) {
      const s = shakeRef.current.amp * (shakeRef.current.time / 0.3);
      ctx.translate(
        (Math.random() - 0.5) * s * 2,
        (Math.random() - 0.5) * s * 2,
      );
    }

    // 1. Background blueprint
    drawBackground(
      ctx,
      assets['bg_incident_bridge'],
      canvasWidth,
      canvasHeight,
      THEME.bgObsidian,
      0,
      0,
    );

    // Subtle schematic grid
    ctx.save();
    ctx.strokeStyle = 'rgba(45, 226, 230, 0.038)';
    ctx.lineWidth = 1;
    for (let gx = 80; gx < canvasWidth; gx += 80) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, canvasHeight);
      ctx.stroke();
    }
    for (let gy = 80; gy < canvasHeight; gy += 80) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(canvasWidth, gy);
      ctx.stroke();
    }
    ctx.restore();

    const sc = scenarioRef.current;
    const fc = forecastRef.current;
    const renderers = renderersRef.current;
    const replay = causalReplayRef.current;
    const showInteractiveBoard =
      gameStateRef.current.status === 'START' ||
      phaseRef.current === 'LIVE_BOARD' ||
      Boolean(replay?.active);
    const armedMod = selectedModuleRef.current;
    const isCutActive = cutModeRef.current;
    const curBudget = getScenarioBudget(sc);

    // 2. Column stage dividers (subtle blueprint lane headers below top status strip)
    if (showInteractiveBoard) {
      ctx.save();
      ctx.font = `600 11px ${THEME.fontMono}`;
      ctx.fillStyle = 'rgba(138, 160, 180, 0.36)';
      ctx.textAlign = 'center';
      ctx.fillText('INGRESS', 160, 74);
      ctx.fillText('ORCHESTRATION', 435, 74);
      ctx.fillText('WORKERS & RAG', 745, 74);
      ctx.fillText('PROTECTED TARGETS', 1145, 74);
      ctx.restore();
    }

    // 3. Dim spotlight overlay during Causal Replay
    if (replay?.active) {
      ctx.fillStyle = 'rgba(8, 12, 18, 0.62)';
      ctx.fillRect(0, 0, canvasWidth, canvasHeight);
    }

    // Precompute collision-aware label layouts
    ctx.font = `700 11px ${THEME.fontMono}`;
    const labelLayouts = showInteractiveBoard
      ? computeEdgeLabelLayouts(
          sc,
          edgesRef.current,
          fc,
          (txt) => ctx.measureText(txt).width,
          hoveredEdgeIdRef.current,
          isCutActive,
        )
      : {};

    // 4. Draw Directed Bézier Cables + Animated Flow Chevrons
    for (const edge of edgesRef.current) {
      const from = sc.nodes.find((n) => n.id === edge.from);
      const to = sc.nodes.find((n) => n.id === edge.to);
      if (!from || !to) continue;
      const curve = buildEdgeCurve(from, to, edge);

      const replayIdx = replay?.active ? replay.edgeIds.indexOf(edge.id) : -1;
      const isReplayEdge = replayIdx >= 0;
      const isReplayActiveStep = isReplayEdge && replayIdx <= (replay?.step ?? 0);
      const isHovered = hoveredEdgeIdRef.current === edge.id;
      const isStorm = edge.active && fc.retryEdgeIds.includes(edge.id);
      const isStall = edge.active && fc.stallEdgeIds.includes(edge.id);
      const isInjection =
        edge.active && edge.isInjectionPath && fc.hasUnmitigatedInjection;
      const isLeak =
        edge.active && edge.isCachePollution && fc.hasCachePollution;
      const isUnscoped =
        edge.active && edge.isUnscopedWrite && fc.hasUnscopedDbWrite;

      ctx.save();
      ctx.lineCap = 'round';

      if (!edge.active) {
        ctx.strokeStyle = isHovered
          ? 'rgba(45, 226, 230, 0.85)'
          : 'rgba(62, 82, 102, 0.48)';
        ctx.lineWidth = isHovered ? 3.5 : 2;
        ctx.setLineDash([7, 9]);
        ctx.beginPath();
        ctx.moveTo(curve.x0, curve.y0);
        ctx.bezierCurveTo(
          curve.cx1,
          curve.cy1,
          curve.cx2,
          curve.cy2,
          curve.x1,
          curve.y1,
        );
        ctx.stroke();

        const mid = evalBezier(curve, 0.5);
        ctx.setLineDash([]);
        ctx.fillStyle = THEME.bgPanel;
        ctx.beginPath();
        ctx.arc(mid.x, mid.y, isHovered ? 13 : 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = isHovered ? THEME.emerald : '#4A6178';
        ctx.lineWidth = isHovered ? 2 : 1.5;
        ctx.stroke();
        ctx.fillStyle = isHovered ? THEME.emerald : '#7C94AB';
        ctx.font = `700 12px ${THEME.fontMono}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('+', mid.x, mid.y + 0.5);
        if (isHovered && showInteractiveBoard) {
          const prev = previewToggleEdgeDelta(
            sc,
            edgesRef.current,
            installedRef.current,
            edge.id,
            curBudget,
            assistOnRef.current,
          );
          const tipTxt = prev
            ? `RESTORE · ${prev.badges.join(' · ')}`
            : `RESTORE ${edge.latencyMs}ms`;
          ctx.font = `700 10px ${THEME.fontMono}`;
          const tw = ctx.measureText(tipTxt).width + 14;
          ctx.fillStyle = 'rgba(12, 20, 26, 0.96)';
          drawRoundedRect(ctx, mid.x - tw / 2, mid.y - 36, tw, 20, 6);
          ctx.fill();
          ctx.strokeStyle = prev?.warning ? THEME.amber : THEME.emerald;
          ctx.lineWidth = 1.25;
          ctx.stroke();
          ctx.fillStyle = prev?.warning ? THEME.amber : THEME.emerald;
          ctx.fillText(tipTxt, mid.x, mid.y - 26);
        }
        ctx.restore();
        continue;
      }

      let color: string = THEME.cyan;
      if (isReplayActiveStep || isStorm || isUnscoped) color = THEME.crimson;
      else if (isInjection) color = THEME.violet;
      else if (isLeak || isStall) color = THEME.amber;
      else if (edge.label === 'GROUNDED') color = THEME.emerald;

      const dimForReplay = Boolean(replay?.active && !isReplayActiveStep);
      const dimForModule = Boolean(armedMod && !isHovered);
      const cutHighlight = isHovered || (isCutActive && isEdgeFaulty(edge));

      // Cable outer glow
      ctx.strokeStyle = cutHighlight && isHovered ? THEME.crimson : color;
      ctx.globalAlpha = dimForReplay
        ? 0.08
        : isReplayActiveStep
          ? 0.45
          : isHovered
            ? 0.42
            : isStorm
              ? 0.3
              : dimForModule
                ? 0.06
                : 0.14;
      ctx.lineWidth = isReplayActiveStep ? 16 : isHovered ? 13 : 9;
      ctx.beginPath();
      ctx.moveTo(curve.x0, curve.y0);
      ctx.bezierCurveTo(
        curve.cx1,
        curve.cy1,
        curve.cx2,
        curve.cy2,
        curve.x1,
        curve.y1,
      );
      ctx.stroke();

      // Core cable line
      ctx.strokeStyle = isHovered && isCutActive ? THEME.crimson : color;
      ctx.globalAlpha = dimForReplay
        ? 0.2
        : isReplayActiveStep
          ? 1
          : isHovered
            ? 1
            : dimForModule
              ? 0.34
              : 0.88;
      ctx.lineWidth = isReplayActiveStep ? 5.2 : isHovered ? 4.8 : 3.2;
      if (isStorm || isLeak || isStall || isReplayActiveStep) {
        ctx.setLineDash([12, 7]);
        ctx.lineDashOffset = reduceMotionRef.current
          ? 0
          : -elapsedRef.current * (isStorm ? 74 : isStall ? 26 : 46);
      } else {
        ctx.setLineDash([]);
      }
      ctx.beginPath();
      ctx.moveTo(curve.x0, curve.y0);
      ctx.bezierCurveTo(
        curve.cx1,
        curve.cy1,
        curve.cx2,
        curve.cy2,
        curve.x1,
        curve.y1,
      );
      ctx.stroke();
      ctx.setLineDash([]);

      // Animated directional flow chevrons along active cables
      if (!dimForReplay && !dimForModule) {
        const chevronCount = Math.abs(to.x - from.x) > 360 ? 3 : 2;
        const speed = isStorm ? 0.55 : isStall ? 0.14 : 0.28;
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.globalAlpha = isHovered ? 0.95 : 0.52;
        for (let ci = 0; ci < chevronCount; ci++) {
          const baseT = (ci + 0.5) / chevronCount;
          const ct = reduceMotionRef.current
            ? baseT
            : (baseT + elapsedRef.current * speed) % 1;
          if (ct < 0.14 || ct > 0.88) continue;
          const pos = evalBezier(curve, ct);
          const tan = evalBezierTangent(curve, ct);
          const ang = Math.atan2(tan.dy, tan.dx);
          ctx.beginPath();
          ctx.moveTo(
            pos.x - Math.cos(ang - 0.65) * 6.5,
            pos.y - Math.sin(ang - 0.65) * 6.5,
          );
          ctx.lineTo(pos.x, pos.y);
          ctx.lineTo(
            pos.x - Math.cos(ang + 0.65) * 6.5,
            pos.y - Math.sin(ang + 0.65) * 6.5,
          );
          ctx.stroke();
        }
      }

      // Directional arrowhead near destination
      const tip = evalBezier(curve, 0.92);
      const prev = evalBezier(curve, 0.85);
      const ang = Math.atan2(tip.y - prev.y, tip.x - prev.x);
      ctx.globalAlpha = dimForReplay ? 0.2 : 1;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(tip.x, tip.y);
      ctx.lineTo(
        tip.x - Math.cos(ang - 0.5) * 11,
        tip.y - Math.sin(ang - 0.5) * 11,
      );
      ctx.lineTo(
        tip.x - Math.cos(ang + 0.5) * 11,
        tip.y - Math.sin(ang + 0.5) * 11,
      );
      ctx.closePath();
      ctx.fill();

      // Replay step number badge
      if (isReplayActiveStep) {
        const rm = evalBezier(curve, 0.5);
        ctx.fillStyle = THEME.crimson;
        ctx.beginPath();
        ctx.arc(rm.x, rm.y, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = `700 12px ${THEME.fontMono}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(replayIdx + 1), rm.x, rm.y + 0.5);
      }

      ctx.restore();
    }

    // 4b. Draw collision-aware frosted cable label pills ON TOP of cables
    if (showInteractiveBoard && !replay?.active) {
      for (const edge of edgesRef.current) {
        const lay = labelLayouts[edge.id];
        if (!lay || !edge.active) continue;
        const isHovered = hoveredEdgeIdRef.current === edge.id;
        const isStorm = fc.retryEdgeIds.includes(edge.id);
        const isStall = fc.stallEdgeIds.includes(edge.id);
        const isInjection =
          Boolean(edge.isInjectionPath && fc.hasUnmitigatedInjection);
        const isLeak = Boolean(edge.isCachePollution && fc.hasCachePollution);
        const isUnscoped = Boolean(
          edge.isUnscopedWrite && fc.hasUnscopedDbWrite,
        );

        let accent: string = THEME.cyan;
        if (isStorm || isUnscoped) accent = THEME.crimson;
        else if (isInjection) accent = THEME.violet;
        else if (isLeak || isStall) accent = THEME.amber;
        else if (edge.label === 'GROUNDED') accent = THEME.emerald;

        ctx.save();
        ctx.globalAlpha = armedMod && !isHovered ? 0.32 : 1;

        // Subtle leader line connecting shifted pill cleanly back to its cable midpoint
        if (lay.shifted) {
          ctx.strokeStyle = isHovered ? THEME.crimson : `${accent}66`;
          ctx.lineWidth = 1;
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.moveTo(lay.anchorX, lay.anchorY);
          ctx.lineTo(lay.x, lay.y);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = isHovered ? THEME.crimson : accent;
          ctx.beginPath();
          ctx.arc(lay.anchorX, lay.anchorY, 3, 0, Math.PI * 2);
          ctx.fill();
        }

        const pillColor = isHovered ? THEME.crimson : accent;
        const text = isHovered ? `✂ CUT · ${lay.compactText}` : lay.compactText;
        ctx.font = `700 10.5px ${THEME.fontMono}`;
        const pillW = Math.max(lay.w, ctx.measureText(text).width + 16);
        const pillH = lay.h;

        ctx.fillStyle = isHovered
          ? 'rgba(54, 15, 24, 0.96)'
          : 'rgba(11, 17, 24, 0.94)';
        drawRoundedRect(
          ctx,
          lay.x - pillW / 2,
          lay.y - pillH / 2,
          pillW,
          pillH,
          6,
        );
        ctx.fill();
        ctx.strokeStyle = isHovered ? '#FF8EA2' : pillColor;
        ctx.lineWidth = isHovered ? 1.8 : 1.25;
        ctx.stroke();

        ctx.fillStyle = isHovered ? '#FFE3E8' : pillColor;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, lay.x, lay.y + 0.5);

        // On hover / Cut Mode show full secondary metrics + projected delta preview pill!
        if (isHovered || (isCutActive && lay.isFault)) {
          const prev = previewToggleEdgeDelta(
            sc,
            edgesRef.current,
            installedRef.current,
            edge.id,
            curBudget,
            assistOnRef.current,
          );
          const subText = isHovered && prev
            ? prev.badges.join(' · ')
            : lay.detailText;
          const subColor =
            isHovered && prev
              ? prev.warning
                ? THEME.amber
                : prev.positive
                  ? THEME.emerald
                  : THEME.textPrimary
              : THEME.textMuted;
          ctx.font = `700 9.5px ${THEME.fontMono}`;
          const sw = ctx.measureText(subText).width + 12;
          const sy = lay.y + pillH / 2 + 11;
          ctx.fillStyle = 'rgba(11, 17, 24, 0.96)';
          drawRoundedRect(ctx, lay.x - sw / 2, sy - 9, sw, 17, 5);
          ctx.fill();
          ctx.strokeStyle = `${subColor}88`;
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle = subColor;
          ctx.fillText(subText, lay.x, sy);
        }

        ctx.restore();
      }
    }

    // 5. Dragging cable preview with magnetic spring-snap halo
    if (dragRef.current.active && dragRef.current.fromNodeId) {
      const fromNode = sc.nodes.find(
        (n) => n.id === dragRef.current.fromNodeId,
      );
      if (fromNode) {
        const p0 = getPortPos(fromNode, 'out');
        const snapId = dragRef.current.snapTargetId;
        const snapNode =
          snapId && snapId !== fromNode.id
            ? sc.nodes.find((n) => n.id === snapId)
            : null;
        const p1 = snapNode
          ? getPortPos(snapNode, 'in')
          : {x: dragRef.current.curX, y: dragRef.current.curY};
        const dx = Math.max(60, Math.abs(p1.x - p0.x) * 0.45);
        const invalidSelf = snapId === fromNode.id;

        ctx.save();
        ctx.strokeStyle = invalidSelf
          ? THEME.crimson
          : snapNode
            ? THEME.emerald
            : THEME.cyan;
        ctx.lineWidth = snapNode ? 4 : 3;
        ctx.setLineDash([8, 6]);
        ctx.lineDashOffset = reduceMotionRef.current
          ? 0
          : -elapsedRef.current * 45;
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.bezierCurveTo(p0.x + dx, p0.y, p1.x - dx, p1.y, p1.x, p1.y);
        ctx.stroke();
        ctx.setLineDash([]);

        if (snapNode) {
          ctx.strokeStyle = THEME.emerald;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(p1.x, p1.y, THEME.portSnapRadius * 0.62, 0, Math.PI * 2);
          ctx.stroke();
          ctx.font = `700 9.5px ${THEME.fontMono}`;
          const stxt = 'SNAP';
          const sw = 42;
          ctx.fillStyle = 'rgba(10, 26, 20, 0.96)';
          drawRoundedRect(ctx, p1.x - sw / 2, p1.y - 34, sw, 17, 5);
          ctx.fill();
          ctx.strokeStyle = THEME.emerald;
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle = THEME.emerald;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(stxt, p1.x, p1.y - 25.5);
        }
        ctx.restore();
      }
    }

    // 6. Animated Data Packets flowing along active cables
    if (renderers) {
      for (const pkt of packetsRef.current) {
        const ed = edgesRef.current.find(
          (e) => e.id === pkt.edgeId && e.active,
        );
        if (!ed) continue;
        const from = sc.nodes.find((n) => n.id === ed.from);
        const to = sc.nodes.find((n) => n.id === ed.to);
        if (!from || !to) continue;
        const pos = evalBezier(buildEdgeCurve(from, to, ed), pkt.t);
        const size = pkt.kind === 'healthy' ? 23 : 29;
        const key =
          pkt.kind === 'retry'
            ? 'hazard_retry'
            : pkt.kind === 'injection'
              ? 'hazard_injection'
              : 'packet_healthy';
        const r = renderers[key];
        const st =
          animStatesRef.current[key] ?? createInitialAnimState('idle');
        if (r) {
          ctx.save();
          if (replay?.active && !replay.edgeIds.includes(ed.id)) {
            ctx.globalAlpha = 0.2;
          }
          r.draw(
            ctx,
            st,
            pos.x - size / 2,
            pos.y - size / 2,
            size,
            size,
            assets,
          );
          ctx.restore();
        }
      }
    }

    // 7. Ambient Data Source Courier Sprite
    if (renderers && renderers['data_courier'] && !replay?.active) {
      const anchorNode =
        sc.nodes.find((n) => n.kind === 'searchStore') ??
        sc.nodes.find((n) => n.kind === 'vectorCache') ??
        sc.nodes[0];
      if (anchorNode) {
        const cx =
          anchorNode.x + Math.sin(elapsedRef.current * 1.15) * 34 - 68;
        const cy =
          anchorNode.y - 46 + Math.cos(elapsedRef.current * 2.1) * 6;
        const courierState =
          animStatesRef.current['data_courier'] ??
          createInitialAnimState('idle');
        ctx.save();
        ctx.globalAlpha = armedMod ? 0.35 : 0.85;
        renderers['data_courier'].draw(
          ctx,
          courierState,
          cx - 20,
          cy - 20,
          40,
          40,
          assets,
          Math.cos(elapsedRef.current * 1.15) < 0,
        );
        ctx.restore();
      }
    }

    // 8. Draw Topology Nodes with Crisp Health Status Rings + Module Badges + Delta Previews
    sc.nodes.forEach((node, idx) => {
      const {w, h} = getNodeBox(node.kind);
      const isFocused =
        phaseRef.current === 'LIVE_BOARD' &&
        focusedNodeIdxRef.current === idx &&
        gameStateRef.current.status === 'PLAYING';
      const isSelected = inspectorNodeIdRef.current === node.id;
      const isHovered = hoveredNodeIdRef.current === node.id;
      const isReplayBreach = Boolean(
        replay?.active && replay.nodeId === node.id,
      );
      const mod = installedRef.current[node.id];
      const compatible = Boolean(
        armedMod &&
          node.acceptsSocket &&
          MODULE_CATALOG[armedMod].compatibleKinds.includes(node.kind),
      );
      const isWiringTarget = Boolean(
        (dragRef.current.active && dragRef.current.fromNodeId !== node.id) ||
          (pendingFromRef.current && pendingFromRef.current !== node.id),
      );

      // Compute semantic health status ring color
      const nodeHasLoop = edgesRef.current.some(
        (e) =>
          e.active &&
          fc.retryEdgeIds.includes(e.id) &&
          (e.from === node.id || e.to === node.id),
      );
      const nodeCritical =
        isReplayBreach ||
        (node.kind === 'warehouseDb' && fc.hasUnscopedDbWrite) ||
        (node.kind === 'intake' && fc.hasUnmitigatedInjection) ||
        (node.kind === 'worker' && fc.missingSandbox) ||
        nodeHasLoop;
      const nodeWarn =
        (node.kind === 'searchStore' && fc.missingGrounding) ||
        (node.kind === 'sessionVault' && fc.hasCachePollution) ||
        (node.kind === 'vectorCache' && fc.hasCachePollution) ||
        (node.kind === 'orchestrator' &&
          (fc.missingHumanGate || fc.missingFinopsOrEval || fc.hasStallEdge));

      let ringColor: string = THEME.emerald;
      if (isReplayBreach || nodeCritical) ringColor = THEME.crimson;
      else if (nodeWarn) ringColor = THEME.amber;
      else if (isSelected || isFocused || mod) ringColor = THEME.cyan;

      if (compatible) ringColor = THEME.emerald;

      const dimForIncompatible = Boolean(armedMod && !compatible);
      const dimForReplay = Boolean(replay?.active && !isReplayBreach);

      ctx.save();
      ctx.globalAlpha = dimForReplay ? 0.28 : dimForIncompatible ? 0.42 : 1;

      // Ambient status halo
      const rHalo = Math.max(w, h) * 0.65;
      const pulse = reduceMotionRef.current
        ? 0.4
        : 0.34 + 0.16 * Math.sin(elapsedRef.current * 4.2 + idx);
      const grad = ctx.createRadialGradient(
        node.x,
        node.y,
        rHalo * 0.25,
        node.x,
        node.y,
        rHalo,
      );
      grad.addColorStop(0, `${ringColor}48`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.globalAlpha =
        dimForReplay || dimForIncompatible
          ? 0.12
          : isReplayBreach || compatible || isSelected
            ? 0.92
            : isHovered
              ? 0.78
              : nodeCritical
                ? pulse + 0.3
                : pulse;
      ctx.beginPath();
      ctx.arc(node.x, node.y, Math.max(0, rHalo), 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = dimForReplay ? 0.28 : dimForIncompatible ? 0.42 : 1;

      // Crisp Status Ring around node housing
      const baseRingR = Math.max(w, h) * 0.52;
      ctx.strokeStyle = ringColor;
      ctx.lineWidth = compatible || isSelected || isReplayBreach ? 3 : 2;
      ctx.globalAlpha = dimForReplay
        ? 0.2
        : dimForIncompatible
          ? 0.25
          : compatible || isSelected || isFocused || nodeCritical
            ? 0.95
            : 0.62;
      if (compatible || isWiringTarget) {
        ctx.setLineDash([7, 5]);
        ctx.lineDashOffset = reduceMotionRef.current
          ? 0
          : -elapsedRef.current * 24;
      }
      ctx.beginPath();
      ctx.arc(
        node.x,
        node.y,
        Math.max(0, baseRingR + (compatible ? 5 : 0)),
        0,
        Math.PI * 2,
      );
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = dimForReplay ? 0.28 : dimForIncompatible ? 0.42 : 1;

      // Animated node sprite (aspect-locked!)
      const r = renderers?.[node.kind];
      const st =
        animStatesRef.current[node.id] ?? createInitialAnimState('idle');
      if (r) {
        r.draw(ctx, st, node.x - w / 2, node.y - h / 2, w, h, assets);
      } else {
        ctx.fillStyle = THEME.bgNode;
        ctx.strokeStyle = ringColor;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(node.x, node.y, Math.max(0, w * 0.44), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Draw ports (input left, output right)
      const inPort = getPortPos(node, 'in');
      const outPort = getPortPos(node, 'out');
      for (const [port, isOut] of [
        [inPort, false],
        [outPort, true],
      ] as const) {
        const highlight =
          (isOut && !isWiringTarget && isHovered) ||
          (!isOut && isWiringTarget) ||
          (pendingFromRef.current === node.id && isOut);
        ctx.fillStyle = highlight ? THEME.emerald : THEME.bgPanel;
        ctx.strokeStyle = highlight ? '#FFFFFF' : THEME.cyan;
        ctx.lineWidth = highlight ? 2.5 : 2;
        ctx.beginPath();
        ctx.arc(
          port.x,
          port.y,
          Math.max(0, highlight ? THEME.portRadius + 2 : THEME.portRadius - 1),
          0,
          Math.PI * 2,
        );
        ctx.fill();
        ctx.stroke();
      }

      // Installed defensive module mini-sprite badge docked neatly top-right
      if (mod) {
        const modDef = MODULE_CATALOG[mod];
        const bx = node.x + w * 0.4;
        const by = node.y - h * 0.36;
        ctx.fillStyle = THEME.bgPanel;
        ctx.strokeStyle = modDef.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(bx, by, 21, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        const mr = renderers?.[mod];
        const mst =
          animStatesRef.current[`mod_${mod}`] ?? createInitialAnimState('idle');
        if (mr) {
          mr.draw(ctx, mst, bx - 16, by - 16, 32, 32, assets);
        }
        // Compact pill label above the installed badge
        ctx.font = `700 8.5px ${THEME.fontMono}`;
        const tag = MODULE_SHORT_BADGE[mod];
        const tw = ctx.measureText(tag).width + 8;
        ctx.fillStyle = 'rgba(11, 17, 24, 0.96)';
        drawRoundedRect(ctx, bx - tw / 2, by - 32, tw, 13, 4);
        ctx.fill();
        ctx.strokeStyle = modDef.color;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = modDef.color;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(tag, bx, by - 25.2);
      }

      // Module Equipped Target Cost & Ghost Delta Preview Chip
      if (compatible && armedMod && showInteractiveBoard && !replay?.active) {
        const prev = previewInstallModuleDelta(
          sc,
          edgesRef.current,
          installedRef.current,
          node.id,
          armedMod,
          curBudget,
          assistOnRef.current,
        );
        if (prev) {
          const isHot = isHovered || isFocused;
          const previewText = isHot
            ? prev.badges.join(' · ')
            : prev.affordable
              ? prev.netCost > 0
                ? `−${prev.netCost} CR`
                : 'SWAP'
              : `Need +${prev.netCost - fc.remainingCredits} CR`;
          const pColor = !prev.affordable
            ? THEME.crimson
            : prev.positive
              ? THEME.emerald
              : THEME.cyan;
          ctx.font = `700 10px ${THEME.fontMono}`;
          const pw = ctx.measureText(previewText).width + 14;
          const py = node.y - h * 0.56 - 20;
          ctx.fillStyle = 'rgba(10, 18, 24, 0.96)';
          drawRoundedRect(ctx, node.x - pw / 2, py - 10, pw, 20, 6);
          ctx.fill();
          ctx.strokeStyle = pColor;
          ctx.lineWidth = isHot ? 1.8 : 1.2;
          ctx.stroke();
          ctx.fillStyle = pColor;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(previewText, node.x, py + 0.5);
        }
      }

      // Crisp Service-Named Label Plate with custom vector icon badge beneath node
      const roleMeta = NODE_ROLE_META[node.kind];
      const modMeta = mod ? MODULE_ROLE_META[mod] : null;
      const accentColor = isReplayBreach
        ? THEME.crimson
        : modMeta
          ? modMeta.color
          : roleMeta.color;
      const iconKey = modMeta
        ? modMeta.icon
        : getNodeIconKey(node.kind, node.subLabel);
      const subText = modMeta
        ? `${modMeta.name.toUpperCase()} · ${modMeta.roleCode}`
        : node.subLabel;

      const labelY = node.y + h * 0.54 + 10;
      ctx.font = `700 12px ${THEME.fontDisplay}`;
      const titleW = ctx.measureText(node.label).width;
      ctx.font = `600 9px ${THEME.fontMono}`;
      const subW = ctx.measureText(subText).width;
      const chipSize = 22;
      const textBlockW = Math.max(titleW, subW);
      const lw = Math.max(chipSize + 10 + textBlockW + 16, 124);
      const lh = 34;
      const plateX = node.x - lw / 2;
      const plateY = labelY - 10;

      ctx.fillStyle = 'rgba(12, 18, 25, 0.95)';
      drawRoundedRect(ctx, plateX, plateY, lw, lh, 8);
      ctx.fill();
      ctx.strokeStyle = isReplayBreach
        ? THEME.crimson
        : isSelected
          ? THEME.cyan
          : mod
            ? modMeta!.color
            : `${roleMeta.color}77`;
      ctx.lineWidth = isSelected || isReplayBreach ? 1.8 : 1.2;
      ctx.stroke();

      const chipX = plateX + 6;
      const chipY = plateY + (lh - chipSize) / 2;
      ctx.fillStyle = THEME.bgNode;
      drawRoundedRect(ctx, chipX, chipY, chipSize, chipSize, 5);
      ctx.fill();
      ctx.strokeStyle = `${accentColor}88`;
      ctx.lineWidth = 1;
      ctx.stroke();
      drawNodeGlyphOnCanvas(
        ctx,
        iconKey,
        chipX + chipSize / 2,
        chipY + chipSize / 2,
        15,
        accentColor,
      );

      const textX = chipX + chipSize + 7;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = `700 11.5px ${THEME.fontDisplay}`;
      ctx.fillStyle = THEME.textPrimary;
      ctx.fillText(node.label, textX, plateY + 12);
      ctx.font = `600 8.5px ${THEME.fontMono}`;
      ctx.fillStyle = modMeta ? modMeta.color : accentColor;
      ctx.fillText(subText, textX, plateY + 24.5);

      ctx.restore();
    });

    // 9. Particles & Shockwave Rings
    for (const pt of particlesRef.current) {
      ctx.save();
      const alpha = Math.max(0, pt.life / Math.max(0.01, pt.maxLife));
      ctx.globalAlpha = alpha;
      if (pt.kind === 'ring') {
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = 3 * alpha + 0.5;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, Math.max(0, pt.radius), 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, Math.max(0, pt.radius), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 10. Floating World-Space Micro-Feedback Badges
    for (const b of floatingBadgesRef.current) {
      const alpha = Math.min(1, (b.life / Math.max(0.01, b.maxLife)) * 1.8);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `700 11px ${THEME.fontMono}`;
      const bw = ctx.measureText(b.text).width + 16;
      const bh = 22;
      ctx.fillStyle = 'rgba(10, 16, 22, 0.94)';
      drawRoundedRect(ctx, b.x - bw / 2, b.y - bh / 2, bw, bh, 6);
      ctx.fill();
      ctx.strokeStyle = b.color;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = b.color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.text, b.x, b.y + 0.5);
      ctx.restore();
    }

    ctx.restore();
  };

  // --- REF-CACHED GAME LOOP ---
  const updateRef = useRef(update);
  const drawRef = useRef(draw);
  updateRef.current = update;
  drawRef.current = draw;

  useEffect(() => {
    if (!isPageVisible) return;
    stepperRef.current = createFixedStepper(
      getConfig('stepMs') as number,
      getConfig('maxSubSteps') as number,
    );
    let raf = 0;
    const loop = (time: number) => {
      stepperRef.current?.(time, (dt) => updateRef.current(dt));
      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) drawRef.current(ctx);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [isPageVisible, assetsReady]);

  const isMusicPlaying =
    gameState.status === 'PLAYING' && !isGameMenuOpen && !isHowToPlayOpen;

  const p99Ratio = Math.max(0, Math.min(1, forecast.p99Ms / Math.max(1, latencyCap)));
  const p99Color =
    forecast.p99Ms <= latencyCap * 0.85
      ? THEME.emerald
      : forecast.p99Ms <= latencyCap
        ? THEME.amber
        : THEME.crimson;
  const satColor =
    forecast.saturationPct >= 95
      ? THEME.crimson
      : forecast.saturationPct >= 70
        ? THEME.amber
        : THEME.cyan;

  const phaseOrder: Array<{id: ScenarioPhase; short: string}> = [
    {id: 'SEMANTIC_VISE', short: '1 VISE'},
    {id: 'FORENSIC_DIFF', short: '2 DIFF'},
    {id: 'LIVE_BOARD', short: '3 BOARD'},
    {id: 'WARGAME', short: '4 GOV'},
  ];
  const currentPhaseIdx = phaseOrder.findIndex((p) => p.id === phase);
  const probeMaxSec = getConfig('semanticProbeSeconds') as number;

  // Inspector contextual calculations
  const inspectorNodeFaultEdge = inspectorNode
    ? edges.find(
        (e) =>
          e.active &&
          isEdgeFaulty(e) &&
          (e.from === inspectorNode.id || e.to === inspectorNode.id),
      )
    : undefined;
  const inspectorSuggestedMod = inspectorNode
    ? getSuggestedModuleForNode(
        inspectorNode,
        forecast,
        currentScenario.availableModules,
        installed,
      )
    : null;
  const inspectorInstalledMod = inspectorNode
    ? installed[inspectorNode.id]
    : undefined;
  const inspectorPinRight = inspectorNode ? inspectorNode.x < canvasWidth / 2 : true;

  const riskCount = faultChecklist.length;

  return (
    <div
      className="fixed inset-0 w-screen h-screen overflow-hidden touch-none flex flex-col select-none"
      style={{
        backgroundColor: THEME.bgObsidian,
        color: THEME.textPrimary,
        fontFamily: THEME.fontDisplay,
      }}>
      {!assetsReady && (
        <div className="absolute inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-[#0E141B] text-[#E6F1F8]">
          <Activity className="text-[#2DE2E6] animate-pulse" size={32} />
          <div className="text-sm font-mono tracking-widest uppercase text-[#8AA0B4]">
            Initializing Incident Bridge…
          </div>
        </div>
      )}

      <BackgroundMusic
        url={BACKGROUND_MUSIC_URL}
        isPlaying={isMusicPlaying}
        isMuted={musicMuted}
        volume={(getConfig('defaultMusicVolume') as number) * bgmDuck}
      />

      {/* SLIM SINGLE-LINE TOP TELEMETRY BAR */}
      <header className="w-full max-w-full overflow-x-hidden shrink-0 z-20 flex flex-wrap items-center justify-between gap-x-1.5 gap-y-1 px-2 sm:px-3 py-1.5 bg-[#0B1117]/95 border-b border-[#1E2E3E]">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          {/* Brand + Digest */}
          <span
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#15202B] border border-[#2DE2E6]/40 text-[#2DE2E6] text-[10px] sm:text-xs font-bold whitespace-nowrap"
            style={{fontFamily: THEME.fontMono}}>
            <ServiceIcon icon="bridge" size={12} />
            <span className="max-[480px]:hidden">Faultline</span>
            <span className="text-[#8AA0B4] max-[480px]:hidden">·</span>
            <span>{currentScenario.digest}</span>
          </span>

          {/* Subtle Phase Stepper */}
          {gameState.status === 'PLAYING' && (
            <div className="max-[760px]:hidden flex flex-wrap items-center gap-0.5 min-w-0 px-1 py-0.5 rounded bg-[#0E141B] border border-[#1E2E3E]">
              {phaseOrder.map((st, si) => {
                const isDone = currentPhaseIdx > si || phase === 'SCENARIO_CLEAR';
                const isActive = st.id === phase;
                return (
                  <React.Fragment key={st.id}>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold whitespace-nowrap ${
                        isActive
                          ? 'bg-[#17303C] text-[#2DE2E6] border border-[#2DE2E6]/50'
                          : isDone
                            ? 'text-[#38E58B]'
                            : 'text-[#5C7388]'
                      }`}>
                      {isDone ? '✓ ' : ''}
                      {st.short}
                    </span>
                    {si < phaseOrder.length - 1 && (
                      <span className="text-[9px] text-[#354B60]">›</span>
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          )}

          {/* Credits */}
          <span
            className="px-1.5 py-0.5 rounded bg-[#15202B] border border-[#26384B] text-[#E6F1F8] text-[10px] sm:text-xs font-bold whitespace-nowrap"
            style={{fontFamily: THEME.fontMono}}
            title="Remaining module budget credits">
            <span className="text-[#2DE2E6]">{forecast.remainingCredits}</span>
            <span className="text-[#8AA0B4] ml-0.5">CR</span>
          </span>

          {/* p99 with live target bar */}
          <span
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] sm:text-xs font-bold whitespace-nowrap ${
              forecast.p99Ms <= latencyCap
                ? 'bg-[#10261E] border-[#38E58B]/50 text-[#38E58B]'
                : 'bg-[#2C141B] border-[#FF4D6D]/60 text-[#FF4D6D]'
            }`}
            style={{fontFamily: THEME.fontMono}}
            title={`Target p99 under ${latencyCap}ms`}>
            <span>p99 {forecast.p99Ms}</span>
            <span className="max-[440px]:hidden w-8 h-1.5 rounded-full bg-[#091118] overflow-hidden inline-block">
              <span
                className="block h-full rounded-full transition-all"
                style={{
                  width: `${Math.round(p99Ratio * 100)}%`,
                  backgroundColor: p99Color,
                }}
              />
            </span>
          </span>

          {/* SAT with live % bar */}
          <span
            className={`max-[420px]:hidden inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] sm:text-xs font-bold whitespace-nowrap ${
              forecast.saturationPct >= 95
                ? 'bg-[#2C141B] border-[#FF4D6D]/60 text-[#FF4D6D]'
                : forecast.saturationPct >= 70
                  ? 'bg-[#2A2111] border-[#F6AE2D]/50 text-[#F6AE2D]'
                  : 'bg-[#15202B] border-[#26384B] text-[#8AA0B4]'
            }`}
            style={{fontFamily: THEME.fontMono}}
            title="Concurrency saturation percentage">
            <span>SAT {forecast.saturationPct}%</span>
            <span className="max-[560px]:hidden w-7 h-1.5 rounded-full bg-[#091118] overflow-hidden inline-block">
              <span
                className="block h-full rounded-full transition-all"
                style={{
                  width: `${forecast.saturationPct}%`,
                  backgroundColor: satColor,
                }}
              />
            </span>
          </span>

          {/* Score */}
          <span
            className="px-1.5 py-0.5 rounded bg-[#15202B] border border-[#26384B] text-[#F6AE2D] text-[10px] sm:text-xs font-bold whitespace-nowrap"
            style={{fontFamily: THEME.fontMono}}>
            {gameState.score} PT
          </span>

          {/* Live Tick Pips */}
          {gameState.status === 'PLAYING' && phase === 'LIVE_BOARD' && (
            <span
              className="max-[560px]:hidden inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#15202B] border border-[#26384B] text-[10px] font-mono whitespace-nowrap"
              title={`Wave progress: ${simTick}/${ticksPerWave} ticks`}>
              <span className="text-[#8AA0B4] mr-0.5">T</span>
              {Array.from({length: ticksPerWave}).map((_, ti) => (
                <span
                  key={ti}
                  className={`w-1.5 h-1.5 rounded-full ${
                    ti < simTick
                      ? 'bg-[#38E58B]'
                      : isSimRunning && ti === simTick
                        ? 'bg-[#2DE2E6] animate-pulse'
                        : 'bg-[#2E4357]'
                  }`}
                />
              ))}
            </span>
          )}

          {/* Compact Circuit Breaker Chips */}
          {gameState.status === 'PLAYING' && (
            <span
              title={`Circuit Breaker 1: Tone Fragility ${currentScenario.toneFragility.toFixed(2)} (cutoff > ${getConfig('toneBreakerThreshold')})`}
              className={`max-[660px]:hidden px-1.5 py-0.5 rounded border text-[9.5px] font-bold whitespace-nowrap ${
                toneBreakerTripped
                  ? 'bg-[#2C141B] border-[#FF4D6D]/60 text-[#FF4D6D]'
                  : 'bg-[#15202B] border-[#26384B] text-[#6D859B]'
              }`}
              style={{fontFamily: THEME.fontMono}}>
              CB1:{toneBreakerTripped ? 'DIFF' : 'OK'}
            </span>
          )}
          {gameState.status === 'PLAYING' && (
            <span
              title={`Circuit Breaker 2: Causal Depth ${currentScenario.causalDepth} (cutoff >= ${getConfig('causalBreakerDepth')})`}
              className={`max-[660px]:hidden px-1.5 py-0.5 rounded border text-[9.5px] font-bold whitespace-nowrap ${
                depthBreakerTripped
                  ? 'bg-[#10282A] border-[#2DE2E6]/60 text-[#2DE2E6]'
                  : 'bg-[#15202B] border-[#26384B] text-[#6D859B]'
              }`}
              style={{fontFamily: THEME.fontMono}}>
              CB2:{depthBreakerTripped ? 'SIM' : 'OK'}
            </span>
          )}
        </div>

        {/* Right Controls: Audio + Menu */}
        <div className="flex flex-wrap items-center gap-1 min-w-0 shrink-0">
          <button type="button"
            onClick={() => {
              const m = gameAudio.toggleMute();
              setSfxMuted(m);
            }}
            aria-label={sfxMuted ? 'Unmute Audio' : 'Mute Audio'}
            title={sfxMuted ? 'Unmute SFX' : 'Mute SFX'}
            className="shrink-0 min-h-[34px] min-w-[34px] rounded-lg bg-[#15202B] hover:bg-[#1E2E3E] border border-[#26384B] text-[#8AA0B4] hover:text-[#2DE2E6] flex items-center justify-center transition-colors">
            {sfxMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
          </button>
          <button type="button"
            onClick={() => {
              gameAudio.playCrispClick();
              setIsGameMenuOpen((prev) => !prev);
            }}
            aria-label="Menu"
            className="shrink-0 min-h-[34px] sm:min-h-[36px] px-2.5 py-1 rounded-lg bg-[#15202B] hover:bg-[#1E2E3E] border border-[#2DE2E6]/40 text-[#E6F1F8] text-xs font-bold flex items-center gap-1.5 transition-colors">
            <Menu size={15} />
            <span className="max-[400px]:hidden">Menu</span>
          </button>
        </div>
      </header>

      {/* MAIN FULL-BLEED CANVAS STAGE */}
      <div className="flex-1 w-full min-h-0 relative flex items-center justify-center bg-[#0E141B]">
        <canvas
          ref={canvasRef}
          width={canvasWidth}
          height={canvasHeight}
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={handleCanvasPointerMove}
          onPointerUp={handleCanvasPointerUp}
          onPointerCancel={handleCanvasPointerUp}
          style={{
            aspectRatio: `${canvasWidth} / ${canvasHeight}`,
            width: `min(100%, calc(100vh * ${canvasWidth} / ${canvasHeight}))`,
          }}
          className={`h-auto max-w-full max-h-full ${
            cutMode ? 'cursor-crosshair' : 'cursor-pointer'
          }`}
        />

        {/* CIRCUIT BREAKER TRANSITION BANNER */}
        {breakerBanner && gameState.status === 'PLAYING' && (
          <div className="absolute top-12 left-1/2 -translate-x-1/2 z-20 pointer-events-none px-3 py-1 rounded-full bg-[#15202B]/95 border border-[#F6AE2D] text-[#F6AE2D] text-[10.5px] font-bold font-mono tracking-wide shadow-lg whitespace-nowrap">
            <Zap size={12} className="inline mr-1 -mt-0.5" />
            {breakerBanner}
          </div>
        )}

        {/* LIVE BOARD: SLIM INCIDENT STATUS STRIP + INSPECTOR + MODULE DOCK */}
        {gameState.status === 'PLAYING' &&
          phase === 'LIVE_BOARD' &&
          !causalReplay?.active && (
            <>
              {/* Live Objective Checklist Strip (cleanly docked at top of canvas, never covering nodes) */}
              <div className="absolute top-1.5 inset-x-2 z-10 pointer-events-none flex flex-wrap items-center justify-between gap-1.5">
                {/* Left: Live compact fault checklist pips */}
                <div
                  className="pointer-events-auto flex flex-wrap items-center gap-1 bg-[#0B1118]/95 backdrop-blur-md border border-[#26384B] rounded-lg px-1.5 py-1 shadow-[0_8px_24px_rgba(0,0,0,0.72)]"
                  style={{backgroundColor: 'rgba(11, 17, 24, 0.96)'}}>
                  {faultChecklist.length === 0 ? (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#0F2A1E] border border-[#38E58B]/60 text-[#38E58B] text-[10px] font-mono font-bold whitespace-nowrap">
                      <Check size={11} />
                      <span>All Invariants Green</span>
                    </span>
                  ) : (
                    faultChecklist.slice(0, 4).map((item) => (
                      <button type="button"
                        key={item.id}
                        onClick={() => {
                          if (!item.targetNodeId) return;
                          const idx = currentScenario.nodes.findIndex(
                            (n) => n.id === item.targetNodeId,
                          );
                          if (idx >= 0) {
                            gameAudio.playFocusTick(idx);
                            setFocusedNodeIdx(idx);
                            setInspectorNodeId(item.targetNodeId);
                          }
                        }}
                        title={`Click to inspect ${item.label}`}
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-mono font-bold whitespace-nowrap transition-colors ${
                          item.severity === 'critical'
                            ? 'bg-[#2B1218] border-[#FF4D6D]/60 text-[#FF8AA0] hover:border-[#FF4D6D]'
                            : 'bg-[#261E0F] border-[#F6AE2D]/55 text-[#F6AE2D] hover:border-[#F6AE2D]'
                        }`}>
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            item.severity === 'critical'
                              ? 'bg-[#FF4D6D]'
                              : 'bg-[#F6AE2D]'
                          }`}
                        />
                        <span>{item.shortLabel}</span>
                      </button>
                    ))
                  )}
                  {faultChecklist.length > 4 && (
                    <span className="px-1 text-[9.5px] font-mono text-[#8AA0B4]">
                      +{faultChecklist.length - 4}
                    </span>
                  )}
                </div>

                {/* Right: Transient toast + quick Undo + Hint */}
                <div className="pointer-events-auto flex items-center gap-1.5">
                  {(isSimRunning || simStatusMsg) && (
                    <div
                      className={`max-[580px]:hidden px-2.5 py-1 rounded-md border text-[10px] font-mono font-semibold backdrop-blur-md shadow-[0_8px_24px_rgba(0,0,0,0.82)] whitespace-nowrap ${
                        isSimRunning
                          ? 'bg-[#0D212B]/95 border-[#2DE2E6]/75 text-[#67F0F3]'
                          : simStatusMsg?.tone === 'ok'
                            ? 'bg-[#0C241A]/95 border-[#38E58B]/75 text-[#5CF2A4]'
                            : simStatusMsg?.tone === 'bad'
                              ? 'bg-[#281118]/95 border-[#FF4D6D]/75 text-[#FFB3C1]'
                              : simStatusMsg?.tone === 'warn'
                                ? 'bg-[#241B0D]/95 border-[#F6AE2D]/75 text-[#FFD275]'
                                : 'bg-[#0F1822]/95 border-[#334B63] text-[#F1F5F9]'
                      }`}
                      style={{
                        backgroundColor: isSimRunning
                          ? 'rgba(13, 33, 43, 0.97)'
                          : simStatusMsg?.tone === 'ok'
                            ? 'rgba(12, 36, 26, 0.97)'
                            : simStatusMsg?.tone === 'bad'
                              ? 'rgba(40, 17, 24, 0.97)'
                              : simStatusMsg?.tone === 'warn'
                                ? 'rgba(36, 27, 13, 0.97)'
                                : 'rgba(15, 24, 34, 0.97)',
                      }}>
                      {isSimRunning
                        ? `TICK ${simTick}/${ticksPerWave} · POOL ${tokenPool} TOK`
                        : simStatusMsg?.text}
                    </div>
                  )}

                  {undoStack.length > 0 && !isSimRunning && (
                    <button type="button"
                      onClick={handleUndo}
                      aria-label="Quick Undo"
                      className="min-h-[28px] px-2 py-0.5 rounded-md bg-[#0B1117]/90 border border-[#26384B] hover:border-[#2DE2E6]/60 text-[#B8C9D9] hover:text-[#E6F1F8] text-[10px] font-mono font-bold flex items-center gap-1">
                      <RotateCw size={11} className="-scale-x-100" />
                      <span className="max-[440px]:hidden">Undo</span>
                    </button>
                  )}

                  <button type="button"
                    onClick={() => setShowHintBanner((v) => !v)}
                    aria-label="Hint"
                    className={`min-h-[28px] px-2 py-0.5 rounded-md border text-[10px] font-mono font-bold flex items-center gap-1 transition-colors ${
                      showHintBanner
                        ? 'bg-[#17303C] border-[#2DE2E6] text-[#2DE2E6]'
                        : 'bg-[#0B1117]/90 border-[#26384B] text-[#8AA0B4] hover:text-[#2DE2E6]'
                    }`}>
                    <HelpCircle size={12} />
                    <span>Hint</span>
                  </button>
                </div>
              </div>

              {/* Expandable Hint Drawer */}
              {showHintBanner && (
                <div
                  className="absolute top-11 right-2 z-20 pointer-events-auto w-auto max-w-[min(24rem,calc(100vw-1rem))] max-h-[calc(100%-7rem)] overflow-y-auto px-3.5 py-2.5 rounded-xl bg-[#0B1118] backdrop-blur-md border border-[#2DE2E6]/75 ring-1 ring-[#F6AE2D]/20 text-[11.5px] text-[#F1F5F9] shadow-[0_14px_36px_rgba(0,0,0,0.88)]"
                  style={{backgroundColor: 'rgba(11, 17, 24, 0.98)'}}>
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="space-y-1.5 min-w-0">
                      <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#102630] border border-[#2DE2E6]/70 text-[9.5px] font-mono font-bold uppercase tracking-wider text-[#2DE2E6]">
                        <HelpCircle size={10} />
                        <span>Golden Path Hint</span>
                      </div>
                      <div className="leading-snug text-[#F1F5F9] font-medium">
                        {currentScenario.goldenHint}
                      </div>
                      {currentScenario.goldenFixSummary && (
                        <div className="px-2.5 py-1.5 rounded-md bg-[#0E241C] border border-[#38E58B]/55 text-[10.5px] font-mono font-semibold text-[#5CF2A4] leading-snug">
                          {currentScenario.goldenFixSummary}
                        </div>
                      )}
                    </div>
                    <button type="button"
                      onClick={() => setShowHintBanner(false)}
                      aria-label="Close hint"
                      className="p-1 rounded-md bg-[#15202B] hover:bg-[#1E2E3E] border border-[#26384B] hover:border-[#2DE2E6]/70 text-[#CBD5E1] hover:text-white shrink-0 transition-colors">
                      <X size={14} />
                    </button>
                  </div>
                </div>
              )}

              {/* Contextual Edge-Pinned Mini Node Inspector (never covers selected node!) */}
              {inspectorNode && !selectedModule && !isSimRunning && (
                <div
                  className={`absolute top-11 z-20 pointer-events-auto w-[228px] max-w-[46vw] p-2.5 rounded-xl bg-[#0B1117]/96 backdrop-blur-md border border-[#2DE2E6]/55 shadow-2xl flex flex-col gap-2 ${
                    inspectorPinRight ? 'right-2' : 'left-2'
                  }`}>
                  <div className="flex items-start justify-between gap-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <ServiceIcon
                        icon={getNodeIconKey(
                          inspectorNode.kind,
                          inspectorNode.subLabel,
                        )}
                        size={14}
                        framed
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#E6F1F8] truncate leading-tight">
                          {inspectorNode.label}
                        </div>
                        <div className="text-[9px] font-mono text-[#8AA0B4] leading-tight">
                          {inspectorNode.subLabel} · {inspectorNode.baseLatencyMs}ms
                        </div>
                      </div>
                    </div>
                    <button type="button"
                      onClick={() => setInspectorNodeId(null)}
                      aria-label="Close inspector"
                      className="text-[#8AA0B4] hover:text-white shrink-0 p-0.5">
                      <X size={13} />
                    </button>
                  </div>

                  {inspectorInstalledMod && (
                    <div className="flex items-center justify-between gap-1 px-2 py-1 rounded-md bg-[#12202B] border border-[#26384B]">
                      <span className="text-[10px] font-mono font-bold text-[#38E58B] truncate">
                        {MODULE_CATALOG[inspectorInstalledMod].label}
                      </span>
                      <span className="text-[9.5px] font-mono text-[#8AA0B4]">
                        {MODULE_CATALOG[inspectorInstalledMod].cost} CR
                      </span>
                    </div>
                  )}

                  {inspectorNode.hint && (
                    <div className="text-[10px] text-[#9FB4C7] leading-snug">
                      {inspectorNode.hint}
                    </div>
                  )}

                  <div className="flex flex-col gap-1.5">
                    {inspectorSuggestedMod && (
                      <button type="button"
                        onClick={() => {
                          installModuleOnNode(
                            inspectorNode.id,
                            inspectorSuggestedMod,
                          );
                        }}
                        className="w-full min-h-[34px] px-2 py-1 rounded-lg bg-[#123228] hover:bg-[#194437] border border-[#38E58B]/70 text-[#38E58B] text-[10.5px] font-bold flex items-center justify-between gap-1 transition-colors">
                        <span className="truncate">
                          + {MODULE_CATALOG[inspectorSuggestedMod].label}
                        </span>
                        <span className="font-mono text-[9.5px] shrink-0">
                          {MODULE_CATALOG[inspectorSuggestedMod].cost} CR
                        </span>
                      </button>
                    )}

                    {inspectorNodeFaultEdge && (
                      <button type="button"
                        onClick={() => toggleEdge(inspectorNodeFaultEdge.id)}
                        className="w-full min-h-[34px] px-2 py-1 rounded-lg bg-[#34161F] hover:bg-[#471D2A] border border-[#FF4D6D]/70 text-[#FFB3C1] text-[10.5px] font-bold flex items-center justify-center gap-1 transition-colors">
                        <ScissorsGlyph size={12} />
                        <span>Cut Fault Edge</span>
                      </button>
                    )}

                    {inspectorInstalledMod && (
                      <button type="button"
                        onClick={() => installModuleOnNode(inspectorNode.id, null)}
                        className="w-full min-h-[32px] px-2 py-1 rounded-lg bg-[#15202B] hover:bg-[#1E2E3E] border border-[#26384B] text-[#F6AE2D] text-[10px] font-mono font-bold transition-colors">
                        Remove / Refund (+
                        {MODULE_CATALOG[inspectorInstalledMod].cost} CR)
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Bottom Module Dock + Advance Clock */}
              <div className="absolute bottom-2 inset-x-2 z-10 pointer-events-none flex items-end justify-center">
                <div className="pointer-events-auto max-w-full flex items-center gap-1.5 overflow-x-auto touch-auto px-2 py-1.5 rounded-xl bg-[#0B1117]/95 backdrop-blur-md border border-[#1E2E3E] shadow-2xl">
                  {currentScenario.availableModules.map((modId, modIdx) => {
                    const mod = MODULE_CATALOG[modId];
                    const modMeta = MODULE_ROLE_META[modId];
                    const isArmed = selectedModule === modId;
                    const cantAfford = forecast.remainingCredits < mod.cost;
                    const needMore = mod.cost - forecast.remainingCredits;
                    return (
                      <button type="button"
                        key={modId}
                        onClick={() => {
                          gameAudio.playEquipTick(modIdx);
                          setSelectedModule((p) => (p === modId ? null : modId));
                          setCutMode(false);
                        }}
                        title={
                          cantAfford
                            ? `${mod.label}: Need +${needMore} more CR (remove an installed module to refund)`
                            : `${mod.label} (${modMeta.roleCode}) — ${mod.summary}`
                        }
                        className={`shrink-0 min-h-[48px] px-2.5 py-1 rounded-lg border text-left transition-all flex items-center gap-2 ${
                          isArmed
                            ? 'bg-[#13333E] border-[#2DE2E6] shadow-[0_0_16px_rgba(45,226,230,0.45)] -translate-y-1'
                            : cantAfford
                              ? 'bg-[#10171F] border-[#1D2B3A] opacity-40 hover:opacity-65'
                              : 'bg-[#121A24] border-[#26384B] hover:border-[#2DE2E6]/65 hover:-translate-y-0.5'
                        }`}>
                        <ServiceIcon
                          icon={modMeta.icon}
                          size={16}
                          color={cantAfford ? '#64798C' : mod.color}
                          framed
                        />
                        <div className="flex flex-col justify-center min-w-0">
                          <span className="text-[11px] font-bold text-[#E6F1F8] whitespace-nowrap leading-tight flex items-center gap-1">
                            <span>{mod.label}</span>
                            {!showTouchControls && (
                              <span className="px-1 rounded bg-[#0B1117] border border-[#2A3F54] text-[9px] font-mono text-[#8AA0B4]">
                                {mod.hotkey}
                              </span>
                            )}
                          </span>
                          <span
                            className="text-[9px] font-mono whitespace-nowrap leading-tight font-semibold"
                            style={{
                              color: cantAfford ? THEME.crimson : mod.color,
                            }}>
                            {cantAfford
                              ? `Need +${needMore} CR`
                              : `${mod.cost} CR · ${modMeta.roleCode.split(' · ')[1]}`}
                          </span>
                        </div>
                      </button>
                    );
                  })}

                  <div className="w-px h-9 bg-[#26384B] mx-0.5 shrink-0" />

                  {/* Cut Mode Toggle */}
                  <button type="button"
                    onClick={() => {
                      gameAudio.playCrispClick();
                      setSelectedModule(null);
                      setCutMode((v) => !v);
                    }}
                    disabled={isSimRunning}
                    aria-label="Cut Mode"
                    title="Cut Mode [C] — highlight & sever looping or stall edges"
                    className={`shrink-0 min-h-[48px] px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 transition-colors ${
                      cutMode
                        ? 'bg-[#3E1B24] border-[#FF4D6D] text-[#FFD0D9] shadow-[0_0_12px_rgba(255,77,109,0.4)]'
                        : 'bg-[#15202B] border-[#26384B] hover:border-[#FF4D6D]/60 text-[#E6F1F8]'
                    }`}>
                    <ScissorsGlyph size={14} />
                    <span className="max-[560px]:hidden">Cut</span>
                    {!showTouchControls && (
                      <span className="max-[720px]:hidden px-1 rounded bg-[#0B1117] border border-[#2A3F54] text-[9px] font-mono text-[#8AA0B4]">
                        C
                      </span>
                    )}
                  </button>

                  {/* Undo */}
                  <button type="button"
                    onClick={handleUndo}
                    disabled={undoStack.length === 0 || isSimRunning}
                    aria-label="Undo"
                    title="Undo last topology edit [U]"
                    className="shrink-0 min-h-[48px] px-2.5 py-1 rounded-lg bg-[#15202B] border border-[#26384B] hover:border-[#2DE2E6]/60 disabled:opacity-35 text-[#E6F1F8] text-[11px] font-bold flex items-center gap-1">
                    <RotateCw size={14} className="-scale-x-100" />
                    <span className="max-[560px]:hidden">Undo</span>
                  </button>

                  {/* Auto / Step toggle while running */}
                  {isSimRunning && (
                    <button type="button"
                      onClick={() => {
                        gameAudio.playCrispClick();
                        setAutoAdvanceTicks((a) => !a);
                      }}
                      className="shrink-0 min-h-[48px] px-2 py-1 rounded-lg bg-[#15202B] border border-[#2DE2E6]/50 text-[#2DE2E6] text-[10px] font-mono font-bold whitespace-nowrap">
                      {autoAdvanceTicks ? 'AUTO' : 'MANUAL'}
                    </button>
                  )}

                  {/* Prominent Advance Clock CTA */}
                  <button type="button"
                    onClick={triggerAdvanceClock}
                    disabled={isSimRunning && autoAdvanceTicks}
                    data-testid="advance-clock-button"
                    className={`shrink-0 min-h-[48px] px-3.5 py-1 rounded-lg border font-bold text-xs flex items-center gap-1.5 transition-all whitespace-nowrap ${
                      isSimRunning
                        ? autoAdvanceTicks
                          ? 'bg-[#17303C] border-[#2DE2E6]/60 text-[#2DE2E6]'
                          : 'bg-[#2DE2E6] hover:bg-[#5AF0F3] border-[#2DE2E6] text-[#071316]'
                        : forecast.isGoldenReady
                          ? 'bg-[#38E58B] hover:bg-[#52F09E] border-[#38E58B] text-[#081310] fl-glow-emerald'
                          : 'bg-[#F6AE2D] hover:bg-[#FFBE4D] border-[#F6AE2D] text-[#1A1205] fl-glow-amber'
                    }`}>
                    {isSimRunning ? (
                      <>
                        <Activity
                          size={15}
                          className={autoAdvanceTicks ? 'animate-spin' : ''}
                        />
                        <span>
                          {autoAdvanceTicks
                            ? `TICK ${simTick}/${ticksPerWave}`
                            : `NEXT TICK (${simTick}/${ticksPerWave})`}
                        </span>
                      </>
                    ) : forecast.isGoldenReady ? (
                      <>
                        <Play size={15} />
                        <span>READY · RUN TICK</span>
                      </>
                    ) : (
                      <>
                        <Clock size={15} />
                        <span>
                          RUN · {riskCount} RISK{riskCount === 1 ? '' : 'S'}
                        </span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </>
          )}

        {/* CAUSAL TRACE REPLAY SPOTLIGHT CARD */}
        {causalReplay?.active && (
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 w-[min(94%,580px)] px-4 py-3 rounded-xl bg-[#1A0D13]/96 border-2 border-[#FF4D6D] shadow-2xl flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-[#FF4D6D]/20 border border-[#FF4D6D]/70 text-[#FF859B] text-[10px] font-mono font-bold uppercase tracking-wider">
                  Causal Trace Replay · Step{' '}
                  {Math.min(
                    Math.max(1, causalReplay.edgeIds.length),
                    causalReplay.step + 1,
                  )}
                  /{Math.max(1, causalReplay.edgeIds.length)}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button type="button"
                  onClick={repairPrerequisite}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#15202B] hover:bg-[#1E2E3E] border border-[#2DE2E6]/50 text-[#2DE2E6] text-[11px] font-bold">
                  Repair Prerequisite
                </button>
                <button type="button"
                  onClick={retryAtBoard}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#FF4D6D] hover:bg-[#FF6B85] text-white text-[11px] font-bold">
                  Retry Board
                </button>
              </div>
            </div>
            <div className="text-xs sm:text-sm text-[#F2E6E9] leading-snug">
              {causalReplay.reason}
            </div>
          </div>
        )}
      </div>

      {/* PHASE OVERLAY: SEMANTIC VISE */}
      {gameState.status === 'PLAYING' &&
        phase === 'SEMANTIC_VISE' &&
        activeProbe &&
        !isGameMenuOpen && (
          <MenuOverlay tone="neutral" zIndex={30}>
            <div className="w-full max-w-lg max-h-[calc(100dvh-16px)] overflow-y-auto bg-[#121A24] border-2 border-[#2DE2E6]/65 rounded-xl p-5 [@media(max-height:450px)]:p-3 flex flex-col gap-3 [@media(max-height:450px)]:gap-2 shadow-2xl">
              {/* Top badge row + timer */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <ServiceIcon icon="vise" size={16} framed />
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#17303C] border border-[#2DE2E6]/50 text-[#2DE2E6] text-[10px] font-mono font-bold uppercase">
                    <ServiceIcon
                      icon={inferDomainIcon(activeProbe.domain).icon}
                      size={12}
                      color={inferDomainIcon(activeProbe.domain).color}
                    />
                    <span className="truncate">
                      Vise {probeIndex + 1}/{currentScenario.semanticProbes.length}{' '}
                      · {activeProbe.domain}
                    </span>
                  </span>
                </div>
                <span
                  className={`shrink-0 px-2 py-0.5 rounded font-mono text-xs font-bold ${
                    probeTimer > 3
                      ? 'bg-[#10261E] text-[#38E58B]'
                      : probeTimer > 0
                        ? 'bg-[#2A2111] text-[#F6AE2D]'
                        : 'bg-[#2C141B] text-[#FF859B]'
                  }`}>
                  {probeTimer > 0 ? `${probeTimer}s BONUS` : 'BASE PTS'}
                </span>
              </div>

              {/* Smooth shrinking progress bar timer */}
              <div className="w-full h-1.5 rounded-full bg-[#0A1016] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-700 ease-linear"
                  style={{
                    width: `${Math.max(0, Math.min(100, (probeTimer / Math.max(1, probeMaxSec)) * 100))}%`,
                    backgroundColor:
                      probeTimer > 3
                        ? THEME.emerald
                        : probeTimer > 0
                          ? THEME.amber
                          : THEME.crimson,
                  }}
                />
              </div>

              <div>
                <h2 className="text-xl sm:text-2xl [@media(max-height:450px)]:text-lg font-bold text-[#E6F1F8]">
                  Disambiguate:{' '}
                  <span className="text-[#F6AE2D]">{activeProbe.term}</span>
                </h2>
                <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-mono">
                  <div className="p-2 rounded-lg bg-[#0B1218] border border-[#2DE2E6]/30">
                    <div className="text-[9.5px] text-[#2DE2E6] font-bold mb-0.5">
                      MEANING A
                    </div>
                    <div className="text-[#E6F1F8] leading-snug">
                      {activeProbe.contextA}
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-[#0B1218] border border-[#F6AE2D]/35">
                    <div className="text-[9.5px] text-[#F6AE2D] font-bold mb-0.5">
                      MEANING B
                    </div>
                    <div className="text-[#E6F1F8] leading-snug">
                      {activeProbe.contextB}
                    </div>
                  </div>
                </div>
              </div>

              <div className="text-xs sm:text-sm font-medium text-[#CBD9E6]">
                {activeProbe.question}
              </div>

              <div className="flex flex-col gap-2">
                {activeProbe.options.map((opt, oi) => {
                  const isChosenWrong =
                    probeFeedback &&
                    probeFeedback.chosenId === opt.id &&
                    !opt.isCollision;
                  const isRevealCorrect = probeFeedback && opt.isCollision;
                  return (
                    <button type="button"
                      key={opt.id}
                      disabled={Boolean(probeFeedback)}
                      onClick={() => answerProbe(opt.id)}
                      className={`w-full min-h-[48px] text-left px-3 py-2 rounded-lg border text-xs sm:text-sm font-medium transition-all flex items-center gap-2.5 ${
                        isRevealCorrect
                          ? 'bg-[#102B20] border-[#38E58B] text-[#B8F5D4] shadow-[0_0_12px_rgba(56,229,139,0.28)]'
                          : isChosenWrong
                            ? 'bg-[#2C141B] border-[#FF4D6D] text-[#FFD0D9]'
                            : probeFeedback
                              ? 'bg-[#121A24] border-[#1E2E3E] text-[#63798E]'
                              : 'bg-[#15202B] border-[#26384B] hover:border-[#2DE2E6] hover:bg-[#192836] text-[#E6F1F8]'
                      }`}>
                      <span
                        className={`shrink-0 w-6 h-6 rounded border font-mono text-[11px] font-bold flex items-center justify-center ${
                          isRevealCorrect
                            ? 'bg-[#38E58B] border-[#38E58B] text-[#081310]'
                            : isChosenWrong
                              ? 'bg-[#FF4D6D] border-[#FF4D6D] text-white'
                              : 'bg-[#0B1117] border-[#2E4357] text-[#8AA0B4]'
                        }`}>
                        {isRevealCorrect ? '✓' : oi + 1}
                      </span>
                      <span className="flex-1 leading-snug">{opt.label}</span>
                    </button>
                  );
                })}
              </div>

              {probeFeedback && (
                <div
                  className={`p-2.5 rounded-lg border text-xs font-medium ${
                    probeFeedback.ok
                      ? 'bg-[#10261E] border-[#38E58B]/65 text-[#B8F5D4]'
                      : 'bg-[#2A2111] border-[#F6AE2D]/65 text-[#FFE4AE]'
                  }`}>
                  {probeFeedback.text}
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <button type="button"
                  onClick={() => {
                    gameAudio.playCircuitBreakerFlip(2);
                    setPhase('LIVE_BOARD');
                    setBreakerBanner('CIRCUIT BREAKER 2 FLIPPED: LIVE TOPOLOGY');
                  }}
                  className="text-xs font-mono text-[#8AA0B4] hover:text-[#2DE2E6]">
                  Skip to Board →
                </button>
                {probeFeedback && (
                  <button type="button"
                    autoFocus
                    onClick={advanceFromProbe}
                    className="min-h-[44px] px-5 py-2 rounded-lg bg-[#2DE2E6] hover:bg-[#5AF0F3] text-[#071316] font-bold text-sm">
                    {probeIndex + 1 < currentScenario.semanticProbes.length
                      ? 'Next →'
                      : toneBreakerTripped
                        ? 'Diff Audit →'
                        : 'Launch Board →'}
                  </button>
                )}
              </div>
            </div>
          </MenuOverlay>
        )}

      {/* PHASE OVERLAY: FORENSIC DIFF AUDIT */}
      {gameState.status === 'PLAYING' &&
        phase === 'FORENSIC_DIFF' &&
        currentScenario.diffLines &&
        !isGameMenuOpen && (
          <MenuOverlay tone="neutral" zIndex={30}>
            <div className="w-full max-w-2xl max-h-[calc(100dvh-16px)] overflow-y-auto bg-[#0D131A] border-2 border-[#FF4D6D]/70 rounded-xl p-4 [@media(max-height:450px)]:p-3 flex flex-col gap-2.5 shadow-2xl">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <ServiceIcon icon="audit" size={16} framed />
                  <span className="px-2 py-0.5 rounded bg-[#2C141B] border border-[#FF4D6D] text-[#FF859B] text-[10px] font-mono font-bold">
                    CB1 · FORENSIC DIFF
                  </span>
                </div>
                <div className="flex items-center gap-1.5 font-mono text-xs font-bold text-[#38E58B] whitespace-nowrap">
                  <span className="flex items-center gap-1">
                    {Array.from({length: totalDiffBugs}).map((_, bi) => (
                      <span
                        key={bi}
                        className={`w-2.5 h-2.5 rounded-full border ${
                          bi < flaggedDiffIds.length
                            ? 'bg-[#38E58B] border-[#38E58B] shadow-[0_0_8px_rgba(56,229,139,0.6)]'
                            : 'bg-[#080D12] border-[#3A5168]'
                        }`}
                      />
                    ))}
                  </span>
                  <span>
                    {flaggedDiffIds.length}/{totalDiffBugs} defects
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <h2 className="text-lg sm:text-xl font-bold text-[#E6F1F8]">
                  {currentScenario.diffTitle}
                </h2>
                <p className="text-xs text-[#8AA0B4]">
                  {currentScenario.diffSubtitle}
                </p>
              </div>

              <div
                className="rounded-lg border border-[#1E2E3E] bg-[#070B10] overflow-hidden"
                style={{fontFamily: THEME.fontMono}}>
                {currentScenario.diffLines.map((line) => {
                  const found = flaggedDiffIds.includes(line.id);
                  const isShaking = shakingLineId === line.id;
                  return (
                    <button type="button"
                      key={line.id}
                      onClick={() => toggleDiffLine(line.id)}
                      className={`w-full text-left px-2.5 py-2 border-b border-[#14202C] last:border-b-0 flex items-start gap-2.5 text-[11px] sm:text-xs transition-colors ${
                        isShaking ? 'fl-shake bg-[#241D12]' : ''
                      } ${
                        found
                          ? 'bg-[#10261E] text-[#B8F5D4]'
                          : line.kind === 'added'
                            ? 'bg-[#0F1E25] hover:bg-[#17303C] text-[#E0F2F5]'
                            : 'hover:bg-[#121A24] text-[#7D94AA]'
                      }`}>
                      <span className="w-6 shrink-0 text-right text-[#4E677F] select-none">
                        {line.lineNo}
                      </span>
                      <span className="flex-1 break-all">
                        {renderHighlightedDiffCode(line.code, found)}
                      </span>
                      {found && (
                        <span className="shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#38E58B] text-[#081310] text-[9px] font-bold">
                          <Check size={10} />
                          {line.severity}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {diffFeedback && (
                <div
                  className={`p-2 rounded-lg border text-xs ${
                    diffFeedback.tone === 'ok'
                      ? 'bg-[#10261E] border-[#38E58B]/60 text-[#B8F5D4]'
                      : 'bg-[#18222C] border-[#F6AE2D]/45 text-[#FFE4AE]'
                  }`}>
                  {diffFeedback.text}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-0.5">
                <button type="button"
                  onClick={() => {
                    gameAudio.playCircuitBreakerFlip(2);
                    setPhase('LIVE_BOARD');
                    setBreakerBanner('CIRCUIT BREAKER 2 FLIPPED: LIVE TOPOLOGY');
                  }}
                  className={`min-h-[44px] px-5 py-2 rounded-lg font-bold text-sm transition-all ${
                    flaggedDiffIds.length >= totalDiffBugs
                      ? 'bg-[#38E58B] hover:bg-[#52F09E] text-[#081310] fl-glow-emerald'
                      : 'bg-[#1E2E3E] hover:bg-[#2A3F54] text-[#E6F1F8]'
                  }`}>
                  {flaggedDiffIds.length >= totalDiffBugs
                    ? 'Proceed to Board →'
                    : 'Skip to Board →'}
                </button>
              </div>
            </div>
          </MenuOverlay>
        )}

      {/* PHASE OVERLAY: GOVERNANCE WAR-GAMING */}
      {gameState.status === 'PLAYING' &&
        phase === 'WARGAME' &&
        !isGameMenuOpen && (
          <MenuOverlay tone="neutral" zIndex={30}>
            <div className="w-full max-w-2xl max-h-[calc(100dvh-16px)] overflow-y-auto bg-[#121A24] border-2 border-[#38E58B]/70 rounded-xl p-5 [@media(max-height:450px)]:p-3 flex flex-col gap-3 shadow-2xl">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <ServiceIcon
                    icon={inferDomainIcon(currentScenario.tradeoff.domain).icon}
                    size={16}
                    color="#38E58B"
                    framed
                  />
                  <span className="px-2 py-0.5 rounded bg-[#10261E] border border-[#38E58B]/60 text-[#38E58B] text-[10px] font-mono font-bold uppercase truncate">
                    Graph Stabilized · {currentScenario.tradeoff.domain}
                  </span>
                </div>
                <Shield size={18} className="text-[#38E58B] shrink-0" />
              </div>

              <div>
                <h2 className="text-xl sm:text-2xl [@media(max-height:450px)]:text-lg font-bold text-[#E6F1F8]">
                  {currentScenario.tradeoff.title}
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-[#B8C9D9]">
                  {currentScenario.tradeoff.prompt}
                </p>
              </div>

              {/* Side-by-side comparison cards with visual impact bars */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {currentScenario.tradeoff.options.map((opt) => {
                  const isSafe = opt.optimal;
                  const bars = isSafe
                    ? [
                        {label: 'Latency', pct: 74, color: THEME.cyan},
                        {label: 'Budget', pct: 86, color: THEME.emerald},
                        {label: 'Auditability', pct: 95, color: THEME.emerald},
                        {label: 'Blast Radius', pct: 18, color: THEME.emerald},
                      ]
                    : [
                        {label: 'Latency', pct: 46, color: THEME.amber},
                        {label: 'Budget', pct: 32, color: THEME.crimson},
                        {label: 'Auditability', pct: 22, color: THEME.crimson},
                        {label: 'Blast Radius', pct: 92, color: THEME.crimson},
                      ];
                  return (
                    <button type="button"
                      key={opt.id}
                      disabled={Boolean(tradeoffResult)}
                      onClick={() => answerTradeoff(opt.id)}
                      className={`text-left p-3 rounded-xl border transition-all flex flex-col gap-2.5 ${
                        tradeoffResult && opt.optimal
                          ? 'bg-[#10261E] border-[#38E58B] text-[#E6F1F8]'
                          : tradeoffResult
                            ? 'bg-[#121A24] border-[#1E2E3E] opacity-55 text-[#8AA0B4]'
                            : 'bg-[#15202B] border-[#26384B] hover:border-[#2DE2E6] hover:bg-[#192836] text-[#E6F1F8]'
                      }`}>
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs sm:text-sm font-bold leading-snug">
                          {opt.label}
                        </span>
                        <span
                          className={`text-[9px] font-mono px-1.5 py-0.5 rounded font-bold shrink-0 ${
                            opt.optimal
                              ? 'bg-[#38E58B]/20 text-[#38E58B]'
                              : 'bg-[#FF4D6D]/20 text-[#FF859B]'
                          }`}>
                          {opt.badge}
                        </span>
                      </div>

                      <div className="flex flex-col gap-1.5">
                        {bars.map((b) => (
                          <div key={b.label} className="flex items-center gap-2">
                            <span className="w-[74px] text-[9.5px] font-mono text-[#8AA0B4] shrink-0">
                              {b.label}
                            </span>
                            <div className="flex-1 h-1.5 rounded-full bg-[#091017] overflow-hidden">
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${b.pct}%`,
                                  backgroundColor: b.color,
                                }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="pt-1 border-t border-[#1F3142] text-[10px] font-mono text-[#8AA0B4]">
                        {opt.latencyDelta} · {opt.riskDelta}
                      </div>
                    </button>
                  );
                })}
              </div>

              {tradeoffResult && (
                <div className="p-2.5 rounded-lg bg-[#0E141B] border border-[#26384B] text-xs text-[#E6F1F8]">
                  {tradeoffResult}
                </div>
              )}

              {tradeoffResult && (
                <button type="button"
                  autoFocus
                  onClick={proceedAfterTradeoff}
                  className="w-full min-h-[48px] px-5 py-2.5 rounded-lg bg-[#38E58B] hover:bg-[#52F09E] text-[#081310] font-bold text-sm">
                  {currentScenario.isGenerated
                    ? 'View Stabilized Summary →'
                    : currentScenario.index >= TOTAL_SCENARIOS
                      ? 'Complete Incident Bridge →'
                      : 'Next Digest Summary →'}
                </button>
              )}
            </div>
          </MenuOverlay>
        )}

      {/* PHASE OVERLAY: SCENARIO CLEAR */}
      {gameState.status === 'PLAYING' &&
        phase === 'SCENARIO_CLEAR' &&
        !isGameMenuOpen && (
          <MenuOverlay tone="victory" zIndex={30}>
            <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto bg-[#0F1B1D] border-2 border-[#38E58B] rounded-xl p-5 [@media(max-height:450px)]:p-3 flex flex-col items-center gap-3 [@media(max-height:450px)]:gap-2 text-center shadow-2xl">
              <Sparkles
                className="text-[#38E58B] [@media(max-height:450px)]:hidden"
                size={32}
              />
              <div className="text-[11px] font-mono text-[#38E58B] tracking-widest uppercase">
                {currentScenario.digest} Stabilized
                {currentScenario.codename ? ` · ${currentScenario.codename}` : ''}
              </div>
              <h2 className="text-2xl [@media(max-height:450px)]:text-lg font-bold text-[#E6F1F8]">
                {currentScenario.title} Cleared
              </h2>
              <div className="w-full grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs font-mono">
                <div className="p-2 rounded bg-[#121A24] border border-[#26384B]">
                  <div className="text-[#8AA0B4] text-[10px]">FINAL p99</div>
                  <div className="text-[#38E58B] font-bold">
                    {forecast.p99Ms}ms
                  </div>
                </div>
                <div className="p-2 rounded bg-[#121A24] border border-[#26384B]">
                  <div className="text-[#8AA0B4] text-[10px]">SCORE</div>
                  <div className="text-[#F6AE2D] font-bold">
                    {gameState.score} PT
                  </div>
                </div>
                <div className="col-span-2 sm:col-span-1 p-2 rounded bg-[#121A24] border border-[#2DE2E6]/40">
                  <div className="text-[#8AA0B4] text-[10px]">PROCEDURAL</div>
                  <div className="text-[#2DE2E6] font-bold">
                    {proceduralStats.generatedStabilizedCount} Clr
                    {proceduralStats.highestTierCleared > 0
                      ? ` · T${proceduralStats.highestTierCleared}`
                      : ''}
                  </div>
                </div>
              </div>

              {currentScenario.isGenerated ? (
                <div className="w-full flex flex-col gap-2">
                  <button type="button"
                    autoFocus
                    onClick={() => launchNextGeneratedIncident(true)}
                    className="w-full min-h-[48px] px-5 py-2.5 rounded-lg bg-[#38E58B] hover:bg-[#52F09E] text-[#081310] font-bold text-sm sm:text-base flex items-center justify-center gap-2">
                    <Sparkles size={18} />
                    <span>Generate Next Incident →</span>
                  </button>
                  <div className="w-full grid grid-cols-2 gap-2">
                    <button type="button"
                      onClick={() => launchScenarioDef(currentScenario, 0)}
                      className="min-h-[44px] px-3 py-2 rounded-lg bg-[#15202B] hover:bg-[#1E2E3E] border border-[#26384B] text-[#E6F1F8] text-xs font-bold">
                      Replay Digest
                    </button>
                    <button type="button"
                      onClick={() => {
                        setGameState((prev) => ({...prev, status: 'START'}));
                        setShowDagSelector(true);
                      }}
                      className="min-h-[44px] px-3 py-2 rounded-lg bg-[#15202B] hover:bg-[#1E2E3E] border border-[#2DE2E6]/40 text-[#2DE2E6] text-xs font-bold">
                      DAG Selector
                    </button>
                  </div>
                </div>
              ) : (
                <div className="w-full flex flex-col gap-2">
                  <button type="button"
                    autoFocus
                    onClick={() =>
                      loadScenario(currentScenario.index + 1, gameState.score)
                    }
                    className="w-full min-h-[48px] px-6 py-2.5 rounded-lg bg-[#38E58B] hover:bg-[#52F09E] text-[#081310] font-bold text-base">
                    Launch Scenario {currentScenario.index + 1} →
                  </button>
                  <button type="button"
                    onClick={() => launchNextGeneratedIncident(true)}
                    className="w-full min-h-[44px] px-4 py-2 rounded-lg bg-[#15202B] hover:bg-[#1E2E3E] border border-[#2DE2E6]/50 text-[#2DE2E6] font-bold text-xs sm:text-sm">
                    Generate Next Incident →
                  </button>
                </div>
              )}
            </div>
          </MenuOverlay>
        )}

      {/* START OVERLAY */}
      {gameState.status === 'START' &&
        !showDagSelector &&
        !autoStartPending &&
        assetsReady && (
          <MenuOverlay
            tone="neutral"
            zIndex={40}
            backdropClassName="bg-[#090E14]/70">
            <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto bg-[#121A24]/95 border-2 border-[#2DE2E6]/60 rounded-2xl p-5 [@media(max-height:450px)]:p-3 flex flex-col items-center gap-3 [@media(max-height:450px)]:gap-1.5 shadow-[0_0_50px_rgba(45,226,230,0.18)]">
              <div className="flex flex-wrap items-center justify-center gap-1.5 [@media(max-height:450px)]:hidden">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#17303C] border border-[#2DE2E6]/40 text-[#2DE2E6] text-[10px] font-mono tracking-widest uppercase">
                  <ServiceIcon icon="bridge" size={13} />
                  <span>Agentic Systems Bridge · S1–S5</span>
                </span>
                {proceduralStats.generatedStabilizedCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-[#10261E] border border-[#38E58B]/40 text-[#38E58B] text-[10px] font-mono font-bold">
                    Procedural: {proceduralStats.generatedStabilizedCount}
                  </span>
                )}
              </div>
              <h1 className="text-3xl sm:text-4xl [@media(max-height:450px)]:text-2xl font-bold tracking-tight text-[#E6F1F8] text-center leading-tight">
                FAULTLINE
              </h1>
              <p className="text-xs sm:text-sm text-[#8AA0B4] text-center line-clamp-2">
                Rewire failing autonomous agent graphs, sever retry storms, and audit IAM diffs before budgets burn.
              </p>

              <div className="w-full grid grid-cols-1 [@media(max-height:450px)]:grid-cols-2 gap-2">
                <button type="button"
                  onClick={initGame}
                  autoFocus
                  data-testid="start-button"
                  className="w-full min-h-[48px] bg-[#2DE2E6] hover:bg-[#5AF0F3] text-[#071316] px-5 py-2.5 [@media(max-height:450px)]:py-2 rounded-xl font-bold text-base [@media(max-height:450px)]:text-sm transition-colors flex items-center justify-center gap-2">
                  <Play size={18} />
                  <span>START INCIDENT</span>
                </button>
                <button type="button"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setShowDagSelector(true);
                  }}
                  className="w-full min-h-[48px] bg-[#15202B] hover:bg-[#1E2E3E] border border-[#26384B] text-[#E6F1F8] px-4 py-2 rounded-xl font-bold text-sm transition-colors flex items-center justify-center gap-2">
                  <Shield size={16} />
                  <span>SCENARIO DAG</span>
                </button>
              </div>
            </div>
          </MenuOverlay>
        )}

      {/* SCENARIO DAG SELECTOR + ENDLESS PROCEDURAL GENERATOR */}
      {gameState.status === 'START' && showDagSelector && (
        <MenuOverlay
          tone="neutral"
          zIndex={42}
          backdropClassName="bg-[#090E14]/82">
          <div className="w-full max-w-2xl max-h-[calc(100dvh-16px)] overflow-y-auto bg-[#121A24] border-2 border-[#2DE2E6]/60 rounded-2xl p-4 [@media(max-height:450px)]:p-3 flex flex-col gap-3 [@media(max-height:450px)]:gap-2 shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <h2 className="text-lg sm:text-xl font-bold text-[#E6F1F8]">
                  Incident DAG Digests
                </h2>
                <span className="px-2 py-0.5 rounded-full bg-[#10261E] border border-[#38E58B]/50 text-[#38E58B] text-[10px] font-mono font-bold whitespace-nowrap">
                  Cleared: {proceduralStats.generatedStabilizedCount}
                  {proceduralStats.highestTierCleared > 0
                    ? ` · Peak T${proceduralStats.highestTierCleared}`
                    : ''}
                </span>
              </div>
              <button type="button"
                onClick={() => setShowDagSelector(false)}
                className="min-h-[38px] px-3 rounded-lg bg-[#15202B] border border-[#26384B] text-[#8AA0B4] hover:text-white text-xs font-bold flex items-center gap-1 shrink-0">
                <ArrowLeft size={14} /> Back
              </button>
            </div>

            {/* Streamlined Compact Endless Bridge Generator Panel */}
            <div className="p-3 rounded-xl bg-[#0D161E] border border-[#2DE2E6]/50 flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <ServiceIcon icon="bridge" size={15} framed />
                  <span className="text-xs font-bold uppercase tracking-wider text-[#2DE2E6] truncate">
                    Endless Bridge
                  </span>
                </div>
                <span
                  className="px-2 py-0.5 rounded bg-[#15202B] border border-[#26384B] text-[10px] font-mono text-[#F6AE2D]"
                  title="Deterministic content-addressed digest">
                  {previewDigest}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1">
                {DOMAIN_FILTERS.map((df) => (
                  <button type="button"
                    key={df}
                    onClick={() => {
                      gameAudio.playCrispClick();
                      setGenDomain(df);
                    }}
                    className={`min-h-[40px] min-w-[44px] px-2.5 py-1 rounded-md border text-[11px] font-mono font-bold transition-colors ${
                      genDomain === df
                        ? 'bg-[#2DE2E6] border-[#2DE2E6] text-[#071316]'
                        : 'bg-[#15202B] border-[#26384B] text-[#B8C9D9] hover:border-[#2DE2E6]/60'
                    }`}>
                    {df}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="flex items-center justify-between gap-1.5 px-2.5 py-1 rounded-lg bg-[#15202B] border border-[#26384B]">
                  <span className="text-[10px] font-mono text-[#8AA0B4] uppercase">
                    Tier
                  </span>
                  <div className="flex items-center gap-1">
                    <button type="button"
                      onClick={() => setGenTier((t) => (t <= 1 ? 0 : t - 1))}
                      aria-label="Decrease Tier"
                      className="min-w-[40px] min-h-[40px] rounded bg-[#0E141B] hover:bg-[#1E2E3E] border border-[#26384B] text-[#E6F1F8] font-bold text-sm">
                      −
                    </button>
                    <span className="min-w-[58px] text-center text-xs font-mono font-bold text-[#F6AE2D]">
                      {genTier === 0 ? `Auto T${resolvedGenTier}` : `T${genTier}`}
                    </span>
                    <button type="button"
                      onClick={() =>
                        setGenTier((t) =>
                          t === 0 ? resolvedGenTier + 1 : t + 1,
                        )
                      }
                      aria-label="Increase Tier"
                      className="min-w-[40px] min-h-[40px] rounded bg-[#0E141B] hover:bg-[#1E2E3E] border border-[#26384B] text-[#E6F1F8] font-bold text-sm">
                      +
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-[#15202B] border border-[#26384B]">
                  <span className="text-[10px] font-mono text-[#8AA0B4] uppercase shrink-0">
                    Seed
                  </span>
                  <input
                    type="text"
                    value={genSeed}
                    onChange={(e) =>
                      setGenSeed(
                        e.target.value
                          .toUpperCase()
                          .replace(/[^A-Z0-9-]/g, '')
                          .slice(0, 16),
                      )
                    }
                    placeholder="SEED-HASH"
                    aria-label="Incident Seed"
                    className="flex-1 min-w-0 min-h-[40px] px-2 py-1 rounded bg-[#0E141B] border border-[#26384B] text-[#E6F1F8] text-xs font-mono focus:outline-none focus:border-[#2DE2E6]"
                  />
                  <button type="button"
                    onClick={() => {
                      gameAudio.playHoverMicroTone();
                      setGenSeed(generateSeedString());
                    }}
                    title="Roll new seed"
                    className="min-h-[40px] min-w-[46px] px-2 rounded bg-[#0E141B] hover:bg-[#1E2E3E] border border-[#2DE2E6]/40 text-[#2DE2E6] text-[11px] font-mono font-bold shrink-0">
                    Roll
                  </button>
                </div>
              </div>

              <button type="button"
                onClick={() => {
                  gameAudio.playConfirmSelect();
                  launchGeneratedScenario({scoreNum: 0});
                }}
                data-testid="generate-incident-button"
                className="w-full min-h-[46px] px-4 py-2 rounded-lg bg-[#38E58B] hover:bg-[#52F09E] text-[#081310] font-bold text-sm flex items-center justify-center gap-2 transition-colors">
                <Zap size={16} />
                <span>Generate Incident ({previewDigest})</span>
              </button>

              {proceduralStats.recentGeneratedDigests.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <span className="text-[10px] font-mono text-[#8AA0B4] uppercase mr-0.5">
                    Recent:
                  </span>
                  {proceduralStats.recentGeneratedDigests.slice(0, 4).map((r) => (
                    <button type="button"
                      key={r.digest}
                      onClick={() => {
                        gameAudio.playCrispClick();
                        launchGeneratedScenario({
                          seed: r.seed,
                          domainFocus: r.domainFocus,
                          tier: r.tier,
                          scoreNum: 0,
                        });
                      }}
                      title={`Replay ${r.title} (${r.seed})`}
                      className={`min-h-[28px] px-2 py-0.5 rounded border text-[10px] font-mono font-bold transition-colors ${
                        r.cleared
                          ? 'bg-[#10261E] border-[#38E58B]/50 text-[#38E58B] hover:border-[#38E58B]'
                          : 'bg-[#15202B] border-[#26384B] text-[#8AA0B4] hover:border-[#2DE2E6] hover:text-[#E6F1F8]'
                      }`}>
                      {r.cleared ? '✓ ' : ''}
                      {r.digest}
                      {r.bestScore > 0 ? ` (${r.bestScore})` : ''}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* 3 Curated Starter Scenarios with clear NEW / CLEARED / BEST badges */}
            <div className="text-[10px] font-mono text-[#8AA0B4] uppercase tracking-wider">
              Curated Starter Scenarios
            </div>
            <div className="flex flex-col gap-2">
              {SCENARIOS.map((sc) => {
                const rec = progress[sc.index];
                const uniqueKinds = Array.from(
                  new Set(
                    sc.nodes.map((n) => getNodeIconKey(n.kind, n.subLabel)),
                  ),
                ).slice(0, 5);
                return (
                  <button type="button"
                    key={sc.digest}
                    onClick={() => loadScenario(sc.index, 0)}
                    className="w-full min-h-[60px] p-2.5 sm:p-3 rounded-xl bg-[#15202B] hover:bg-[#1A2936] border border-[#26384B] hover:border-[#2DE2E6] text-left flex items-center justify-between gap-3 transition-colors">
                    <div className="min-w-0 flex flex-col gap-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-1.5 py-0.5 rounded bg-[#0E141B] border border-[#2DE2E6]/40 text-[10px] font-mono font-bold text-[#2DE2E6]">
                          {sc.digest}
                        </span>
                        <span className="text-[10px] font-mono text-[#8AA0B4]">
                          {sc.domains}
                        </span>
                        <span className="inline-flex items-center gap-1 ml-0.5">
                          {uniqueKinds.map((ik) => (
                            <ServiceIcon key={ik} icon={ik} size={13} />
                          ))}
                        </span>
                      </div>
                      <div className="text-sm font-bold text-[#E6F1F8] truncate">
                        {sc.title}
                      </div>
                      <div className="text-[11px] text-[#8AA0B4] truncate">
                        {sc.subtitle}
                      </div>
                    </div>
                    <div className="shrink-0 text-right font-mono flex flex-col items-end gap-1">
                      {rec?.completed ? (
                        <>
                          <span className="px-2 py-0.5 rounded bg-[#10261E] border border-[#38E58B]/50 text-[#38E58B] text-[9.5px] font-bold">
                            CLEARED
                          </span>
                          <span className="text-[9.5px] text-[#F6AE2D] font-bold">
                            BEST {rec.score}
                          </span>
                        </>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-[#1A2835] border border-[#F6AE2D]/50 text-[#F6AE2D] text-[10px] font-bold">
                          NEW →
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </MenuOverlay>
      )}

      {/* GAME MENU / PAUSE OVERLAY */}
      {isGameMenuOpen && !isHowToPlayOpen && (
        <MenuOverlay tone="neutral" zIndex={50}>
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-[#121A24] border-2 border-[#2DE2E6]/60 rounded-2xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl">
            <h2 className="text-2xl sm:text-3xl [@media(max-height:450px)]:text-xl font-bold text-[#E6F1F8]">
              Game Menu
            </h2>

            <button type="button"
              autoFocus
              onClick={() => {
                gameAudio.playCrispClick();
                setIsGameMenuOpen(false);
              }}
              className="w-full min-h-[48px] px-4 py-2.5 [@media(max-height:450px)]:py-2 rounded-xl bg-[#2DE2E6] hover:bg-[#5AF0F3] text-[#071316] font-bold text-base [@media(max-height:450px)]:text-sm flex items-center justify-center gap-2">
              <Play size={18} />
              Resume
            </button>

            <div className="w-full grid grid-cols-2 gap-2 [@media(max-height:450px)]:gap-1.5">
              <button type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setIsGameMenuOpen(false);
                  if (scenarioRef.current.isGenerated) {
                    launchScenarioDef(
                      scenarioRef.current,
                      levelStartScoreRef.current,
                    );
                  } else {
                    loadScenario(
                      gameStateRef.current.level,
                      levelStartScoreRef.current,
                    );
                  }
                }}
                className="min-h-[48px] px-2 py-2 rounded-xl bg-[#15202B] hover:bg-[#1E2E3E] border border-[#26384B] text-[#E6F1F8] text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5">
                <RotateCw size={15} />
                Try Level Again
              </button>
              <button type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setIsHowToPlayOpen(true);
                }}
                className="min-h-[48px] px-2 py-2 rounded-xl bg-[#15202B] hover:bg-[#1E2E3E] border border-[#26384B] text-[#E6F1F8] text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5">
                <HelpCircle size={15} />
                How to Play
              </button>
              <button type="button"
                onClick={() => {
                  const m = gameAudio.toggleMute();
                  setSfxMuted(m);
                }}
                className="min-h-[48px] px-2 py-2 rounded-xl bg-[#15202B] hover:bg-[#1E2E3E] border border-[#26384B] text-[#E6F1F8] text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5">
                {sfxMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                SFX: {sfxMuted ? 'Off' : 'On'}
              </button>
              <button type="button"
                onClick={() => setMusicMuted((m) => !m)}
                className="min-h-[48px] px-2 py-2 rounded-xl bg-[#15202B] hover:bg-[#1E2E3E] border border-[#26384B] text-[#E6F1F8] text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5">
                {musicMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                Music: {musicMuted ? 'Off' : 'On'}
              </button>
              <button type="button"
                onClick={() => setAssistOn((a) => !a)}
                className="min-h-[48px] px-2 py-2 rounded-xl bg-[#15202B] hover:bg-[#1E2E3E] border border-[#26384B] text-[#E6F1F8] text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5">
                <Shield size={15} />
                Assist: {assistOn ? 'On' : 'Off'}
              </button>
              <button type="button"
                onClick={() => setReduceMotion((r) => !r)}
                className="min-h-[48px] px-2 py-2 rounded-xl bg-[#15202B] hover:bg-[#1E2E3E] border border-[#26384B] text-[#E6F1F8] text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5">
                <Activity size={15} />
                Motion: {reduceMotion ? 'Low' : 'Full'}
              </button>
              <button type="button"
                onClick={quitToMenu}
                className="col-span-2 min-h-[48px] [@media(max-height:450px)]:min-h-[42px] px-2 py-2 [@media(max-height:450px)]:py-1.5 rounded-xl bg-[#2C141B] hover:bg-[#3E1B24] border border-[#FF4D6D]/50 text-[#FFD0D9] text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5">
                <Home size={15} />
                Quit to Menu
              </button>
            </div>
          </div>
        </MenuOverlay>
      )}

      {/* HOW TO PLAY SUB-MODAL */}
      {isHowToPlayOpen && (
        <MenuOverlay tone="neutral" zIndex={60} backdropClassName="bg-black/90">
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto bg-[#121A24] border-2 border-[#2DE2E6]/60 rounded-2xl p-5 flex flex-col gap-3 shadow-2xl">
            <h2 className="text-xl font-bold text-[#2DE2E6]">How to Play</h2>
            <div className="space-y-2 text-xs text-[#D5E4F0] leading-relaxed">
              <p>
                <strong className="text-[#38E58B]">1. Cut Retry Loops:</strong>{' '}
                Tap/click any pulsing crimson cable (or toggle{' '}
                <strong className="text-[#FF859B]">Cut [C]</strong>) to sever
                runaway retry edges or state leaks. Tap a dotted cable to
                restore it.
              </p>
              <p>
                <strong className="text-[#2DE2E6]">2. Wire Routes:</strong>{' '}
                Drag from a node&apos;s right port (or tap port → destination) to
                connect Orchestrator Core to Search Store or reroute traffic.
              </p>
              <p>
                <strong className="text-[#F6AE2D]">3. Install Modules:</strong>{' '}
                Equip a defensive card (<code className="text-[#2DE2E6]">1–6</code>
                ) to pulse compatible glowing sockets with live credit &amp; p99
                delta previews. Tap a node without a module to open its mini
                inspector.
              </p>
              <p>
                <strong className="text-[#E6F1F8]">4. Advance Clock:</strong>{' '}
                Press <code className="text-[#2DE2E6]">Space</code> or tap{' '}
                <strong>READY · RUN TICK</strong> to survive 4 fault ticks
                under p99 &lt; 1,800ms with zero breaches and positive tokens.
              </p>
              <p>
                <strong className="text-[#8AA0B4]">Keyboard:</strong> A/D or
                Arrows cycle nodes · C toggles Cut Mode · R cuts active fault
                edge · U undoes · Esc cancels tool or opens Game Menu.
              </p>
            </div>
            <button type="button"
              autoFocus
              onClick={() => {
                gameAudio.playCrispClick();
                setIsHowToPlayOpen(false);
              }}
              className="w-full min-h-[48px] px-4 py-2 rounded-xl bg-[#2DE2E6] hover:bg-[#5AF0F3] text-[#071316] font-bold text-sm">
              Close
            </button>
          </div>
        </MenuOverlay>
      )}

      {/* GAME OVER OVERLAY */}
      {gameState.status === 'GAME_OVER' && (
        <Overlay
          title="INCIDENT BREACH"
          description={lastFailureReason || `Final Score: ${gameState.score} PT`}
          actionLabel="TRY AGAIN"
          onAction={initGame}
          icon={<RotateCw size={20} />}
          tone="danger">
          <div className="mt-3 w-full grid grid-cols-1 [@media(max-height:450px)]:grid-cols-2 gap-2">
            <button type="button"
              onClick={repairPrerequisite}
              className="w-full min-h-[48px] px-4 py-2 rounded-full bg-[#15202B] hover:bg-[#1E2E3E] border border-[#F6AE2D]/60 text-[#F6AE2D] font-bold text-sm">
              Repair Prerequisite
            </button>
            <button type="button"
              onClick={retryAtBoard}
              className="w-full min-h-[48px] px-4 py-2 rounded-full bg-[#15202B] hover:bg-[#1E2E3E] border border-[#2DE2E6]/60 text-[#2DE2E6] font-bold text-sm">
              Retry Board + Hint
            </button>
            <button type="button"
              onClick={quitToMenu}
              className="w-full [@media(max-height:450px)]:col-span-2 min-h-[44px] px-4 py-2 rounded-full bg-[#15202B] hover:bg-[#1E2E3E] border border-[#26384B] text-[#E6F1F8] font-bold text-sm">
              Quit to Menu
            </button>
          </div>
        </Overlay>
      )}

      {/* VICTORY OVERLAY */}
      {gameState.status === 'VICTORY' && (
        <Overlay
          title="BRIDGE STABILIZED"
          description={`All 3 curated incident topologies secured! Final Score: ${gameState.score} PT · Procedural Cleared: ${proceduralStats.generatedStabilizedCount}`}
          actionLabel="PLAY AGAIN"
          onAction={resetGame}
          icon={<Trophy size={20} />}
          tone="victory">
          <div className="mt-3 w-full flex flex-col gap-2">
            <button type="button"
              onClick={() => launchNextGeneratedIncident(true)}
              className="w-full min-h-[48px] px-4 py-2 rounded-full bg-[#2DE2E6] hover:bg-[#5AF0F3] text-[#071316] font-bold text-sm flex items-center justify-center gap-2">
              <Sparkles size={16} />
              <span>Generate Next Incident →</span>
            </button>
            <button type="button"
              onClick={quitToMenu}
              className="w-full min-h-[48px] px-4 py-2 rounded-full bg-[#15202B] hover:bg-[#1E2E3E] border border-[#38E58B]/50 text-[#E6F1F8] font-bold text-sm">
              Return to Title
            </button>
          </div>
        </Overlay>
      )}
    </div>
  );
}
