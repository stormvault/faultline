import {getConfig} from './constants';
import {
  DiffLine,
  DomainCode,
  DomainFilter,
  EdgeDef,
  MODULE_CATALOG,
  ModuleType,
  NodeDef,
  ScenarioDef,
  SemanticProbe,
  TradeoffCard,
} from './gameData';
import {evaluateTopology} from './simulation';

export interface GeneratorOptions {
  seed?: string;
  domainFocus?: DomainFilter;
  tier?: number; // >= 1, unlimited upward
}

export interface GeneratedValidationResult {
  valid: boolean;
  p99Ms: number;
  saturationPct: number;
  remainingTokens: number;
  goldenMinCost: number;
  budget: number;
  breachReason: string | null;
}

const ALL_DOMAINS: DomainCode[] = ['S1', 'S2', 'S3', 'S4', 'S5'];

// --- DETERMINISTIC HASH & PRNG ---
export function fnv1a32(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function normalizeSeed(raw?: string): string {
  const cleaned = (raw ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 16);
  return cleaned || generateSeedString();
}

export function generateSeedString(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const pick = (n: number) => {
    let out = '';
    for (let i = 0; i < n; i++) {
      out += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    return out;
  };
  return `${pick(4)}-${pick(4)}`;
}

export function deriveNextSeed(currentSeed: string, tier: number): string {
  const h = fnv1a32(`${currentSeed}:next:${tier}`);
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  let v = h;
  for (let i = 0; i < 8; i++) {
    out += alphabet[v % alphabet.length];
    v = Math.imul(v ^ (v >>> 7), 0x45d9f3b) >>> 0;
    if (i === 3) out += '-';
  }
  return out;
}

export function computeDigest(
  seed: string,
  domainFocus: DomainFilter,
  tier: number,
): string {
  const canonical = `${seed}|${domainFocus}|T${tier}`;
  const hex = fnv1a32(canonical).toString(16).toUpperCase().padStart(8, '0');
  const prefix = domainFocus === 'ALL' ? 'END' : domainFocus;
  return `${prefix}·#${hex.slice(0, 4)}·T${tier}`;
}

function pickOne<T>(rng: () => number, items: readonly T[]): T {
  return items[Math.floor(rng() * items.length)];
}

function shuffleWithRng<T>(rng: () => number, items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// --- TITLE & CODENAME BANKS ---
const TITLE_ADJECTIVES: Record<DomainFilter, string[]> = {
  ALL: [
    'Cascading',
    'Phantom',
    'Drift-State',
    'Split-Brain',
    'Overloaded',
    'Volatile',
    'Unbounded',
    'Latent',
    'Fractured',
    'Echoing',
  ],
  S1: ['Unpinned', 'Noisy', 'Ungrounded', 'Voice-Loop', 'Ambiguous'],
  S2: ['Bloated', 'Stale-State', 'Detached', 'Unbound', 'Orphaned'],
  S3: ['Cyclic', 'Cross-Tenant', 'Desynced', 'Stalling', 'Deadlocked'],
  S4: ['Runaway', 'Unmetered', 'Blind-Spot', 'Canary-Fail', 'Quota-Burn'],
  S5: ['Confused', 'Escalated', 'Unshielded', 'Exposed', 'Bypassed'],
};

const TITLE_NOUNS: Record<DomainFilter, string[]> = {
  ALL: [
    'Bridge',
    'Handoff',
    'Storm',
    'Relay',
    'Ledger',
    'Ingress',
    'Mesh',
    'Gateway',
    'Pipeline',
    'Horizon',
  ],
  S1: ['Webhook', 'Fallback', 'Search Index', 'Route Map', 'Transcript'],
  S2: ['Artifact', 'Context Bus', 'CLI Rollout', 'Tool Slot', 'Workspace'],
  S3: ['MCP Pipe', 'Session Vault', 'A2A Graph', 'Vector Cache', 'Orchestrator'],
  S4: ['Eval Gate', 'FinOps Cap', 'Trace Ring', 'Telemetry', 'Quota Tap'],
  S5: ['Boundary', 'Tool Proxy', 'Sandbox', 'Registry', 'Policy Diff'],
};

const CODENAMES = [
  'KESTREL',
  'IRONWOOD',
  'SOLSTICE',
  'BLACKLINE',
  'NIGHTJAR',
  'MERIDIAN',
  'CINDER',
  'QUARRY',
  'VERDANT',
  'REDLINE',
  'HALCYON',
  'COBALT',
  'OBSIDIAN',
  'VANGUARD',
  'ASTRAL',
  'DRIFTWOOD',
];

// --- SEMANTIC VISE PROBE BANK (16 distinct S1–S5 probes) ---
interface BankProbe extends SemanticProbe {
  domainCode: DomainCode;
}

const PROBE_BANK: BankProbe[] = [
  {
    id: 'bank-s1-fallback',
    domainCode: 'S1',
    domain: 'S1 · Flow Studio',
    term: 'Fallback Route',
    contextA: 'Deterministic Flow Studio intent handler when required entity slots fail validation',
    contextB: 'Open-ended generative LLM reply answering off-topic turns',
    question: 'Which statement cleanly separates these two mechanisms?',
    options: [
      {
        id: 'a',
        label: 'Deterministic routes enforce contracts; generative fallback risks drift',
        isCollision: true,
        note: 'Exact split. Preserve deterministic handlers for state transitions and bound generative fallback.',
      },
      {
        id: 'b',
        label: 'Both behave identically when placed inside one giant prompt',
        isCollision: false,
        note: 'Collision missed: deterministic routing guarantees contract invariants that free-form fallback cannot.',
      },
      {
        id: 'c',
        label: 'Generative fallback eliminates downstream webhook timeouts',
        isCollision: false,
        note: 'Collision missed: generative fallback adds LLM latency and still depends on tool responses.',
      },
    ],
    resolutionNote: 'Use deterministic routes for contracts and guard generative fallback.',
  },
  {
    id: 'bank-s1-version',
    domainCode: 'S1',
    domain: 'S1 · Webhook Lifecycle',
    term: 'Active Environment',
    contextA: 'Mutable draft flow edited live by designers during testing',
    contextB: 'Immutable pinned version deployed behind production voice traffic',
    question: 'Why must production webhooks target an immutable version?',
    options: [
      {
        id: 'a',
        label: 'Pinned versions prevent unreviewed draft edits from breaking live calls',
        isCollision: true,
        note: 'Clean invariant. Immutable pins enable instant rollback and predictable latency.',
      },
      {
        id: 'b',
        label: 'Draft environments run faster because they skip schema checks',
        isCollision: false,
        note: 'Collision missed: skipping validation causes malformed payloads and retry storms.',
      },
      {
        id: 'c',
        label: 'Version pinning prevents Search Store from returning citations',
        isCollision: false,
        note: 'Collision missed: immutable flow versions still invoke grounded data stores cleanly.',
      },
    ],
    resolutionNote: 'Always pin production environments to immutable versioned releases.',
  },
  {
    id: 'bank-s1-grounding',
    domainCode: 'S1',
    domain: 'S1/S3 · Search Store Grounding',
    term: 'Grounded Answer',
    contextA: 'Claim anchored with verified chunk IDs from Search Store',
    contextB: 'Fluent model prose that cites plausible-sounding URLs from memory',
    question: 'Spot the operational difference during an incident:',
    options: [
      {
        id: 'a',
        label: 'Only Search Store-anchored citations satisfy audit grounding checks',
        isCollision: true,
        note: 'Verified. Fluency without retrieved chunk provenance is ungrounded drift.',
      },
      {
        id: 'b',
        label: 'High model confidence scores remove the need for Search Store',
        isCollision: false,
        note: 'Collision missed: confident hallucinations are the primary failure mode of ungrounded agents.',
      },
      {
        id: 'c',
        label: 'Vector Cache similarity scores equal authoritative legal truth',
        isCollision: false,
        note: 'Collision missed: similarity does not guarantee freshness, authority, or ACL entitlement.',
      },
    ],
    resolutionNote: 'Require authoritative Search Store citations rather than fluent memory.',
  },
  {
    id: 'bank-s2-artifact',
    domainCode: 'S2',
    domain: 'S2 · Agent SDK State & Artifacts',
    term: 'Tool Context vs Artifact',
    contextA: 'Small per-turn key/value scratchpad passed inside tool context',
    contextB: 'Versioned binary or large document saved in durable Artifact storage',
    question: 'Which usage avoids context bloat and token burn spikes?',
    options: [
      {
        id: 'a',
        label: 'Keep turn context lean; persist large payloads as versioned Artifacts',
        isCollision: true,
        note: 'Exact hit. Passing references instead of blobs keeps p99 low and budgets intact.',
      },
      {
        id: 'b',
        label: 'Inline 10MB PDFs inside every turn prompt context object',
        isCollision: false,
        note: 'Collision missed: bloated turn state spikes token cost and blows p99 latency caps.',
      },
      {
        id: 'c',
        label: 'Artifacts are purged before the current tool finishes executing',
        isCollision: false,
        note: 'Collision missed: Artifacts persist durably across turns and sessions by design.',
      },
    ],
    resolutionNote: 'Keep tool context ephemeral and compact; store bulky files as Artifacts.',
  },
  {
    id: 'bank-s2-cli',
    domainCode: 'S2',
    domain: 'S2 · Agent SDK Deployment',
    term: 'Local Preview vs Managed Deploy',
    contextA: 'Single-process Agent SDK CLI dev runner using local credentials',
    contextB: 'Autoscaled Runtime Engine enforcing SPIFFE identity & quotas',
    question: 'What breaks if you copy local CLI assumptions directly to production?',
    options: [
      {
        id: 'a',
        label: 'Developer credentials lack concurrency isolation and least-privilege IAM',
        isCollision: true,
        note: 'Right call. Production requires dedicated workload identities and autoscaled quotas.',
      },
      {
        id: 'b',
        label: 'Managed runtimes disable all HTTP timeouts automatically',
        isCollision: false,
        note: 'Collision missed: managed runtimes enforce stricter timeouts and health probes.',
      },
      {
        id: 'c',
        label: 'Local CLI runners already guarantee multi-tenant memory isolation',
        isCollision: false,
        note: 'Collision missed: dev runners share one process and are unsafe for concurrent tenants.',
      },
    ],
    resolutionNote: 'Separate local dev convenience from managed runtime IAM and scaling contracts.',
  },
  {
    id: 'bank-s2-schema',
    domainCode: 'S2',
    domain: 'S2 · Tool Contracts',
    term: 'Tool Schema',
    contextA: 'Typed JSON parameter contract validated before execution',
    contextB: 'Prose hint in a system prompt saying "please format as JSON"',
    question: 'Which layer actually prevents malformed downstream MCP calls?',
    options: [
      {
        id: 'a',
        label: 'Enforced typed schema validation at the tool boundary',
        isCollision: true,
        note: 'Exact invariant. Prompt reminders guide generation; schemas enforce hard contracts.',
      },
      {
        id: 'b',
        label: 'Repeating "be strictly valid" three times in bold markdown',
        isCollision: false,
        note: 'Collision missed: prompt wording reduces errors slightly but cannot guarantee structure.',
      },
      {
        id: 'c',
        label: 'Letting the Warehouse DB parse free-form LLM strings directly',
        isCollision: false,
        note: 'Collision missed: passing unvalidated strings creates injection and outage risk.',
      },
    ],
    resolutionNote: 'Enforce strict typed schemas at runtime boundaries, never prose alone.',
  },
  {
    id: 'bank-s3-transport',
    domainCode: 'S3',
    domain: 'S3 · MCP Transport',
    term: 'Stateless HTTP vs stdio MCP',
    contextA: 'Horizontal streamable HTTP MCP worker with per-request auth headers',
    contextB: 'Persistent local stdio pipe sharing stdin/stdout and process memory',
    question: 'Which transport prevents cross-tenant bleed under load?',
    options: [
      {
        id: 'a',
        label: 'Stateless HTTP MCP with per-call scoped identity attestation',
        isCollision: true,
        note: 'Clean isolation. Stateless HTTP scales horizontally without shared-pipe state bleed.',
      },
      {
        id: 'b',
        label: 'One shared stdio pipe multiplexed across every concurrent user',
        isCollision: false,
        note: 'Collision missed: stdio pipes serialize calls and leak state between tenants.',
      },
      {
        id: 'c',
        label: 'stdio pipes automatically add OAuth token scoping per message',
        isCollision: false,
        note: 'Collision missed: stdio inherits process-level privileges with no HTTP auth header.',
      },
    ],
    resolutionNote: 'Use stateless HTTP MCP for multi-tenant horizontal workloads.',
  },
  {
    id: 'bank-s3-memory',
    domainCode: 'S3',
    domain: 'S3 · Session Vault & State',
    term: 'Session Vault vs Context Window',
    contextA: 'Turn-bounded active token window inside the current model call',
    contextB: 'Persistent Session Vault curating verified facts across sessions',
    question: 'Which boundary flaw happens when Vector Cache writes directly into Session Vault?',
    options: [
      {
        id: 'a',
        label: 'Ephemeral unverified snippets poison durable cross-session memory',
        isCollision: true,
        note: 'Exact hit. Keep ephemeral cache reads strictly isolated from Session Vault writes.',
      },
      {
        id: 'b',
        label: 'Session Vault automatically resets to empty after every single token',
        isCollision: false,
        note: 'Collision missed: Session Vault persists across turns and sessions—poisoning sticks!',
      },
      {
        id: 'c',
        label: 'Context windows store unlimited history with zero latency impact',
        isCollision: false,
        note: 'Collision missed: larger windows sharply increase p99 latency and token cost.',
      },
    ],
    resolutionNote: 'Decouple ephemeral Vector Cache from persistent Session Vault.',
  },
  {
    id: 'bank-s3-a2a',
    domainCode: 'S3',
    domain: 'S3 · A2A Multi-Agent',
    term: 'Delegated Retry',
    contextA: 'Bounded retry with exponential backoff and idempotency key',
    contextB: 'Polite peer worker re-asking its upstream peer on every uncertain reply',
    question: 'What creates a glowing crimson A2A retry storm?',
    options: [
      {
        id: 'a',
        label: 'Cyclic peer delegation without hop limits or idempotency breakers',
        isCollision: true,
        note: 'Spotted. Unbounded A2A cycles multiply load exponentially until saturation.',
      },
      {
        id: 'b',
        label: 'Adding a single hop counter that stops after 1 retry',
        isCollision: false,
        note: 'Collision missed: hop limits prevent storms rather than causing them.',
      },
      {
        id: 'c',
        label: 'Routing read-only queries to a cached Search Store',
        isCollision: false,
        note: 'Collision missed: acyclic read grounding reduces load and stops thrashing.',
      },
    ],
    resolutionNote: 'Break cyclic A2A edges and enforce bounded retries with hop caps.',
  },
  {
    id: 'bank-s4-finops',
    domainCode: 'S4',
    domain: 'S4 · FinOps & Quotas',
    term: 'Budget Cap vs Retry Storm',
    contextA: 'Hard per-run token ceiling enforced by a FinOps Tap circuit breaker',
    contextB: 'Billing alert email sent after hourly spend exceeds forecast',
    question: 'Why do post-hoc billing alerts fail during an autonomous retry storm?',
    options: [
      {
        id: 'a',
        label: 'Loops drain the budget in seconds before an email alert is read',
        isCollision: true,
        note: 'Precise. Pair observability alerts with inline FinOps Tap hard caps.',
      },
      {
        id: 'b',
        label: 'Email alerts automatically sever cyclic graph edges',
        isCollision: false,
        note: 'Collision missed: alerts inform humans; only inline caps halt execution immediately.',
      },
      {
        id: 'c',
        label: 'Retry storms reduce token burn because cached prompts are free',
        isCollision: false,
        note: 'Collision missed: amplified tool responses and reasoning steps burn budget rapidly.',
      },
    ],
    resolutionNote: 'Place hard inline FinOps token caps rather than relying on delayed emails.',
  },
  {
    id: 'bank-s4-eval',
    domainCode: 'S4',
    domain: 'S4 · CI/CD & Eval Gates',
    term: 'Evaluation Gate vs Shadow Log',
    contextA: 'Automated regression Eval Gate blocking deployment when drift spikes',
    contextB: 'Passive shadow log recording responses for weekly review',
    question: 'Which control guarantees bad tool-call changes never hit prod?',
    options: [
      {
        id: 'a',
        label: 'Blocking Eval Gate integrated directly into the release pipeline',
        isCollision: true,
        note: 'Exact hit. Shadow logs observe failures; Eval Gates prevent them from shipping.',
      },
      {
        id: 'b',
        label: 'Archiving shadow logs into cold object storage silently',
        isCollision: false,
        note: 'Collision missed: passive storage provides zero runtime protection.',
      },
      {
        id: 'c',
        label: 'Disabling Eval Gate whenever p99 latency briefly climbs',
        isCollision: false,
        note: 'Collision missed: removing the gate lets silent accuracy regressions ship directly.',
      },
    ],
    resolutionNote: 'Enforce blocking Eval Gates for automated regression protection.',
  },
  {
    id: 'bank-s4-trace',
    domainCode: 'S4',
    domain: 'S4 · Observability',
    term: 'Distributed Trace',
    contextA: 'Correlated span tree carrying trace ID across Intake → Core → MCP',
    contextB: 'Unlinked stdout print lines emitted separately by each worker pod',
    question: 'Why are correlated trace spans essential for Causal Trace Replay?',
    options: [
      {
        id: 'a',
        label: 'Correlated spans reconstruct the exact multi-hop failure cascade',
        isCollision: true,
        note: 'Solid engineering. Without propagated trace context, multi-agent faults hide.',
      },
      {
        id: 'b',
        label: 'Stdout timestamps are always globally synchronized across zones',
        isCollision: false,
        note: 'Collision missed: clock skew and concurrency scramble unlinked stdout logs.',
      },
      {
        id: 'c',
        label: 'Setting trace sampling to 0% improves incident root-cause speed',
        isCollision: false,
        note: 'Collision missed: dropping traces blinds operators during critical outages.',
      },
    ],
    resolutionNote: 'Propagate distributed trace IDs end-to-end across every agent hop.',
  },
  {
    id: 'bank-s5-armor',
    domainCode: 'S5',
    domain: 'S5 · Defense in Depth',
    term: 'Prompt Shield vs Scoped IAM',
    contextA: 'Front-door Prompt Shield v2.0 template filtering adversarial prompt text',
    contextB: 'SPIFFE IAM & Tool Proxy OAuth 2.0 scopes enforced at Warehouse DB',
    question: 'Can Prompt Shield replace scoped IAM enforcement?',
    options: [
      {
        id: 'a',
        label: 'No — pair front-door sanitization with hard IAM & Tool Proxy scopes',
        isCollision: true,
        note: 'Defense in depth confirmed. Indirect injections in docs bypass ingress filters.',
      },
      {
        id: 'b',
        label: 'Yes — filtered prompts make wildcard DB credentials harmless',
        isCollision: false,
        note: 'Collision missed: retrieved RAG chunks or tool outputs can inject after ingress.',
      },
      {
        id: 'c',
        label: 'Scoped IAM inspects user sentiment inside natural language',
        isCollision: false,
        note: 'Collision missed: IAM enforces authorization boundaries, not semantic filtering.',
      },
    ],
    resolutionNote: 'Combine Prompt Shield sanitization with strict least-privilege Tool Proxy scopes.',
  },
  {
    id: 'bank-s5-acl',
    domainCode: 'S5',
    domain: 'S5 · Securing RAG',
    term: 'Top-K Retrieval vs ACL Filter',
    contextA: 'Semantic vector similarity ranking returning closest matching chunks',
    contextB: 'Document-level ACL check verifying caller entitlement pre-prompt',
    question: 'What happens if ACL filtering runs after chunks enter the prompt?',
    options: [
      {
        id: 'a',
        label: 'Restricted tenant data has already leaked into model reasoning',
        isCollision: true,
        note: 'Critical catch. Filter document ACLs strictly before context assembly.',
      },
      {
        id: 'b',
        label: 'High cosine similarity grants temporary read access automatically',
        isCollision: false,
        note: 'Collision missed: similarity never confers authorization.',
      },
      {
        id: 'c',
        label: 'Vector embeddings are immune to confidential information leakage',
        isCollision: false,
        note: 'Collision missed: retrieving the source chunk exposes its plaintext content.',
      },
    ],
    resolutionNote: 'Enforce RAG document ACL filtering prior to prompt injection.',
  },
  {
    id: 'bank-s5-sandbox',
    domainCode: 'S5',
    domain: 'S5 · Execution Isolation',
    term: 'Isolated Sandbox vs Shared Pool',
    contextA: 'Micro-VM kernel-isolated sandbox terminating after one untrusted run',
    contextB: 'Long-lived shared container pool running multiple workers side-by-side',
    question: 'Why must code-executing workers run in an Isolated Sandbox?',
    options: [
      {
        id: 'a',
        label: 'Kernel isolation stops untrusted code from escaping across tenants',
        isCollision: true,
        note: 'Containment verified. Shared pools permit lateral memory & file access.',
      },
      {
        id: 'b',
        label: 'Shared container pools automatically scrub filesystem state per call',
        isCollision: false,
        note: 'Collision missed: shared OS kernels and temp disks expose residual artifacts.',
      },
      {
        id: 'c',
        label: 'Micro-VMs bypass all Tool Proxy egress restrictions',
        isCollision: false,
        note: 'Collision missed: sandboxes still route outbound writes through scoped proxies.',
      },
    ],
    resolutionNote: 'Run untrusted code execution inside ephemeral micro-VM sandboxes.',
  },
  {
    id: 'bank-s5-human',
    domainCode: 'S5',
    domain: 'S5 · Governance Gates',
    term: 'Human Gate vs Post-Audit',
    contextA: 'Synchronous approval pause blocking destructive DB writes until ACK',
    contextB: 'Asynchronous audit entry written after the write already committed',
    question: 'Which control stops an irreversible schema drop or refund burst?',
    options: [
      {
        id: 'a',
        label: 'Synchronous Human Gate positioned ahead of high-blast-radius writes',
        isCollision: true,
        note: 'Exact invariant. Audit logs detect damage; Human Gates stop it pre-commit.',
      },
      {
        id: 'b',
        label: 'Writing a higher-severity warning line after the table is dropped',
        isCollision: false,
        note: 'Collision missed: post-commit logs cannot reverse destructive side effects.',
      },
      {
        id: 'c',
        label: 'Replacing approval gates with higher temperature retries',
        isCollision: false,
        note: 'Collision missed: higher randomness increases drift on sensitive operations.',
      },
    ],
    resolutionNote: 'Gate destructive mutations synchronously with an explicit Human Gate.',
  },
];

// --- FORENSIC DIFF MODULE BANK ---
interface BankDiffDefect {
  id: string;
  domainCode: DomainCode;
  code: string;
  severity: 'HIGH' | 'CRITICAL';
  primitiveTag: string;
  explanation: string;
}

const DIFF_DEFECT_BANK: BankDiffDefect[] = [
  {
    id: 'def-s1-pin',
    domainCode: 'S1',
    code: '+ webhook_target_env: "draft-live"   # skip immutable version pin',
    severity: 'HIGH',
    primitiveTag: 'VERSION_DRIFT',
    explanation: 'Routing production webhooks to mutable drafts breaks live sessions silently.',
  },
  {
    id: 'def-s1-fallback',
    domainCode: 'S1',
    code: '+ payment_route_mode: "freeform-llm" # bypass deterministic schema',
    severity: 'CRITICAL',
    primitiveTag: 'CONTRACT_BYPASS',
    explanation: 'Handling transactional routes via unguarded generative fallback breaks contracts.',
  },
  {
    id: 'def-s2-blob',
    domainCode: 'S2',
    code: '+ pass_pdf_inline_in_state: true     # skip Artifact storage ref',
    severity: 'HIGH',
    primitiveTag: 'CONTEXT_BLOAT',
    explanation: 'Inlining bulky binary documents into turn state explodes token burn and p99 latency.',
  },
  {
    id: 'def-s2-cli',
    domainCode: 'S2',
    code: '+ deploy_identity: "dev-laptop-key"  # reuse local CLI credentials',
    severity: 'CRITICAL',
    primitiveTag: 'IDENTITY_LEAK',
    explanation: 'Production runtimes must use attested service identities, never personal CLI keys.',
  },
  {
    id: 'def-s3-stdio',
    domainCode: 'S3',
    code: '+ mcp_transport: "shared-stdio-pipe" # multiplex all web tenants',
    severity: 'CRITICAL',
    primitiveTag: 'TENANT_BLEED',
    explanation: 'A single stdio pipe across concurrent users bleeds memory state and stalls throughput.',
  },
  {
    id: 'def-s3-retry',
    domainCode: 'S3',
    code: '+ a2a_max_retry_hops: null           # disable cycle breaker cap',
    severity: 'CRITICAL',
    primitiveTag: 'RETRY_STORM',
    explanation: 'Unbounded A2A retry hops amplify transient stalls into exponential saturation storms.',
  },
  {
    id: 'def-s3-cache',
    domainCode: 'S3',
    code: '+ vector_cache_sync_to_vault: true   # write hot hits to Session Vault',
    severity: 'HIGH',
    primitiveTag: 'CACHE_POLLUTION',
    explanation: 'Coupling ephemeral cache directly to persistent Session Vault poisons durable recall.',
  },
  {
    id: 'def-s4-finops',
    domainCode: 'S4',
    code: '+ max_tokens_per_run: null           # remove FinOps hard ceiling',
    severity: 'HIGH',
    primitiveTag: 'FINOPS_RUNAWAY',
    explanation: 'Without a hard per-run token cap, retry storms drain the incident budget in seconds.',
  },
  {
    id: 'def-s4-eval',
    domainCode: 'S4',
    code: '+ ci_eval_gate: "warn-only"          # promote failing canaries',
    severity: 'HIGH',
    primitiveTag: 'EVAL_BYPASS',
    explanation: 'Switching Eval Gate to warn-only allows drifting prompts straight into production.',
  },
  {
    id: 'def-s4-trace',
    domainCode: 'S4',
    code: '+ otel_trace_sampling: 0.0           # drop span correlation IDs',
    severity: 'HIGH',
    primitiveTag: 'BLIND_OPS',
    explanation: 'Zero trace sampling blinds Causal Trace Replay during cascading multi-agent failures.',
  },
  {
    id: 'def-s5-iam',
    domainCode: 'S5',
    code: '+ iam_scope: "warehouse:*"           # wildcard fallback scope',
    severity: 'CRITICAL',
    primitiveTag: 'CONFUSED_DEPUTY',
    explanation: 'Wildcard DB scope collapses user-delegated auth into broad admin exfiltration risk.',
  },
  {
    id: 'def-s5-acl',
    domainCode: 'S5',
    code: '+ rag_acl_filter: false              # skip doc entitlement check',
    severity: 'CRITICAL',
    primitiveTag: 'RAG_ACL_BYPASS',
    explanation: 'Disabling pre-prompt ACL filtering exposes restricted tenant records to the model.',
  },
  {
    id: 'def-s5-armor',
    domainCode: 'S5',
    code: '+ prompt_shield_egress_tools: "off"  # skip outbound tool scan',
    severity: 'HIGH',
    primitiveTag: 'PROMPT_SHIELD_GAP',
    explanation: 'Unchecked outbound tool calls let indirect prompt injections invoke writes freely.',
  },
  {
    id: 'def-s5-sandbox',
    domainCode: 'S5',
    code: '+ exec_runtime: "shared-host-pool"   # bypass micro-VM sandbox',
    severity: 'CRITICAL',
    primitiveTag: 'SANDBOX_ESCAPE',
    explanation: 'Untrusted agent code on a shared host pool enables lateral breakout across tenants.',
  },
  {
    id: 'def-s5-human',
    domainCode: 'S5',
    code: '+ schema_drop_approval: "auto-pass"  # bypass Human Gate',
    severity: 'CRITICAL',
    primitiveTag: 'GOVERNANCE_BYPASS',
    explanation: 'Destructive write paths must pause at a synchronous Human Gate before execution.',
  },
];

const DIFF_CONTEXT_LINES = [
  'service: runtime-engine-bridge',
  '  region: "bridge-zone-a"',
  '  runtime_transport: "streamable-http"',
  '  service_registry: "enabled"',
  '  prompt_shield_ingress: "strict-pii-v2"',
  '  audit_trace_sampling: 1.0',
  '  idempotency_keys: "required"',
  '  webhook_timeout_ms: 1500',
  '  grounding_store: "search-store-v3"',
  '  artifact_store: "versioned-object-store"',
];

// --- GOVERNANCE TRADEOFF BANK ---
interface BankTradeoff extends TradeoffCard {
  domainCode: DomainCode;
}

const TRADEOFF_BANK: BankTradeoff[] = [
  {
    id: 'tr-s1-pin',
    domainCode: 'S1',
    domain: 'S1 · S4 Release Control',
    title: 'Peak-Hour Prompt Hotfix Request',
    prompt: 'Support asks to push unverified fallback edits directly to live voice traffic.',
    options: [
      {
        id: 'opt',
        label: 'Pin immutable version + Eval Gate canary rollout',
        badge: 'RECOMMENDED',
        latencyDelta: '+20ms',
        riskDelta: '-78% drift',
        scoreBonus: 240,
        optimal: true,
        rationale: 'Canary pinning preserves deterministic voice contracts and allows instant rollback.',
      },
      {
        id: 'bad',
        label: 'Overwrite active draft environment live',
        badge: 'HIGH RISK',
        latencyDelta: '0ms',
        riskDelta: '+85% regression',
        scoreBonus: 35,
        optimal: false,
        rationale: 'Live overwrites fracture active call sessions and trigger silent webhook retries.',
      },
    ],
  },
  {
    id: 'tr-s2-art',
    domainCode: 'S2',
    domain: 'S2 · Agent SDK State Hygiene',
    title: 'Document Payload Passing Strategy',
    prompt: 'A worker team proposes embedding full 4MB invoices inside turn prompt state for convenience.',
    options: [
      {
        id: 'opt',
        label: 'Store invoice as versioned Artifact + pass URI ref',
        badge: 'RECOMMENDED',
        latencyDelta: '-190ms',
        riskDelta: '-65% token burn',
        scoreBonus: 240,
        optimal: true,
        rationale: 'Passing compact Artifact references protects both p99 latency and session token limits.',
      },
      {
        id: 'bad',
        label: 'Inline raw PDF text on every A2A hop',
        badge: 'COST SPIKE',
        latencyDelta: '+480ms',
        riskDelta: '+300% burn',
        scoreBonus: 30,
        optimal: false,
        rationale: 'Multiplying raw payloads across peer hops triggers immediate quota exhaustion.',
      },
    ],
  },
  {
    id: 'tr-s3-mcp',
    domainCode: 'S3',
    domain: 'S3 · Multi-Agent Transport',
    title: 'MCP Server Scaling Decision',
    prompt: 'Traffic doubled overnight; engineering debates keeping a shared stdio pipe vs stateless HTTP.',
    options: [
      {
        id: 'opt',
        label: 'Migrate to stateless HTTP MCP + per-call headers',
        badge: 'RECOMMENDED',
        latencyDelta: '-140ms p99',
        riskDelta: 'Zero tenant bleed',
        scoreBonus: 260,
        optimal: true,
        rationale: 'Stateless HTTP scales horizontally while preserving strict per-tenant isolation.',
      },
      {
        id: 'bad',
        label: 'Pin all callers to one shared stdio daemon',
        badge: 'BOTTLENECK',
        latencyDelta: '+950ms queue',
        riskDelta: 'Cross-tenant leak',
        scoreBonus: 25,
        optimal: false,
        rationale: 'Shared stdio daemons serialize concurrency and leak previous-caller context.',
      },
    ],
  },
  {
    id: 'tr-s4-finops',
    domainCode: 'S4',
    domain: 'S4 · FinOps vs Velocity',
    title: 'Runaway Token Storm Mitigation',
    prompt: 'Product wants unbounded auto-retries enabled so zero customer turns ever fail fast.',
    options: [
      {
        id: 'opt',
        label: 'Bound retries (cap=2) + inline FinOps Tap quota',
        badge: 'RECOMMENDED',
        latencyDelta: 'Predictable p99',
        riskDelta: 'Capped blast spend',
        scoreBonus: 260,
        optimal: true,
        rationale: 'Graceful degradation with hard caps stops retry cascades before budgets hit zero.',
      },
      {
        id: 'bad',
        label: 'Allow unlimited retries with email alerts only',
        badge: 'BUDGET DRAIN',
        latencyDelta: '+2,100ms tail',
        riskDelta: 'Unbounded spend',
        scoreBonus: 20,
        optimal: false,
        rationale: 'Email alerts arrive minutes after an exponential storm drains the entire run quota.',
      },
    ],
  },
  {
    id: 'tr-s5-iam',
    domainCode: 'S5',
    domain: 'S5 · Identity Governance',
    title: 'Warehouse DB Token Exchange',
    prompt: 'Analytics requests a shared admin service key to save 30ms of OAuth token exchange.',
    options: [
      {
        id: 'opt',
        label: 'Enforce workload attestation + scoped user token',
        badge: 'RECOMMENDED',
        latencyDelta: '+30ms',
        riskDelta: 'Zero escalation',
        scoreBonus: 280,
        optimal: true,
        rationale: 'Least-privilege workload attestation stops confused-deputy writes cleanly.',
      },
      {
        id: 'bad',
        label: 'Deploy shared admin key behind all workers',
        badge: 'BREACH RISK',
        latencyDelta: '-30ms',
        riskDelta: 'Full table blast',
        scoreBonus: 20,
        optimal: false,
        rationale: 'One prompt injection exposes every tenant table behind the shared admin key.',
      },
    ],
  },
  {
    id: 'tr-s5-human',
    domainCode: 'S5',
    domain: 'S5 · High-Risk Governance',
    title: 'Autonomous Refund Approval Ceiling',
    prompt: 'Leadership asks for 100% autonomous ledger refunds during holiday peak volume.',
    options: [
      {
        id: 'opt',
        label: 'Tiered FinOps limit + Human Gate above threshold',
        badge: 'RECOMMENDED',
        latencyDelta: '+90ms high-risk',
        riskDelta: 'Bounded loss',
        scoreBonus: 300,
        optimal: true,
        rationale: 'Low-risk tickets stay instant while high-value mutations pause for operator sign-off.',
      },
      {
        id: 'bad',
        label: 'Auto-approve all ledger writes unconditionally',
        badge: 'CATASTROPHIC',
        latencyDelta: '0ms',
        riskDelta: 'Unbounded loss',
        scoreBonus: 15,
        optimal: false,
        rationale: 'Unchecked autonomous refunds allow a single drift burst to drain the ledger.',
      },
    ],
  },
];

// --- TOPOLOGY LAYOUT TEMPLATES (Collision-free inside 1376x768) ---
// Safe vertical range for node centers: y ∈ [195, 520] (clears top HUD + bottom dock!)
// Safe horizontal range for node centers: x ∈ [145, 1195]
interface LayoutTemplate {
  id: string;
  hasSearchStore: boolean;
  hasCacheSplit: boolean;
  nodes: NodeDef[];
}

function buildLayoutTemplate(index: number, domainFocus: DomainFilter, tier: number): LayoutTemplate {
  // Always keep clean left-to-right column separation >= 230px, vertical >= 150px
  const useFullMesh = tier >= 3 || index % 3 === 2;
  const useCacheSplit =
    useFullMesh || domainFocus === 'S3' || domainFocus === 'S5' || index % 2 === 1;
  const useSearchStore =
    useFullMesh || domainFocus === 'S1' || domainFocus === 'S2' || index % 2 === 0;

  if (useFullMesh) {
    return {
      id: 'mesh-8',
      hasSearchStore: true,
      hasCacheSplit: true,
      nodes: [
        {
          id: 'intake',
          label: 'Intake Router',
          subLabel: 'S1 · INTAKE',
          kind: 'intake',
          x: 145,
          y: 345,
          baseLatencyMs: 110,
          acceptsSocket: true,
          hint: 'Guard Flow Studio ingress against prompt injection shards.',
        },
        {
          id: 'orchestrator',
          label: 'Orchestrator Core',
          subLabel: 'S2/S3 · GRAPH',
          kind: 'orchestrator',
          x: 395,
          y: 345,
          baseLatencyMs: 170,
          acceptsSocket: true,
          hint: 'Graph Workflow coordinator — keep grounding & governance gates healthy.',
        },
        {
          id: 'workerA',
          label: domainFocus === 'S5' ? 'Schema Patcher' : 'Peer Worker A',
          subLabel: domainFocus === 'S5' ? 'S3 · CODE' : 'S3 · A2A',
          kind: 'worker',
          x: 675,
          y: 182,
          baseLatencyMs: 215,
          acceptsSocket: true,
          hint: 'Isolate untrusted worker execution with Isolated Sandbox (gVisor).',
        },
        {
          id: 'workerB',
          label: 'Stateless Worker',
          subLabel: 'S3 · HTTP',
          kind: 'worker',
          x: 675,
          y: 356,
          baseLatencyMs: 240,
          acceptsSocket: true,
          hint: 'Watch for cyclic A2A retry loops and stalling MCP tool edges.',
        },
        {
          id: 'searchStore',
          label: 'Search Store',
          subLabel: 'S1/S3 · GROUND',
          kind: 'searchStore',
          x: 675,
          y: 530,
          baseLatencyMs: 105,
          acceptsSocket: true,
          hint: 'Connect Orchestrator Core → Search Store for grounded RAG citations.',
        },
        {
          id: 'sessionVault',
          label: 'Session Vault',
          subLabel: 'S3 · STATE',
          kind: 'sessionVault',
          x: 940,
          y: 220,
          baseLatencyMs: 100,
          acceptsSocket: false,
          hint: 'Keep decoupled from ephemeral Vector Cache writes.',
        },
        {
          id: 'vectorCache',
          label: 'Vector Cache',
          subLabel: 'S3 · CACHE',
          kind: 'vectorCache',
          x: 940,
          y: 495,
          baseLatencyMs: 90,
          acceptsSocket: true,
          hint: 'Sever any pollution edge flowing into Session Vault.',
        },
        {
          id: 'warehouseDb',
          label: 'Warehouse DB',
          subLabel: 'S5 · DB',
          kind: 'warehouseDb',
          x: 1190,
          y: 345,
          baseLatencyMs: 155,
          acceptsSocket: true,
          hint: 'Install Tool Proxy (S5 · OAUTH) or Human Gate to block unscoped writes.',
        },
      ],
    };
  }

  if (useCacheSplit) {
    return {
      id: 'split-7',
      hasSearchStore: false,
      hasCacheSplit: true,
      nodes: [
        {
          id: 'intake',
          label: 'Intake Router',
          subLabel: 'S1 · INTAKE',
          kind: 'intake',
          x: 155,
          y: 345,
          baseLatencyMs: 115,
          acceptsSocket: true,
          hint: 'Install Prompt Shield (S5 · SHIELD) when injection alerts appear.',
        },
        {
          id: 'orchestrator',
          label: 'Orchestrator Core',
          subLabel: 'S2/S3 · GRAPH',
          kind: 'orchestrator',
          x: 430,
          y: 345,
          baseLatencyMs: 175,
          acceptsSocket: true,
        },
        {
          id: 'workerA',
          label: 'Peer Worker A',
          subLabel: 'S3 · A2A',
          kind: 'worker',
          x: 730,
          y: 182,
          baseLatencyMs: 220,
          acceptsSocket: true,
        },
        {
          id: 'workerB',
          label: 'Stateless Worker',
          subLabel: 'S3 · HTTP',
          kind: 'worker',
          x: 730,
          y: 356,
          baseLatencyMs: 245,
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
          x: 1005,
          y: 515,
          baseLatencyMs: 105,
          acceptsSocket: false,
          hint: 'Keep decoupled from Vector Cache!',
        },
        {
          id: 'warehouseDb',
          label: 'Warehouse DB',
          subLabel: 'S5 · DB',
          kind: 'warehouseDb',
          x: 1170,
          y: 280,
          baseLatencyMs: 165,
          acceptsSocket: true,
          hint: 'Protect outbound writes with Tool Proxy (S5 · OAUTH).',
        },
      ],
    };
  }

  return {
    id: 'grounding-6',
    hasSearchStore: useSearchStore,
    hasCacheSplit: false,
    nodes: [
      {
        id: 'intake',
        label: 'Intake Router',
        subLabel: 'S1 · INTAKE',
        kind: 'intake',
        x: 165,
        y: 345,
        baseLatencyMs: 120,
        acceptsSocket: true,
        hint: 'Flow Studio voice & webhook intake router.',
      },
      {
        id: 'orchestrator',
        label: 'Orchestrator Core',
        subLabel: 'S2/S3 · GRAPH',
        kind: 'orchestrator',
        x: 465,
        y: 345,
        baseLatencyMs: 185,
        acceptsSocket: true,
        hint: 'Wire Orchestrator Core → Search Store to ground responses.',
      },
      {
        id: 'workerA',
        label: 'Peer Worker A',
        subLabel: 'S3 · A2A',
        kind: 'worker',
        x: 795,
        y: 185,
        baseLatencyMs: 225,
        acceptsSocket: true,
      },
      {
        id: 'workerB',
        label: 'Stateless Worker',
        subLabel: 'S3 · HTTP',
        kind: 'worker',
        x: 795,
        y: 358,
        baseLatencyMs: 250,
        acceptsSocket: true,
      },
      {
        id: 'searchStore',
        label: 'Search Store',
        subLabel: 'S1/S3 · GROUND',
        kind: 'searchStore',
        x: 795,
        y: 530,
        baseLatencyMs: 115,
        acceptsSocket: true,
        hint: 'Connect Orchestrator Core → Search Store for grounded citations.',
      },
      {
        id: 'warehouseDb',
        label: 'Warehouse DB',
        subLabel: 'S5 · DB',
        kind: 'warehouseDb',
        x: 1145,
        y: 345,
        baseLatencyMs: 165,
        acceptsSocket: true,
        hint: 'Install Tool Proxy (S5 · OAUTH) to scope writes safely.',
      },
    ],
  };
}

// --- MAIN DETERMINISTIC GENERATOR ---
export function generateProceduralScenario(
  options: GeneratorOptions = {},
): ScenarioDef {
  const seed = normalizeSeed(options.seed);
  const domainFocus: DomainFilter = options.domainFocus ?? 'ALL';
  const tier = Math.max(1, Math.floor(options.tier ?? 1));
  const digest = computeDigest(seed, domainFocus, tier);
  const rng = mulberry32(fnv1a32(`${seed}|${domainFocus}|T${tier}`));

  const targetDomains: DomainCode[] =
    domainFocus === 'ALL'
      ? ALL_DOMAINS
      : [
          domainFocus,
          ...shuffleWithRng(
            rng,
            ALL_DOMAINS.filter((d) => d !== domainFocus),
          ).slice(0, 2),
        ];

  const primaryDomain: DomainCode =
    domainFocus === 'ALL' ? pickOne(rng, ALL_DOMAINS) : domainFocus;

  const adj = pickOne(rng, TITLE_ADJECTIVES[domainFocus]);
  const noun = pickOne(rng, TITLE_NOUNS[domainFocus]);
  const codename = `OP-${pickOne(rng, CODENAMES)}-${String((fnv1a32(digest) % 90) + 10)}`;
  const title = `${adj} ${noun}`;

  // Cognitive routing metrics
  const polysemyScore = Number((0.42 + rng() * 0.48).toFixed(2));
  const culturalIdiomWeight = Number((0.18 + rng() * 0.62).toFixed(2));
  const toneFragility = Number(
    (
      tier === 1
        ? 0.28 + rng() * 0.28 // mixes direct board & diff audit on Tier 1
        : 0.48 + Math.min(0.42, (tier - 1) * 0.08 + rng() * 0.16)
    ).toFixed(2),
  );
  const causalDepth = Math.min(5, Math.max(2, tier + (rng() > 0.5 ? 1 : 0)));

  // 1. Semantic Vise Probes (drawn without repetition, options shuffled deterministically)
  const matchingProbes = PROBE_BANK.filter((p) => targetDomains.includes(p.domainCode));
  const fallbackProbes = PROBE_BANK.filter((p) => !targetDomains.includes(p.domainCode));
  const probePool = [
    ...shuffleWithRng(rng, matchingProbes),
    ...shuffleWithRng(rng, fallbackProbes),
  ];
  const probeCount = tier >= 3 ? 2 : 1;
  const semanticProbes: SemanticProbe[] = probePool
    .slice(0, probeCount)
    .map((p, i) => ({
      id: `${digest}-p${i + 1}`,
      domain: p.domain,
      term: p.term,
      contextA: p.contextA,
      contextB: p.contextB,
      question: p.question,
      options: shuffleWithRng(rng, p.options).map((o, oi) => ({
        ...o,
        id: String.fromCharCode(97 + oi),
      })),
      resolutionNote: p.resolutionNote,
    }));

  // 2. Forensic Diff Audit (always built cleanly; engaged whenever toneFragility > 0.40)
  const defectCount = tier >= 2 ? 3 : 2;
  const matchingDefects = DIFF_DEFECT_BANK.filter((d) =>
    targetDomains.includes(d.domainCode),
  );
  const otherDefects = DIFF_DEFECT_BANK.filter(
    (d) => !targetDomains.includes(d.domainCode),
  );
  const chosenDefects = [
    ...shuffleWithRng(rng, matchingDefects),
    ...shuffleWithRng(rng, otherDefects),
  ].slice(0, defectCount);
  const chosenContext = shuffleWithRng(rng, DIFF_CONTEXT_LINES).slice(0, 5);
  const diffLines: DiffLine[] = [];
  let lineNo = 10 + Math.floor(rng() * 18);
  for (let i = 0; i < Math.max(chosenContext.length, chosenDefects.length); i++) {
    if (i < chosenContext.length) {
      diffLines.push({
        id: `${digest}-dc${i}`,
        lineNo: lineNo++,
        code: chosenContext[i],
        kind: 'context',
        isBug: false,
      });
    }
    if (i < chosenDefects.length) {
      const def = chosenDefects[i];
      diffLines.push({
        id: `${digest}-dd${i}`,
        lineNo: lineNo++,
        code: def.code,
        kind: 'added',
        isBug: true,
        severity: def.severity,
        primitiveTag: def.primitiveTag,
        explanation: def.explanation,
      });
    }
  }

  // 3. Governance Tradeoff
  const matchingTradeoffs = TRADEOFF_BANK.filter((t) =>
    targetDomains.includes(t.domainCode),
  );
  const baseTradeoff =
    matchingTradeoffs.length > 0
      ? pickOne(rng, matchingTradeoffs)
      : pickOne(rng, TRADEOFF_BANK);
  const tierScoreMult = 1 + Math.min(tier - 1, 8) * 0.12;
  const tradeoff: TradeoffCard = {
    id: `${digest}-tr`,
    domain: baseTradeoff.domain,
    title: baseTradeoff.title,
    prompt: baseTradeoff.prompt,
    options: shuffleWithRng(rng, baseTradeoff.options).map((o) => ({
      ...o,
      scoreBonus: Math.round(o.scoreBonus * tierScoreMult),
    })),
  };

  // 4. Live Faultline Board Topology (Guaranteed Solvable by Construction!)
  const layoutIdx = fnv1a32(seed) % 6;
  const layout = buildLayoutTemplate(layoutIdx, domainFocus, tier);
  const hasSearchStore = layout.hasSearchStore;
  const hasCacheSplit = layout.hasCacheSplit;

  // Determine compound fault flags scaled by tier + domain focus
  const injectPromptRisk =
    tier >= 2 || domainFocus === 'S5' || domainFocus === 'S1' || rng() > 0.35;
  const injectStallEdge =
    tier >= 2 || domainFocus === 'S4' || domainFocus === 'S3' || rng() > 0.45;
  const requireSandboxOnWorker =
    tier >= 3 || (tier >= 2 && (domainFocus === 'S5' || domainFocus === 'S3'));
  const requireFinopsOrEval =
    tier >= 3 || domainFocus === 'S4' || (tier >= 2 && rng() > 0.55);
  const requireHumanGateOnDbOrCore =
    tier >= 4 || (tier >= 3 && domainFocus === 'S5');
  const requiresGroundingEdge = hasSearchStore;

  const stallMs = 2200 + Math.min(tier, 8) * 90 + Math.floor(rng() * 140);
  const retryMult = Number((2.2 + Math.min(tier, 6) * 0.16 + rng() * 0.25).toFixed(1));
  const edgeLatencyBonus = Math.min(tier - 1, 6) * 8;
  const edgeBurnBonus = Math.min(tier - 1, 8) * 6;

  // Core healthy DAG backbone (always connects intake -> orchestrator -> workers -> warehouseDb)
  const edges: EdgeDef[] = [
    {
      id: `eg-${digest}-in-orch`,
      from: 'intake',
      to: 'orchestrator',
      latencyMs: 80 + edgeLatencyBonus,
      retryMult: 1,
      tokenBurn: 20 + edgeBurnBonus,
      isInjectionPath: injectPromptRisk,
      active: true,
      label: injectPromptRisk ? 'INJECTION RISK' : undefined,
    },
    {
      id: `eg-${digest}-orch-wa`,
      from: 'orchestrator',
      to: 'workerA',
      latencyMs: 95 + edgeLatencyBonus,
      retryMult: 1,
      tokenBurn: 24 + edgeBurnBonus,
      active: true,
    },
    {
      id: `eg-${digest}-orch-wb`,
      from: 'orchestrator',
      to: 'workerB',
      latencyMs: 105 + edgeLatencyBonus,
      retryMult: 1,
      tokenBurn: 26 + edgeBurnBonus,
      active: true,
    },
    {
      id: `eg-${digest}-wa-db`,
      from: 'workerA',
      to: 'warehouseDb',
      latencyMs: 110 + edgeLatencyBonus,
      retryMult: 1,
      tokenBurn: 26 + edgeBurnBonus,
      active: true,
    },
    {
      id: `eg-${digest}-wb-db`,
      from: 'workerB',
      to: 'warehouseDb',
      latencyMs: 115 + edgeLatencyBonus,
      retryMult: 1,
      tokenBurn: 28 + edgeBurnBonus,
      isUnscopedWrite: true,
      active: true,
      label: 'UNSCOPED DB',
    },
    // Compound failure: cyclic A2A retry loop (player severs!)
    {
      id: `eg-${digest}-wb-wa`,
      from: 'workerB',
      to: 'workerA',
      latencyMs: 380 + edgeLatencyBonus * 2,
      retryMult,
      tokenBurn: 120 + edgeBurnBonus * 2,
      isRetryLoop: true,
      active: true,
      label: `RETRY ${retryMult}x`,
    },
  ];

  // Forward A2A edge on higher tiers (safe when retry back-edge is severed!)
  if (tier >= 2) {
    edges.push({
      id: `eg-${digest}-wa-wb`,
      from: 'workerA',
      to: 'workerB',
      latencyMs: 100,
      retryMult: 1.2,
      tokenBurn: 28,
      active: true,
    });
  }

  // Compound failure: stalling 2,200ms+ tool edge on parallel route (safe to sever!)
  if (injectStallEdge) {
    edges.push({
      id: `eg-${digest}-stall`,
      from: 'orchestrator',
      to: 'warehouseDb',
      latencyMs: stallMs,
      retryMult: 1.3,
      tokenBurn: 85 + edgeBurnBonus,
      isStallEdge: true,
      active: true,
      label: `STALL ${stallMs}ms`,
    });
  }

  // Grounding store link: either missing (player wires!) on lower/mid tiers or present to reinforce
  const groundingInitiallyWired = tier >= 4;
  if (hasSearchStore && groundingInitiallyWired) {
    edges.push({
      id: `eg-${digest}-orch-ss`,
      from: 'orchestrator',
      to: 'searchStore',
      latencyMs: 80,
      retryMult: 1,
      tokenBurn: 18,
      active: true,
      label: 'GROUNDED',
    });
  }

  // Cache pollution edge: player severs vectorCache -> sessionVault
  if (hasCacheSplit) {
    edges.push({
      id: `eg-${digest}-orch-vc`,
      from: 'orchestrator',
      to: 'vectorCache',
      latencyMs: 75,
      retryMult: 1,
      tokenBurn: 18,
      active: true,
    });
    edges.push({
      id: `eg-${digest}-vc-sv`,
      from: 'vectorCache',
      to: 'sessionVault',
      latencyMs: 360 + edgeLatencyBonus,
      retryMult: 1.9,
      tokenBurn: 95 + edgeBurnBonus,
      isCachePollution: true,
      active: true,
      label: 'CACHE LEAK',
    });
    if (hasSearchStore) {
      edges.push({
        id: `eg-${digest}-ss-vc`,
        from: 'searchStore',
        to: 'vectorCache',
        latencyMs: 75,
        retryMult: 1,
        tokenBurn: 16,
        active: true,
      });
    }
  }

  // Always offer all needed modules (plus decoys for meaningful choice)
  const availableModules: ModuleType[] = [
    'prompt_shield',
    'tool_proxy',
    ...(requireSandboxOnWorker || tier >= 2 ? (['isolated_sandbox'] as ModuleType[]) : []),
    'eval_gate',
    ...(requireHumanGateOnDbOrCore || tier >= 2 ? (['human_gate'] as ModuleType[]) : []),
    'finops_tap',
  ];

  // Construct Golden Path fix plan FIRST
  const goldenEdges: EdgeDef[] = edges.map((e) => ({
    ...e,
    active: !(e.isRetryLoop || e.isCachePollution || e.isStallEdge),
  }));
  if (requiresGroundingEdge && !groundingInitiallyWired) {
    goldenEdges.push({
      id: `eg-${digest}-golden-ground`,
      from: 'orchestrator',
      to: 'searchStore',
      latencyMs: 85,
      retryMult: 1,
      tokenBurn: 20,
      active: true,
      label: 'GROUNDED',
    });
  }

  const goldenInstalled: Record<string, ModuleType | undefined> = {
    warehouseDb: 'tool_proxy',
  };
  if (injectPromptRisk) goldenInstalled['intake'] = 'prompt_shield';
  if (requireSandboxOnWorker) goldenInstalled['workerA'] = 'isolated_sandbox';
  if (requireHumanGateOnDbOrCore) goldenInstalled['orchestrator'] = 'human_gate';

  // Ensure FinOps / Eval Gate balances latency & saturation on Tier 3+ or when needed
  const latencyCap = getConfig('p99LimitMs') as number;
  const ticksPerWave = getConfig('ticksPerWave') as number;

  if (requireFinopsOrEval) {
    if (!goldenInstalled['orchestrator']) {
      goldenInstalled['orchestrator'] = 'eval_gate';
    } else if (hasSearchStore && !goldenInstalled['searchStore']) {
      goldenInstalled['searchStore'] = 'eval_gate';
    } else if (!goldenInstalled['workerB']) {
      goldenInstalled['workerB'] = 'finops_tap';
    }
  }

  const computeGoldenCost = (inst: Record<string, ModuleType | undefined>) =>
    Object.values(inst).reduce(
      (sum, m) => sum + (m ? MODULE_CATALOG[m].cost : 0),
      0,
    );

  // Build draft scenario to verify solvability via exact evaluateTopology()
  const subtitleParts: string[] = ['Retry loop'];
  if (injectStallEdge) subtitleParts.push(`${stallMs}ms stall`);
  if (injectPromptRisk) subtitleParts.push('injection');
  if (hasCacheSplit) subtitleParts.push('cache leak');
  if (requireSandboxOnWorker) subtitleParts.push('shared runtime');

  const draftScenario: ScenarioDef = {
    index: tier,
    digest,
    title,
    subtitle: subtitleParts.join(' · '),
    domains:
      domainFocus === 'ALL'
        ? targetDomains.slice(0, 3).join(' · ')
        : `${primaryDomain} · Tier ${tier}`,
    polysemyScore,
    culturalIdiomWeight,
    toneFragility,
    causalDepth,
    budgetKey: 'scenario3Budget',
    creditBudget: 999,
    startingTokenPool: 1600,
    availableModules,
    semanticProbes,
    diffTitle: `Forensic Diff Audit — ${codename} (${primaryDomain})`,
    diffSubtitle: `Tier ${tier} · Tone Fragility ${toneFragility.toFixed(2)}. Pinpoint all ${defectCount} boundary defects.`,
    diffLines,
    nodes: layout.nodes,
    edges,
    requiresGroundingEdge,
    groundingFrom: hasSearchStore ? 'orchestrator' : undefined,
    groundingTo: hasSearchStore ? 'searchStore' : undefined,
    requireSplitCache: hasCacheSplit,
    requireSandboxOnWorker,
    requireHumanGateOnDbOrCore,
    requireFinopsOrEval,
    tradeoff,
    goldenHint: '',
    isGenerated: true,
    seed,
    tier,
    codename,
    domainFocus,
  };

  // Validate Golden Path and automatically tighten/heal latency or saturation if needed
  let check = evaluateTopology(draftScenario, goldenEdges, goldenInstalled, 999, false);
  if (check.p99Ms >= latencyCap || check.saturationPct >= 85) {
    if (!goldenInstalled['searchStore'] && hasSearchStore) {
      goldenInstalled['searchStore'] = 'eval_gate';
    } else if (!goldenInstalled['workerB']) {
      goldenInstalled['workerB'] = 'eval_gate';
    }
    check = evaluateTopology(draftScenario, goldenEdges, goldenInstalled, 999, false);
  }
  if (check.saturationPct >= 85 || check.p99Ms >= latencyCap) {
    if (!goldenInstalled['vectorCache'] && hasCacheSplit) {
      goldenInstalled['vectorCache'] = 'finops_tap';
    } else if (!goldenInstalled['workerA']) {
      goldenInstalled['workerA'] = 'finops_tap';
    }
    check = evaluateTopology(draftScenario, goldenEdges, goldenInstalled, 999, false);
  }

  // Final hard safety: ensure base node latency can NEVER block a valid solution at extreme tiers
  if (check.p99Ms >= latencyCap) {
    const excess = check.p99Ms - (latencyCap - 180);
    const workerNode = draftScenario.nodes.find((n) => n.id === 'workerB');
    if (workerNode) {
      workerNode.baseLatencyMs = Math.max(90, workerNode.baseLatencyMs - excess);
    }
    check = evaluateTopology(draftScenario, goldenEdges, goldenInstalled, 999, false);
  }

  const goldenMinCost = computeGoldenCost(goldenInstalled);
  const slack =
    tier === 1 ? 85 : tier === 2 ? 65 : tier === 3 ? 50 : tier === 4 ? 40 : 30;
  const creditBudget = Math.ceil((goldenMinCost + slack) / 5) * 5;
  const startingTokenPool = Math.max(
    950,
    Math.ceil((check.tokenBurnPerTick * ticksPerWave * 1.48) / 10) * 10 + 120,
  );

  // Build crisp, truthful hint directly from the verified Golden Path
  const cutSteps: string[] = ['Peer Worker B → Peer Worker A retry loop'];
  if (injectStallEdge) cutSteps.push(`Orchestrator Core → Warehouse DB ${stallMs}ms stall`);
  if (hasCacheSplit) cutSteps.push('Vector Cache → Session Vault leak');

  const wireSteps =
    requiresGroundingEdge && !groundingInitiallyWired
      ? ['Wire Orchestrator Core → Search Store.']
      : [];

  const installSteps = Object.entries(goldenInstalled)
    .filter(([, m]) => Boolean(m))
    .map(([nodeId, m]) => {
      const nodeLabel =
        layout.nodes.find((n) => n.id === nodeId)?.label ?? nodeId;
      return `${MODULE_CATALOG[m!].label} (${nodeLabel})`;
    });

  const goldenHint = `Cut ${cutSteps.join(', ')}. ${wireSteps.join(' ')} Install ${installSteps.join(', ')}.`;

  draftScenario.creditBudget = creditBudget;
  draftScenario.startingTokenPool = startingTokenPool;
  draftScenario.goldenMinCost = goldenMinCost;
  draftScenario.goldenHint = goldenHint;
  draftScenario.goldenFixSummary = `Min Cost ${goldenMinCost} CR · Budget ${creditBudget} CR · Golden p99 ${check.p99Ms}ms`;

  return draftScenario;
}

export function validateScenarioSolvability(
  scenario: ScenarioDef,
): GeneratedValidationResult {
  const budget = scenario.creditBudget ?? (getConfig(scenario.budgetKey) as number);
  const latencyCap = getConfig('p99LimitMs') as number;
  const ticksPerWave = getConfig('ticksPerWave') as number;

  const fixedEdges: EdgeDef[] = scenario.edges.map((e) => ({
    ...e,
    active: !(e.isRetryLoop || e.isCachePollution || e.isStallEdge),
  }));
  if (
    scenario.requiresGroundingEdge &&
    scenario.groundingFrom &&
    scenario.groundingTo &&
    !fixedEdges.some(
      (e) =>
        e.active &&
        e.from === scenario.groundingFrom &&
        e.to === scenario.groundingTo,
    )
  ) {
    fixedEdges.push({
      id: `val-ground-${scenario.digest}`,
      from: scenario.groundingFrom,
      to: scenario.groundingTo,
      latencyMs: 85,
      retryMult: 1,
      tokenBurn: 20,
      active: true,
    });
  }

  const fixedInstalled: Record<string, ModuleType | undefined> = {
    warehouseDb: 'tool_proxy',
  };
  if (fixedEdges.some((e) => e.active && e.isInjectionPath)) {
    fixedInstalled['intake'] = 'prompt_shield';
  }
  if (scenario.requireSandboxOnWorker) {
    fixedInstalled['workerA'] = 'isolated_sandbox';
  }
  if (scenario.requireHumanGateOnDbOrCore) {
    fixedInstalled['orchestrator'] = 'human_gate';
  }
  if (scenario.requireFinopsOrEval) {
    if (!fixedInstalled['orchestrator']) fixedInstalled['orchestrator'] = 'eval_gate';
    else if (scenario.nodes.some((n) => n.id === 'searchStore')) {
      fixedInstalled['searchStore'] = 'eval_gate';
    } else {
      fixedInstalled['workerB'] = 'finops_tap';
    }
  }

  const fc = evaluateTopology(scenario, fixedEdges, fixedInstalled, budget, false);
  const remainingTokens = scenario.startingTokenPool - fc.tokenBurnPerTick * ticksPerWave;
  const valid =
    !fc.breachReason &&
    fc.p99Ms < latencyCap &&
    fc.saturationPct < 85 &&
    fc.spentCredits <= budget &&
    remainingTokens > 0;

  return {
    valid,
    p99Ms: fc.p99Ms,
    saturationPct: fc.saturationPct,
    remainingTokens,
    goldenMinCost: fc.spentCredits,
    budget,
    breachReason: fc.breachReason,
  };
}
