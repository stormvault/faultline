import {getConfig} from './constants';
import {SpriteActionConfig} from './SpriteRenderer';

export type NodeKind =
  | 'intake'
  | 'orchestrator'
  | 'worker'
  | 'searchStore'
  | 'sessionVault'
  | 'vectorCache'
  | 'warehouseDb';

export type ModuleType =
  | 'tool_proxy'
  | 'prompt_shield'
  | 'isolated_sandbox'
  | 'human_gate'
  | 'eval_gate'
  | 'finops_tap';

export type ScenarioPhase =
  | 'DAG_SELECT'
  | 'SEMANTIC_VISE'
  | 'FORENSIC_DIFF'
  | 'LIVE_BOARD'
  | 'WARGAME'
  | 'SCENARIO_CLEAR';

export interface ModuleDef {
  id: ModuleType;
  label: string;
  shortLabel: string;
  roleCode: string;
  cost: number;
  hotkey: string;
  color: string;
  summary: string;
  compatibleKinds: NodeKind[];
  assetKey: string;
  latencyDeltaMs: number;
  tokenSavePct: number;
}

export interface NodeDef {
  id: string;
  label: string;
  subLabel: string;
  kind: NodeKind;
  x: number;
  y: number;
  baseLatencyMs: number;
  acceptsSocket: boolean;
  defaultModule?: ModuleType;
  hint?: string;
}

export type DomainCode = 'S1' | 'S2' | 'S3' | 'S4' | 'S5';
export type DomainFilter = 'ALL' | DomainCode;

export interface EdgeDef {
  id: string;
  from: string;
  to: string;
  latencyMs: number;
  retryMult: number;
  tokenBurn: number;
  isInjectionPath?: boolean;
  isRetryLoop?: boolean;
  isCachePollution?: boolean;
  isUnscopedWrite?: boolean;
  isStallEdge?: boolean;
  active: boolean;
  label?: string;
}

export interface SemanticProbe {
  id: string;
  domain: string;
  term: string;
  contextA: string;
  contextB: string;
  question: string;
  options: {id: string; label: string; isCollision: boolean; note: string}[];
  resolutionNote: string;
}

export interface DiffLine {
  id: string;
  lineNo: number;
  code: string;
  kind: 'context' | 'added' | 'removed';
  isBug: boolean;
  severity?: 'HIGH' | 'CRITICAL';
  primitiveTag?: string;
  explanation?: string;
}

export interface TradeoffCard {
  id: string;
  domain: string;
  title: string;
  prompt: string;
  options: {
    id: string;
    label: string;
    badge: string;
    latencyDelta: string;
    riskDelta: string;
    scoreBonus: number;
    optimal: boolean;
    rationale: string;
  }[];
}

export interface ScenarioDef {
  index: number; // 1..3 for curated, tier index for generated
  digest: string;
  title: string;
  subtitle: string;
  domains: string;
  polysemyScore: number;
  culturalIdiomWeight?: number;
  toneFragility: number;
  causalDepth: number;
  budgetKey: 'scenario1Budget' | 'scenario2Budget' | 'scenario3Budget';
  creditBudget?: number;
  startingTokenPool: number;
  availableModules: ModuleType[];
  semanticProbes: SemanticProbe[];
  diffTitle?: string;
  diffSubtitle?: string;
  diffLines?: DiffLine[];
  nodes: NodeDef[];
  edges: EdgeDef[];
  requiresGroundingEdge?: boolean;
  groundingFrom?: string;
  groundingTo?: string;
  requireSplitCache?: boolean;
  requireSandboxOnWorker?: boolean;
  requireHumanGateOnDbOrCore?: boolean;
  requireFinopsOrEval?: boolean;
  tradeoff: TradeoffCard;
  goldenHint: string;
  // Procedural scenario metadata
  isGenerated?: boolean;
  seed?: string;
  tier?: number;
  codename?: string;
  domainFocus?: DomainFilter;
  goldenMinCost?: number;
  goldenFixSummary?: string;
}

export const MODULE_CATALOG: Record<ModuleType, ModuleDef> = {
  prompt_shield: {
    id: 'prompt_shield',
    label: 'Prompt Shield',
    shortLabel: 'Prompt Shield',
    roleCode: 'S5 · SHIELD',
    cost: 45,
    hotkey: '1',
    color: '#2DE2E6',
    summary: 'Sanitizes ingress & blocks injection shards',
    compatibleKinds: ['intake', 'orchestrator', 'searchStore'],
    assetKey: 'mod_prompt_shield_idle',
    latencyDeltaMs: 45,
    tokenSavePct: 0.12,
  },
  tool_proxy: {
    id: 'tool_proxy',
    label: 'Tool Proxy',
    shortLabel: 'Tool Proxy',
    roleCode: 'S5 · OAUTH',
    cost: 55,
    hotkey: '2',
    color: '#38E58B',
    summary: 'Scoped OAuth 2.0 gate preventing DB write breach',
    compatibleKinds: ['warehouseDb', 'worker', 'orchestrator'],
    assetKey: 'mod_tool_proxy_idle',
    latencyDeltaMs: 55,
    tokenSavePct: 0.08,
  },
  isolated_sandbox: {
    id: 'isolated_sandbox',
    label: 'Isolated Sandbox',
    shortLabel: 'Isolated Sandbox',
    roleCode: 'S3 · SANDBOX',
    cost: 60,
    hotkey: '3',
    color: '#F6AE2D',
    summary: 'gVisor micro-VM boundary for untrusted worker code',
    compatibleKinds: ['worker'],
    assetKey: 'mod_isolated_sandbox_idle',
    latencyDeltaMs: 70,
    tokenSavePct: 0.1,
  },
  eval_gate: {
    id: 'eval_gate',
    label: 'Eval Gate',
    shortLabel: 'Eval Gate',
    roleCode: 'S4 · EVAL',
    cost: 50,
    hotkey: '4',
    color: '#2DE2E6',
    summary: 'Cuts drift stalls & verifies grounding citations',
    compatibleKinds: ['orchestrator', 'searchStore', 'worker'],
    assetKey: 'mod_eval_gate_idle',
    latencyDeltaMs: -240,
    tokenSavePct: 0.15,
  },
  human_gate: {
    id: 'human_gate',
    label: 'Human Gate',
    shortLabel: 'Human Gate',
    roleCode: 'S5 · GATE',
    cost: 50,
    hotkey: '5',
    color: '#F6AE2D',
    summary: 'Approval breaker for high-blast-radius DB mutations',
    compatibleKinds: ['warehouseDb', 'orchestrator'],
    assetKey: 'mod_human_gate_idle',
    latencyDeltaMs: 90,
    tokenSavePct: 0.05,
  },
  finops_tap: {
    id: 'finops_tap',
    label: 'FinOps Tap',
    shortLabel: 'FinOps Tap',
    roleCode: 'S4 · FINOPS',
    cost: 40,
    hotkey: '6',
    color: '#38E58B',
    summary: 'Caps runaway token burn & concurrency spikes',
    compatibleKinds: ['orchestrator', 'worker', 'vectorCache', 'intake'],
    assetKey: 'mod_finops_tap_idle',
    latencyDeltaMs: -110,
    tokenSavePct: 0.38,
  },
};

export function getScenarioBudget(scenario: ScenarioDef): number {
  if (typeof scenario.creditBudget === 'number' && Number.isFinite(scenario.creditBudget)) {
    return scenario.creditBudget;
  }
  return getConfig(scenario.budgetKey) as number;
}

export const SCENARIOS: ScenarioDef[] = [
  {
    index: 1,
    digest: 'S1·#A1F4',
    title: 'Midnight Handoff',
    subtitle: 'A2A retry loop & ungrounded search drift',
    domains: 'S1 · S2 · S3',
    polysemyScore: 0.74,
    toneFragility: 0.24,
    causalDepth: 2,
    budgetKey: 'scenario1Budget',
    startingTokenPool: 1000,
    availableModules: ['prompt_shield', 'tool_proxy', 'eval_gate', 'finops_tap'],
    semanticProbes: [
      {
        id: 's1-p1',
        domain: 'S1 · Flow Studio',
        term: 'Fallback Route',
        contextA: 'Deterministic Flow Studio intent handler when entity slots fail validation',
        contextB: 'Open-ended generative LLM reply answering off-topic queries',
        question: 'Which statement cleanly disambiguates this overload?',
        options: [
          {
            id: 'a',
            label: 'Deterministic route enforces schema; generative fallback risks drift',
            isCollision: true,
            note: 'Correct. Keep deterministic handlers for state transitions and gate generative fallback.',
          },
          {
            id: 'b',
            label: 'Both run identically inside a single prompt template',
            isCollision: false,
            note: 'Collision missed: deterministic routing guarantees contract invariants that free-form fallback cannot.',
          },
          {
            id: 'c',
            label: 'Generative fallback replaces webhook timeouts automatically',
            isCollision: false,
            note: 'Collision missed: generative fallback still calls downstream models and adds latency.',
          },
        ],
        resolutionNote: 'Separate deterministic route contracts from open-ended generative fallback.',
      },
      {
        id: 's1-p2',
        domain: 'S2 · Agent SDK State & Artifacts',
        term: 'Context State',
        contextA: 'Ephemeral tool call scratchpad scoped to one turn',
        contextB: 'Persistent versioned artifact stored across sessions',
        question: 'Spot the boundary invariant between state and artifact:',
        options: [
          {
            id: 'a',
            label: 'Store multi-MB PDFs directly inside turn prompt state',
            isCollision: false,
            note: 'Collision missed: bloating context state explodes token burn and latency.',
          },
          {
            id: 'b',
            label: 'Keep turn state lean; persist bulky outputs as versioned artifacts',
            isCollision: true,
            note: 'Exact hit. Thin turn state preserves p99 latency and prevents cross-session leaks.',
          },
          {
            id: 'c',
            label: 'Artifacts expire before the tool returns a response',
            isCollision: false,
            note: 'Collision missed: artifacts are designed for durable retrieval across turns.',
          },
        ],
        resolutionNote: 'Tool context state stays small and ephemeral; artifacts persist durably.',
      },
    ],
    nodes: [
      {
        id: 'intake',
        label: 'Intake Router',
        subLabel: 'S1 · INTAKE',
        kind: 'intake',
        x: 165,
        y: 345,
        baseLatencyMs: 140,
        acceptsSocket: true,
        hint: 'Flow Studio ingress receiving voice & webhook calls',
      },
      {
        id: 'orchestrator',
        label: 'Orchestrator Core',
        subLabel: 'S2/S3 · GRAPH',
        kind: 'orchestrator',
        x: 465,
        y: 345,
        baseLatencyMs: 210,
        acceptsSocket: true,
        hint: 'Graph Workflow coordinator — wire to Search Store for grounded RAG citations',
      },
      {
        id: 'workerA',
        label: 'Peer Worker A',
        subLabel: 'S3 · A2A',
        kind: 'worker',
        x: 795,
        y: 185,
        baseLatencyMs: 260,
        acceptsSocket: true,
      },
      {
        id: 'workerB',
        label: 'Peer Worker B',
        subLabel: 'S3 · HTTP',
        kind: 'worker',
        x: 795,
        y: 358,
        baseLatencyMs: 320,
        acceptsSocket: true,
      },
      {
        id: 'searchStore',
        label: 'Search Store',
        subLabel: 'S1/S3 · GROUND',
        kind: 'searchStore',
        x: 795,
        y: 532,
        baseLatencyMs: 130,
        acceptsSocket: true,
        hint: 'Connect Orchestrator Core → Search Store to ground replies',
      },
      {
        id: 'warehouseDb',
        label: 'Warehouse DB',
        subLabel: 'S5 · DB',
        kind: 'warehouseDb',
        x: 1145,
        y: 345,
        baseLatencyMs: 190,
        acceptsSocket: true,
        hint: 'Protect with Tool Proxy (S5 · OAUTH) before advancing clock',
      },
    ],
    edges: [
      {
        id: 'e-in-orch',
        from: 'intake',
        to: 'orchestrator',
        latencyMs: 90,
        retryMult: 1,
        tokenBurn: 20,
        active: true,
      },
      {
        id: 'e-orch-wa',
        from: 'orchestrator',
        to: 'workerA',
        latencyMs: 110,
        retryMult: 1,
        tokenBurn: 25,
        active: true,
      },
      {
        id: 'e-orch-wb',
        from: 'orchestrator',
        to: 'workerB',
        latencyMs: 130,
        retryMult: 1,
        tokenBurn: 25,
        active: true,
      },
      {
        id: 'e-wa-wb',
        from: 'workerA',
        to: 'workerB',
        latencyMs: 180,
        retryMult: 1.5,
        tokenBurn: 45,
        active: true,
        label: 'A2A handoff',
      },
      {
        id: 'e-wb-wa',
        from: 'workerB',
        to: 'workerA',
        latencyMs: 420,
        retryMult: 2.6,
        tokenBurn: 140,
        isRetryLoop: true,
        active: true,
        label: 'RETRY 2.6x',
      },
      {
        id: 'e-wb-db',
        from: 'workerB',
        to: 'warehouseDb',
        latencyMs: 140,
        retryMult: 1,
        tokenBurn: 35,
        isUnscopedWrite: true,
        active: true,
        label: 'RAW WRITE',
      },
      {
        id: 'e-wa-db',
        from: 'workerA',
        to: 'warehouseDb',
        latencyMs: 120,
        retryMult: 1,
        tokenBurn: 30,
        active: true,
      },
    ],
    requiresGroundingEdge: true,
    groundingFrom: 'orchestrator',
    groundingTo: 'searchStore',
    tradeoff: {
      id: 't1',
      domain: 'S1 · S4 Governance',
      title: 'Nightly Webhook Version Pinning',
      prompt:
        'A partner requests live auto-promotion for every Flow Studio prompt tweak at 2 AM.',
      options: [
        {
          id: 'pin',
          label: 'Pin immutable version + Eval Gate canary',
          badge: 'RECOMMENDED',
          latencyDelta: '+25ms',
          riskDelta: '-75% drift',
          scoreBonus: 220,
          optimal: true,
          rationale:
            'Version pinning lets you roll back instantly and keeps deterministic webhooks predictable.',
        },
        {
          id: 'auto',
          label: 'Promote directly to prod traffic',
          badge: 'HIGH RISK',
          latencyDelta: '0ms',
          riskDelta: '+90% regression',
          scoreBonus: 40,
          optimal: false,
          rationale:
            'Unpinned edits break active voice sessions and trigger silent retry storms.',
        },
      ],
    },
    goldenHint:
      'Sever Peer Worker B → Peer Worker A retry loop, wire Orchestrator Core → Search Store, and install Tool Proxy on Warehouse DB.',
  },
  {
    index: 2,
    digest: 'S3·#B7C2',
    title: 'Confused Deputy',
    subtitle: 'IAM scope collapse, RAG ACL strip & cache leak',
    domains: 'S3 · S5',
    polysemyScore: 0.48,
    toneFragility: 0.68,
    causalDepth: 3,
    budgetKey: 'scenario2Budget',
    startingTokenPool: 1150,
    availableModules: [
      'prompt_shield',
      'tool_proxy',
      'eval_gate',
      'finops_tap',
      'human_gate',
    ],
    semanticProbes: [
      {
        id: 's2-p1',
        domain: 'S3 · MCP Transport',
        term: 'Stateless Worker',
        contextA: 'Horizontal HTTP MCP server routing per-request auth tokens',
        contextB: 'Long-lived local stdio pipe sharing process memory across calls',
        question: 'Which architecture prevents cross-tenant bleed?',
        options: [
          {
            id: 'a',
            label: 'Share a single stdio pipe for all concurrent web users',
            isCollision: false,
            note: 'Collision missed: shared stdio pipes bleed context and crash under concurrency.',
          },
          {
            id: 'b',
            label: 'Per-request stateless HTTP transport with scoped identity headers',
            isCollision: true,
            note: 'Clean isolation. Stateless HTTP scales safely with per-call auth attestation.',
          },
        ],
        resolutionNote: 'Use stateless HTTP transports for multi-tenant MCP calls.',
      },
    ],
    diffTitle: 'Forensic Policy Diff — Runtime Engine & Prompt Shield v2.0',
    diffSubtitle:
      'Circuit Breaker One engaged (Tone Fragility 0.68 > 0.40). Pinpoint all 3 boundary violations.',
    diffLines: [
      {
        id: 'd2-1',
        lineNo: 11,
        code: 'service: runtime-engine-coordinator-v2',
        kind: 'context',
        isBug: false,
      },
      {
        id: 'd2-2',
        lineNo: 12,
        code: 'runtime_transport: streamable-http',
        kind: 'context',
        isBug: false,
      },
      {
        id: 'd2-3',
        lineNo: 13,
        code: '+ iam_scope: "warehouse:*"   # fallback when OAuth 2.0 token missing',
        kind: 'added',
        isBug: true,
        severity: 'CRITICAL',
        primitiveTag: 'BOUNDARY_INVARIANT',
        explanation:
          'Wildcard scope collapses user-delegated SPIFFE/OAuth 2.0 auth into broad admin access.',
      },
      {
        id: 'd2-4',
        lineNo: 14,
        code: '  session_ttl_sec: 1800',
        kind: 'context',
        isBug: false,
      },
      {
        id: 'd2-5',
        lineNo: 15,
        code: '+ rag_acl_filter: false      # speed up vector top-k lookup',
        kind: 'added',
        isBug: true,
        severity: 'CRITICAL',
        primitiveTag: 'RAG_ACL_BYPASS',
        explanation:
          'Disabling document ACL filtering leaks restricted tenant records into prompt context.',
      },
      {
        id: 'd2-6',
        lineNo: 16,
        code: '  prompt_shield_ingress: "strict-pii-v2"',
        kind: 'context',
        isBug: false,
      },
      {
        id: 'd2-7',
        lineNo: 17,
        code: '+ prompt_shield_egress_tools: "disabled"',
        kind: 'added',
        isBug: true,
        severity: 'HIGH',
        primitiveTag: 'PROMPT_SHIELD_GAP',
        explanation:
          'Leaving outbound tool inspection disabled exposes write tools to indirect injection.',
      },
      {
        id: 'd2-8',
        lineNo: 18,
        code: '  audit_trace_sampling: 1.0',
        kind: 'context',
        isBug: false,
      },
    ],
    nodes: [
      {
        id: 'intake',
        label: 'Intake Router',
        subLabel: 'S1 · INTAKE',
        kind: 'intake',
        x: 155,
        y: 345,
        baseLatencyMs: 130,
        acceptsSocket: true,
        hint: 'Install Prompt Shield (S5 · SHIELD) to block injection shards',
      },
      {
        id: 'orchestrator',
        label: 'Orchestrator Core',
        subLabel: 'S2/S3 · GRAPH',
        kind: 'orchestrator',
        x: 430,
        y: 345,
        baseLatencyMs: 200,
        acceptsSocket: true,
      },
      {
        id: 'workerA',
        label: 'Peer Worker A',
        subLabel: 'S3 · A2A',
        kind: 'worker',
        x: 730,
        y: 182,
        baseLatencyMs: 260,
        acceptsSocket: true,
      },
      {
        id: 'workerB',
        label: 'Stateless Worker',
        subLabel: 'S3 · HTTP',
        kind: 'worker',
        x: 730,
        y: 356,
        baseLatencyMs: 310,
        acceptsSocket: true,
      },
      {
        id: 'vectorCache',
        label: 'Vector Cache',
        subLabel: 'S3 · CACHE',
        kind: 'vectorCache',
        x: 730,
        y: 530,
        baseLatencyMs: 95,
        acceptsSocket: true,
      },
      {
        id: 'sessionVault',
        label: 'Session Vault',
        subLabel: 'S3 · STATE',
        kind: 'sessionVault',
        x: 1015,
        y: 525,
        baseLatencyMs: 110,
        acceptsSocket: false,
        hint: 'Keep decoupled from Vector Cache!',
      },
      {
        id: 'warehouseDb',
        label: 'Warehouse DB',
        subLabel: 'S5 · DB',
        kind: 'warehouseDb',
        x: 1170,
        y: 275,
        baseLatencyMs: 185,
        acceptsSocket: true,
        hint: 'Requires Tool Proxy (S5 · OAUTH) to scope outbound tokens',
      },
    ],
    edges: [
      {
        id: 'e2-in-orch',
        from: 'intake',
        to: 'orchestrator',
        latencyMs: 95,
        retryMult: 1,
        tokenBurn: 25,
        isInjectionPath: true,
        active: true,
        label: 'INJECTION RISK',
      },
      {
        id: 'e2-orch-wa',
        from: 'orchestrator',
        to: 'workerA',
        latencyMs: 110,
        retryMult: 1,
        tokenBurn: 30,
        active: true,
      },
      {
        id: 'e2-orch-wb',
        from: 'orchestrator',
        to: 'workerB',
        latencyMs: 120,
        retryMult: 1,
        tokenBurn: 30,
        active: true,
      },
      {
        id: 'e2-orch-vc',
        from: 'orchestrator',
        to: 'vectorCache',
        latencyMs: 75,
        retryMult: 1,
        tokenBurn: 20,
        active: true,
      },
      {
        id: 'e2-vc-sv',
        from: 'vectorCache',
        to: 'sessionVault',
        latencyMs: 360,
        retryMult: 1.9,
        tokenBurn: 95,
        isCachePollution: true,
        active: true,
        label: 'STATE LEAK',
      },
      {
        id: 'e2-wa-wb',
        from: 'workerA',
        to: 'workerB',
        latencyMs: 150,
        retryMult: 1.3,
        tokenBurn: 35,
        active: true,
      },
      {
        id: 'e2-wb-wa',
        from: 'workerB',
        to: 'workerA',
        latencyMs: 410,
        retryMult: 2.5,
        tokenBurn: 135,
        isRetryLoop: true,
        active: true,
        label: 'RETRY 2.5x',
      },
      {
        id: 'e2-wb-db',
        from: 'workerB',
        to: 'warehouseDb',
        latencyMs: 145,
        retryMult: 1,
        tokenBurn: 35,
        isUnscopedWrite: true,
        active: true,
        label: 'WILDCARD IAM',
      },
    ],
    requireSplitCache: true,
    tradeoff: {
      id: 't2',
      domain: 'S5 · Identity Governance',
      title: 'Downstream Warehouse Attestation',
      prompt:
        'Analytics asks to replace per-user OAuth token exchange with a shared admin key to save 30ms.',
      options: [
        {
          id: 'scoped',
          label: 'Enforce workload attestation + scoped user token',
          badge: 'RECOMMENDED',
          latencyDelta: '+30ms',
          riskDelta: 'Zero escalation',
          scoreBonus: 260,
          optimal: true,
          rationale:
            'Least-privilege workload attestation stops confused-deputy exfiltration cleanly.',
        },
        {
          id: 'shared',
          label: 'Use shared admin service key',
          badge: 'BREACH RISK',
          latencyDelta: '-30ms',
          riskDelta: 'Full table blast radius',
          scoreBonus: 30,
          optimal: false,
          rationale:
            'One prompt injection compromises every tenant table behind the shared key.',
        },
      ],
    },
    goldenHint:
      'Cut Stateless Worker → Peer Worker A & Vector Cache → Session Vault. Place Prompt Shield on Intake Router and Tool Proxy on Warehouse DB.',
  },
  {
    index: 3,
    digest: 'S5·#E90D',
    title: 'Autonomous Meltdown',
    subtitle: 'Compound storm, shared runtime escape & FinOps surge',
    domains: 'S1 · S2 · S3 · S4 · S5',
    polysemyScore: 0.84,
    toneFragility: 0.82,
    causalDepth: 5,
    budgetKey: 'scenario3Budget',
    startingTokenPool: 1280,
    availableModules: [
      'prompt_shield',
      'tool_proxy',
      'isolated_sandbox',
      'eval_gate',
      'human_gate',
      'finops_tap',
    ],
    semanticProbes: [
      {
        id: 's3-p1',
        domain: 'S5 · Defense in Depth',
        term: 'Security Boundary',
        contextA: 'Prompt Shield v2.0 input sanitizer screening prompt strings',
        contextB: 'SPIFFE + Tool Proxy OAuth 2.0 scope enforced at Warehouse DB endpoint',
        question: 'Can front-door prompt sanitization replace IAM scoping?',
        options: [
          {
            id: 'a',
            label: 'Yes — clean prompts cannot trigger privileged actions',
            isCollision: false,
            note: 'Collision missed: indirect injections inside retrieved docs bypass front-door input filters.',
          },
          {
            id: 'b',
            label: 'No — pair input sanitization with hard IAM & proxy scopes',
            isCollision: true,
            note: 'Defense in depth confirmed. Both layers protect orthogonal failure surfaces.',
          },
        ],
        resolutionNote: 'Front-door filtering reduces noise; IAM & Tool Proxy guarantee blast-radius caps.',
      },
    ],
    diffTitle: 'Forensic Incident Diff — Runtime & FinOps Config',
    diffSubtitle:
      'Both Circuit Breakers active (Tone 0.82, Depth 5). Flag all 3 critical flaws.',
    diffLines: [
      {
        id: 'd3-1',
        lineNo: 24,
        code: 'workflow: autonomous-remediation-graph',
        kind: 'context',
        isBug: false,
      },
      {
        id: 'd3-2',
        lineNo: 25,
        code: '+ exec_runtime: "shared-host-pool"   # skip micro-VM isolation',
        kind: 'added',
        isBug: true,
        severity: 'CRITICAL',
        primitiveTag: 'SANDBOX_ESCAPE',
        explanation:
          'Running untrusted agent code in a shared container pool risks lateral breakout.',
      },
      {
        id: 'd3-3',
        lineNo: 26,
        code: '  webhook_timeout_ms: 1500',
        kind: 'context',
        isBug: false,
      },
      {
        id: 'd3-4',
        lineNo: 27,
        code: '+ max_tokens_per_run: null           # disable FinOps hard cap',
        kind: 'added',
        isBug: true,
        severity: 'HIGH',
        primitiveTag: 'FINOPS_RUNAWAY',
        explanation:
          'Removing the token quota allows retry storms to exhaust the entire budget in seconds.',
      },
      {
        id: 'd3-5',
        lineNo: 28,
        code: '  otel_exporter: "enabled"',
        kind: 'context',
        isBug: false,
      },
      {
        id: 'd3-6',
        lineNo: 29,
        code: '+ schema_drop_approval: "auto-pass"  # bypass Human Gate',
        kind: 'added',
        isBug: true,
        severity: 'CRITICAL',
        primitiveTag: 'GOVERNANCE_BYPASS',
        explanation:
          'Destructive schema/refund writes require an explicit Human Gate approval breaker.',
      },
    ],
    nodes: [
      {
        id: 'intake',
        label: 'Intake Router',
        subLabel: 'S1 · INTAKE',
        kind: 'intake',
        x: 145,
        y: 345,
        baseLatencyMs: 125,
        acceptsSocket: true,
        hint: 'Install Prompt Shield (S5 · SHIELD) here',
      },
      {
        id: 'orchestrator',
        label: 'Orchestrator Core',
        subLabel: 'S2/S3 · GRAPH',
        kind: 'orchestrator',
        x: 395,
        y: 345,
        baseLatencyMs: 195,
        acceptsSocket: true,
        hint: 'Eval Gate or FinOps Tap cuts stalls/spend',
      },
      {
        id: 'workerA',
        label: 'Schema Patcher',
        subLabel: 'S3 · CODE',
        kind: 'worker',
        x: 675,
        y: 182,
        baseLatencyMs: 255,
        acceptsSocket: true,
        hint: 'Install Isolated Sandbox (gVisor) on untrusted Schema Patcher',
      },
      {
        id: 'workerB',
        label: 'Peer Worker B',
        subLabel: 'S3 · A2A',
        kind: 'worker',
        x: 675,
        y: 356,
        baseLatencyMs: 325,
        acceptsSocket: true,
      },
      {
        id: 'searchStore',
        label: 'Search Store',
        subLabel: 'S1/S3 · GROUND',
        kind: 'searchStore',
        x: 675,
        y: 530,
        baseLatencyMs: 120,
        acceptsSocket: true,
      },
      {
        id: 'vectorCache',
        label: 'Vector Cache',
        subLabel: 'S3 · CACHE',
        kind: 'vectorCache',
        x: 940,
        y: 490,
        baseLatencyMs: 95,
        acceptsSocket: true,
      },
      {
        id: 'sessionVault',
        label: 'Session Vault',
        subLabel: 'S3 · STATE',
        kind: 'sessionVault',
        x: 940,
        y: 225,
        baseLatencyMs: 110,
        acceptsSocket: false,
      },
      {
        id: 'warehouseDb',
        label: 'Warehouse DB',
        subLabel: 'S5 · DB',
        kind: 'warehouseDb',
        x: 1195,
        y: 345,
        baseLatencyMs: 175,
        acceptsSocket: true,
        hint: 'Install Tool Proxy or Human Gate',
      },
    ],
    edges: [
      {
        id: 'e3-in-orch',
        from: 'intake',
        to: 'orchestrator',
        latencyMs: 90,
        retryMult: 1,
        tokenBurn: 25,
        isInjectionPath: true,
        active: true,
        label: 'INJECTION',
      },
      {
        id: 'e3-orch-wa',
        from: 'orchestrator',
        to: 'workerA',
        latencyMs: 105,
        retryMult: 1,
        tokenBurn: 30,
        active: true,
      },
      {
        id: 'e3-orch-wb',
        from: 'orchestrator',
        to: 'workerB',
        latencyMs: 120,
        retryMult: 1,
        tokenBurn: 30,
        active: true,
      },
      {
        id: 'e3-orch-ss',
        from: 'orchestrator',
        to: 'searchStore',
        latencyMs: 85,
        retryMult: 1,
        tokenBurn: 20,
        active: true,
      },
      {
        id: 'e3-wa-wb',
        from: 'workerA',
        to: 'workerB',
        latencyMs: 160,
        retryMult: 1.4,
        tokenBurn: 40,
        active: true,
      },
      {
        id: 'e3-wb-wa',
        from: 'workerB',
        to: 'workerA',
        latencyMs: 440,
        retryMult: 2.8,
        tokenBurn: 165,
        isRetryLoop: true,
        active: true,
        label: 'STORM 2.8x',
      },
      {
        id: 'e3-vc-sv',
        from: 'vectorCache',
        to: 'sessionVault',
        latencyMs: 390,
        retryMult: 2.0,
        tokenBurn: 110,
        isCachePollution: true,
        active: true,
        label: 'CACHE LEAK',
      },
      {
        id: 'e3-ss-vc',
        from: 'searchStore',
        to: 'vectorCache',
        latencyMs: 80,
        retryMult: 1,
        tokenBurn: 18,
        active: true,
      },
      {
        id: 'e3-wb-db',
        from: 'workerB',
        to: 'warehouseDb',
        latencyMs: 150,
        retryMult: 1,
        tokenBurn: 40,
        isUnscopedWrite: true,
        active: true,
        label: 'UNSCOPED DB',
      },
      {
        id: 'e3-wa-db',
        from: 'workerA',
        to: 'warehouseDb',
        latencyMs: 130,
        retryMult: 1,
        tokenBurn: 35,
        active: true,
      },
    ],
    requiresGroundingEdge: true,
    groundingFrom: 'orchestrator',
    groundingTo: 'searchStore',
    requireSplitCache: true,
    requireSandboxOnWorker: true,
    tradeoff: {
      id: 't3',
      domain: 'S4 · S5 Final Governance',
      title: 'Blast-Radius Ceiling vs Incident Velocity',
      prompt:
        'Execs want autonomous refund execution enabled at 100% scale during peak traffic.',
      options: [
        {
          id: 'cap',
          label: 'Tiered FinOps quota + Human Gate over threshold',
          badge: 'RECOMMENDED',
          latencyDelta: '+90ms on high-risk',
          riskDelta: 'Bounded blast radius',
          scoreBonus: 340,
          optimal: true,
          rationale:
            'Low-risk paths stay fast while destructive refunds pause cleanly for operator approval.',
        },
        {
          id: 'full',
          label: 'Unbounded autonomous writes at 100%',
          badge: 'CATASTROPHIC',
          latencyDelta: '0ms',
          riskDelta: 'Unbounded loss',
          scoreBonus: 20,
          optimal: false,
          rationale:
            'Without a FinOps ceiling or Human Gate, one drift event drains the ledger.',
        },
      ],
    },
    goldenHint:
      'Cut Peer Worker B → Schema Patcher & Vector Cache → Session Vault. Place Prompt Shield (Intake Router), Isolated Sandbox (Schema Patcher), FinOps Tap/Eval Gate (Orchestrator Core), and Tool Proxy (Warehouse DB).',
  },
];

// Asset manifest mapping exact generated paths discovered via read_assets_metadata
export const ASSETS_MANIFEST: Record<string, string> = {
  bg_incident_bridge: 'assets/images/bg_incident_bridge.webp',
  node_intake_idle: 'assets/images/node_intake_idle.webp',
  node_intake_other: 'assets/images/node_intake_idle.webp',
  node_orchestrator_idle: 'assets/images/node_orchestrator_idle.webp',
  node_orchestrator_other: 'assets/images/node_orchestrator_idle.webp',
  node_worker_idle: 'assets/images/node_worker_idle.webp',
  node_worker_other: 'assets/images/node_worker_idle.webp',
  node_vault_idle: 'assets/images/node_vault_idle.webp',
  node_vault_other: 'assets/images/node_vault_idle.webp',
  node_vector_cache_idle: 'assets/images/node_vector_cache_idle.webp',
  node_vector_cache_other: 'assets/images/node_vector_cache_idle.webp',
  node_warehouse_db_idle: 'assets/images/node_warehouse_db_idle.webp',
  node_warehouse_db_other: 'assets/images/node_warehouse_db_idle.webp',
  node_search_store_idle: 'assets/images/node_search_store_idle.webp',
  node_search_store_other: 'assets/images/node_search_store_idle.webp',
  mod_tool_proxy_idle: 'assets/images/mod_tool_proxy_idle.webp',
  mod_tool_proxy_other: 'assets/images/mod_tool_proxy_idle.webp',
  mod_prompt_shield_idle: 'assets/images/mod_prompt_shield_idle.webp',
  mod_prompt_shield_other: 'assets/images/mod_prompt_shield_idle.webp',
  mod_isolated_sandbox_idle: 'assets/images/mod_isolated_sandbox_idle.webp',
  mod_isolated_sandbox_other: 'assets/images/mod_isolated_sandbox_idle.webp',
  mod_human_gate_idle: 'assets/images/mod_human_gate_idle.webp',
  mod_human_gate_other: 'assets/images/mod_human_gate_idle.webp',
  mod_eval_gate_idle: 'assets/images/mod_eval_gate_idle.webp',
  mod_eval_gate_other: 'assets/images/mod_eval_gate_idle.webp',
  mod_finops_tap_idle: 'assets/images/mod_finops_tap_idle.webp',
  mod_finops_tap_other: 'assets/images/mod_finops_tap_idle.webp',
  packet_healthy_idle: 'assets/images/packet_healthy_idle.webp',
  packet_healthy_other: 'assets/images/packet_healthy_idle.webp',
  hazard_retry_packet_idle: 'assets/images/hazard_retry_packet_idle.webp',
  hazard_retry_packet_other: 'assets/images/hazard_retry_packet_idle.webp',
  hazard_injection_shard_idle: 'assets/images/hazard_injection_shard_idle.webp',
  hazard_injection_shard_other: 'assets/images/hazard_injection_shard_idle.webp',
  data_courier_idle: 'assets/images/new_asset_1797982109016_idle.webp',
  data_courier_walk: 'assets/images/new_asset_1797982109016_walk.webp',
};

// Exact spritesheet configs derived from read_assets_metadata
export const SPRITE_CONFIGS: Record<string, Record<string, SpriteActionConfig>> = {
  intake: {
    idle: {
      imageUrl: 'node_intake_idle',
      totalFrames: 16,
      frameWidth: 512,
      frameHeight: 512,
      fps: 8,
      contentBox: {x: 40, y: 75, width: 432, height: 363},
      anchor: 'center',
    },
    other: {
      imageUrl: 'node_intake_other',
      totalFrames: 16,
      frameWidth: 512,
      frameHeight: 512,
      fps: 10,
      contentBox: {x: 40, y: 75, width: 432, height: 363},
      anchor: 'center',
    },
  },
  orchestrator: {
    idle: {
      imageUrl: 'node_orchestrator_idle',
      totalFrames: 16,
      frameWidth: 512,
      frameHeight: 512,
      fps: 8,
      contentBox: {x: 74, y: 40, width: 364, height: 432},
      anchor: 'grounded',
    },
    other: {
      imageUrl: 'node_orchestrator_other',
      totalFrames: 16,
      frameWidth: 512,
      frameHeight: 512,
      fps: 10,
      contentBox: {x: 74, y: 40, width: 364, height: 432},
      anchor: 'grounded',
    },
  },
  worker: {
    idle: {
      imageUrl: 'node_worker_idle',
      totalFrames: 16,
      frameWidth: 512,
      frameHeight: 512,
      fps: 8,
      contentBox: {x: 41, y: 45, width: 431, height: 423},
      anchor: 'grounded',
    },
    other: {
      imageUrl: 'node_worker_other',
      totalFrames: 16,
      frameWidth: 512,
      frameHeight: 512,
      fps: 10,
      contentBox: {x: 41, y: 45, width: 431, height: 423},
      anchor: 'grounded',
    },
  },
  sessionVault: {
    idle: {
      imageUrl: 'node_vault_idle',
      totalFrames: 16,
      frameWidth: 512,
      frameHeight: 512,
      fps: 8,
      contentBox: {x: 41, y: 46, width: 431, height: 422},
      anchor: 'grounded',
    },
    other: {
      imageUrl: 'node_vault_other',
      totalFrames: 16,
      frameWidth: 512,
      frameHeight: 512,
      fps: 10,
      contentBox: {x: 41, y: 46, width: 431, height: 422},
      anchor: 'grounded',
    },
  },
  vectorCache: {
    idle: {
      imageUrl: 'node_vector_cache_idle',
      totalFrames: 16,
      frameWidth: 512,
      frameHeight: 512,
      fps: 8,
      contentBox: {x: 42, y: 50, width: 430, height: 416},
      anchor: 'grounded',
    },
    other: {
      imageUrl: 'node_vector_cache_other',
      totalFrames: 16,
      frameWidth: 512,
      frameHeight: 512,
      fps: 10,
      contentBox: {x: 42, y: 50, width: 430, height: 416},
      anchor: 'grounded',
    },
  },
  warehouseDb: {
    idle: {
      imageUrl: 'node_warehouse_db_idle',
      totalFrames: 16,
      frameWidth: 512,
      frameHeight: 512,
      fps: 8,
      contentBox: {x: 42, y: 48, width: 430, height: 419},
      anchor: 'grounded',
    },
    other: {
      imageUrl: 'node_warehouse_db_other',
      totalFrames: 16,
      frameWidth: 512,
      frameHeight: 512,
      fps: 10,
      contentBox: {x: 42, y: 48, width: 430, height: 419},
      anchor: 'grounded',
    },
  },
  searchStore: {
    idle: {
      imageUrl: 'node_search_store_idle',
      totalFrames: 16,
      frameWidth: 512,
      frameHeight: 512,
      fps: 8,
      contentBox: {x: 41, y: 45, width: 431, height: 423},
      anchor: 'grounded',
    },
    other: {
      imageUrl: 'node_search_store_other',
      totalFrames: 16,
      frameWidth: 512,
      frameHeight: 512,
      fps: 10,
      contentBox: {x: 41, y: 45, width: 431, height: 423},
      anchor: 'grounded',
    },
  },
  tool_proxy: {
    idle: {
      imageUrl: 'mod_tool_proxy_idle',
      totalFrames: 16,
      frameWidth: 512,
      frameHeight: 512,
      fps: 8,
      contentBox: {x: 42, y: 47, width: 430, height: 420},
      anchor: 'grounded',
    },
    other: {
      imageUrl: 'mod_tool_proxy_other',
      totalFrames: 16,
      frameWidth: 512,
      frameHeight: 512,
      fps: 10,
      contentBox: {x: 42, y: 47, width: 430, height: 420},
      anchor: 'grounded',
    },
  },
  prompt_shield: {
    idle: {
      imageUrl: 'mod_prompt_shield_idle',
      totalFrames: 16,
      frameWidth: 512,
      frameHeight: 512,
      fps: 8,
      contentBox: {x: 55, y: 70, width: 404, height: 402},
      anchor: 'grounded',
    },
    other: {
      imageUrl: 'mod_prompt_shield_other',
      totalFrames: 16,
      frameWidth: 512,
      frameHeight: 512,
      fps: 10,
      contentBox: {x: 55, y: 70, width: 404, height: 402},
      anchor: 'grounded',
    },
  },
  isolated_sandbox: {
    idle: {
      imageUrl: 'mod_isolated_sandbox_idle',
      totalFrames: 16,
      frameWidth: 512,
      frameHeight: 512,
      fps: 8,
      contentBox: {x: 42, y: 47, width: 430, height: 420},
      anchor: 'grounded',
    },
    other: {
      imageUrl: 'mod_isolated_sandbox_other',
      totalFrames: 16,
      frameWidth: 512,
      frameHeight: 512,
      fps: 10,
      contentBox: {x: 42, y: 47, width: 430, height: 420},
      anchor: 'grounded',
    },
  },
  human_gate: {
    idle: {
      imageUrl: 'mod_human_gate_idle',
      totalFrames: 16,
      frameWidth: 512,
      frameHeight: 512,
      fps: 8,
      contentBox: {x: 41, y: 45, width: 431, height: 422},
      anchor: 'grounded',
    },
    other: {
      imageUrl: 'mod_human_gate_other',
      totalFrames: 16,
      frameWidth: 512,
      frameHeight: 512,
      fps: 10,
      contentBox: {x: 41, y: 45, width: 431, height: 422},
      anchor: 'grounded',
    },
  },
  eval_gate: {
    idle: {
      imageUrl: 'mod_eval_gate_idle',
      totalFrames: 16,
      frameWidth: 512,
      frameHeight: 512,
      fps: 8,
      contentBox: {x: 45, y: 40, width: 424, height: 376},
      anchor: 'center',
    },
    other: {
      imageUrl: 'mod_eval_gate_other',
      totalFrames: 16,
      frameWidth: 512,
      frameHeight: 512,
      fps: 10,
      contentBox: {x: 45, y: 40, width: 424, height: 376},
      anchor: 'center',
    },
  },
  finops_tap: {
    idle: {
      imageUrl: 'mod_finops_tap_idle',
      totalFrames: 16,
      frameWidth: 512,
      frameHeight: 512,
      fps: 8,
      contentBox: {x: 42, y: 46, width: 430, height: 421},
      anchor: 'grounded',
    },
    other: {
      imageUrl: 'mod_finops_tap_other',
      totalFrames: 16,
      frameWidth: 512,
      frameHeight: 512,
      fps: 10,
      contentBox: {x: 42, y: 46, width: 430, height: 421},
      anchor: 'grounded',
    },
  },
  packet_healthy: {
    idle: {
      imageUrl: 'packet_healthy_idle',
      totalFrames: 16,
      frameWidth: 512,
      frameHeight: 512,
      fps: 8,
      contentBox: {x: 40, y: 46, width: 432, height: 422},
      anchor: 'grounded',
    },
    other: {
      imageUrl: 'packet_healthy_other',
      totalFrames: 16,
      frameWidth: 512,
      frameHeight: 512,
      fps: 10,
      contentBox: {x: 40, y: 46, width: 432, height: 422},
      anchor: 'grounded',
    },
  },
  hazard_retry: {
    idle: {
      imageUrl: 'hazard_retry_packet_idle',
      totalFrames: 16,
      frameWidth: 512,
      frameHeight: 512,
      fps: 8,
      contentBox: {x: 55, y: 40, width: 413, height: 420},
      anchor: 'grounded',
    },
    other: {
      imageUrl: 'hazard_retry_packet_other',
      totalFrames: 16,
      frameWidth: 512,
      frameHeight: 512,
      fps: 12,
      contentBox: {x: 55, y: 40, width: 413, height: 420},
      anchor: 'grounded',
    },
  },
  hazard_injection: {
    idle: {
      imageUrl: 'hazard_injection_shard_idle',
      totalFrames: 16,
      frameWidth: 512,
      frameHeight: 512,
      fps: 8,
      contentBox: {x: 42, y: 40, width: 415, height: 361},
      anchor: 'center',
    },
    other: {
      imageUrl: 'hazard_injection_shard_other',
      totalFrames: 16,
      frameWidth: 512,
      frameHeight: 512,
      fps: 12,
      contentBox: {x: 42, y: 40, width: 415, height: 361},
      anchor: 'center',
    },
  },
  data_courier: {
    idle: {
      imageUrl: 'data_courier_idle',
      totalFrames: 16,
      frameWidth: 512,
      frameHeight: 512,
      fps: 8,
      contentBox: {x: 61, y: 100, width: 385, height: 372},
      anchor: 'grounded',
    },
    walk: {
      imageUrl: 'data_courier_walk',
      totalFrames: 16,
      frameWidth: 512,
      frameHeight: 512,
      fps: 8,
      contentBox: {x: 57, y: 85, width: 384, height: 387},
      anchor: 'grounded',
    },
  },
};
