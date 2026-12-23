import {getConfig} from './constants';
import {
  EdgeDef,
  MODULE_CATALOG,
  ModuleType,
  NodeDef,
  ScenarioDef,
} from './gameData';

export interface TelemetryForecast {
  p99Ms: number;
  saturationPct: number;
  tokenBurnPerTick: number;
  spentCredits: number;
  remainingCredits: number;
  hasRetryLoop: boolean;
  retryEdgeIds: string[];
  hasStallEdge: boolean;
  stallEdgeIds: string[];
  hasUnscopedDbWrite: boolean;
  hasUnmitigatedInjection: boolean;
  hasCachePollution: boolean;
  missingGrounding: boolean;
  missingSandbox: boolean;
  missingHumanGate: boolean;
  missingFinopsOrEval: boolean;
  disconnectedDb: boolean;
  breachReason: string | null;
  breachNodeId: string | null;
  replayEdgeIds: string[];
  warnings: string[];
  isGoldenReady: boolean;
}

export interface BezierCurve {
  x0: number;
  y0: number;
  cx1: number;
  cy1: number;
  cx2: number;
  cy2: number;
  x1: number;
  y1: number;
}

export interface LabelRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface EdgeLabelLayout {
  edgeId: string;
  x: number;
  y: number;
  anchorX: number;
  anchorY: number;
  w: number;
  h: number;
  shifted: boolean;
  compactText: string;
  detailText: string;
  isFault: boolean;
}

export interface DeltaPreview {
  p99Delta: number;
  satDelta: number;
  loopDelta: number;
  breachDelta: number;
  netCost: number;
  affordable: boolean;
  positive: boolean;
  warning: boolean;
  badges: string[];
}

export interface FaultChecklistItem {
  id: string;
  label: string;
  shortLabel: string;
  count: number;
  severity: 'critical' | 'warn' | 'ok';
  targetNodeId?: string;
}

export function getNodeBox(kind: NodeDef['kind']): {w: number; h: number} {
  switch (kind) {
    case 'intake':
      return {
        w: getConfig('assetNodeIntakeWidth') as number,
        h: getConfig('assetNodeIntakeHeight') as number,
      };
    case 'orchestrator':
      return {
        w: getConfig('assetNodeOrchestratorWidth') as number,
        h: getConfig('assetNodeOrchestratorHeight') as number,
      };
    case 'worker':
      return {
        w: getConfig('assetNodeWorkerWidth') as number,
        h: getConfig('assetNodeWorkerHeight') as number,
      };
    case 'sessionVault':
      return {
        w: getConfig('assetNodeVaultWidth') as number,
        h: getConfig('assetNodeVaultHeight') as number,
      };
    case 'vectorCache':
      return {
        w: getConfig('assetNodeVectorCacheWidth') as number,
        h: getConfig('assetNodeVectorCacheHeight') as number,
      };
    case 'warehouseDb':
      return {
        w: getConfig('assetNodeWarehouseDbWidth') as number,
        h: getConfig('assetNodeWarehouseDbHeight') as number,
      };
    case 'searchStore':
      return {
        w: getConfig('assetNodeSearchStoreWidth') as number,
        h: getConfig('assetNodeSearchStoreHeight') as number,
      };
  }
}

export function getNodePlateRect(node: NodeDef): LabelRect {
  const {w, h} = getNodeBox(node.kind);
  const plateW = Math.max(150, w + 56);
  const plateH = h + 52;
  return {
    x: node.x - plateW / 2,
    y: node.y - h * 0.56,
    w: plateW,
    h: plateH,
  };
}

export function getPortPos(
  node: NodeDef,
  side: 'in' | 'out',
): {x: number; y: number} {
  const {w} = getNodeBox(node.kind);
  return {
    x: node.x + (side === 'out' ? w * 0.52 : -w * 0.52),
    y: node.y,
  };
}

export function buildEdgeCurve(
  from: NodeDef,
  to: NodeDef,
  edge?: Pick<EdgeDef, 'isStallEdge'>,
): BezierCurve {
  const isBackEdge = to.x < from.x - 10;
  const isSameCol = Math.abs(to.x - from.x) <= 45;

  if (isSameCol) {
    // Generous left/right arc so forward & back loops and their labels NEVER collide with sibling nameplates
    const goingDown = to.y > from.y;
    const offset = goingDown ? -104 : 112;
    const p0 = {
      x: from.x + (goingDown ? -28 : 28),
      y: from.y + (goingDown ? 30 : -30),
    };
    const p1 = {
      x: to.x + (goingDown ? -28 : 28),
      y: to.y + (goingDown ? -32 : 30),
    };
    return {
      x0: p0.x,
      y0: p0.y,
      cx1: p0.x + offset,
      cy1: p0.y + (p1.y - p0.y) * 0.25,
      cx2: p1.x + offset,
      cy2: p0.y + (p1.y - p0.y) * 0.75,
      x1: p1.x,
      y1: p1.y,
    };
  }

  if (isBackEdge) {
    const p0 = getPortPos(from, 'in');
    const p1 = getPortPos(to, 'out');
    return {
      x0: p0.x,
      y0: p0.y,
      cx1: p0.x - 45,
      cy1: p0.y - 98,
      cx2: p1.x + 45,
      cy2: p1.y - 98,
      x1: p1.x,
      y1: p1.y,
    };
  }

  // Long stall/bypass edges arch cleanly over the top lane so they never hide behind middle nodes
  if (edge?.isStallEdge && to.x - from.x > 460) {
    const p0 = {x: from.x + 10, y: from.y - 52};
    const p1 = {x: to.x - 14, y: to.y - 46};
    return {
      x0: p0.x,
      y0: p0.y,
      cx1: p0.x + (p1.x - p0.x) * 0.25,
      cy1: 92,
      cx2: p0.x + (p1.x - p0.x) * 0.75,
      cy2: 92,
      x1: p1.x,
      y1: p1.y,
    };
  }

  const p0 = getPortPos(from, 'out');
  const p1 = getPortPos(to, 'in');
  const dx = Math.max(85, Math.abs(p1.x - p0.x) * 0.5);
  return {
    x0: p0.x,
    y0: p0.y,
    cx1: p0.x + dx,
    cy1: p0.y,
    cx2: p1.x - dx,
    cy2: p1.y,
    x1: p1.x,
    y1: p1.y,
  };
}

export function evalBezier(
  c: BezierCurve,
  t: number,
): {x: number; y: number} {
  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  const uuu = uu * u;
  const ttt = tt * t;
  return {
    x: uuu * c.x0 + 3 * uu * t * c.cx1 + 3 * u * tt * c.cx2 + ttt * c.x1,
    y: uuu * c.y0 + 3 * uu * t * c.cy1 + 3 * u * tt * c.cy2 + ttt * c.y1,
  };
}

export function evalBezierTangent(
  c: BezierCurve,
  t: number,
): {dx: number; dy: number} {
  const u = 1 - t;
  const dx =
    3 * u * u * (c.cx1 - c.x0) +
    6 * u * t * (c.cx2 - c.cx1) +
    3 * t * t * (c.x1 - c.cx2);
  const dy =
    3 * u * u * (c.cy1 - c.y0) +
    6 * u * t * (c.cy2 - c.cy1) +
    3 * t * t * (c.y1 - c.cy2);
  return {dx, dy};
}

export function evalBezierNormal(
  c: BezierCurve,
  t: number,
): {nx: number; ny: number} {
  const {dx, dy} = evalBezierTangent(c, t);
  const len = Math.hypot(dx, dy) || 1;
  return {nx: -dy / len, ny: dx / len};
}

export function distanceToBezier(
  c: BezierCurve,
  px: number,
  py: number,
  samples = 24,
): number {
  let minD = Infinity;
  for (let i = 0; i <= samples; i++) {
    const pt = evalBezier(c, i / samples);
    const d = Math.hypot(pt.x - px, pt.y - py);
    if (d < minD) minD = d;
  }
  return minD;
}

function rectsOverlap(a: LabelRect, b: LabelRect, pad = 6): boolean {
  return (
    a.x - pad < b.x + b.w &&
    a.x + a.w + pad > b.x &&
    a.y - pad < b.y + b.h &&
    a.y + a.h + pad > b.y
  );
}

/**
 * Formats crisp compact edge badge text (for resting board) and detailed hover metrics.
 */
export function getEdgeLabelText(edge: EdgeDef): {
  compactText: string;
  detailText: string;
  isFault: boolean;
} {
  const isFault = isEdgeFaulty(edge) || Boolean(edge.isInjectionPath || edge.isUnscopedWrite);
  let compact = edge.label ?? '';
  if (edge.isRetryLoop) {
    compact = `LOOP ${edge.retryMult}×`;
  } else if (edge.isStallEdge || edge.latencyMs >= 2000) {
    compact = `STALL ${(edge.latencyMs / 1000).toFixed(1)}s`;
  } else if (edge.isCachePollution) {
    compact = 'STATE LEAK';
  } else if (edge.isInjectionPath) {
    compact = 'INJECTION';
  } else if (edge.isUnscopedWrite) {
    compact = 'RAW WRITE';
  } else if (edge.label) {
    compact = edge.label.toUpperCase();
  }
  const detail = `${edge.latencyMs}ms · ${edge.tokenBurn} tok${edge.retryMult > 1 ? ` · ${edge.retryMult}×` : ''}`;
  return {compactText: compact, detailText: detail, isFault};
}

/**
 * Computes collision-aware label pill positions along Bézier normals with node nameplate
 * & label-to-label repulsion so edge badges NEVER cover Peer Worker A/B or each other.
 */
export function computeEdgeLabelLayouts(
  scenario: ScenarioDef,
  edges: EdgeDef[],
  forecast: TelemetryForecast,
  measureWidth: (text: string) => number,
  hoveredEdgeId: string | null,
  cutMode: boolean,
): Record<string, EdgeLabelLayout> {
  const layouts: Record<string, EdgeLabelLayout> = {};
  const nodeObstacles: LabelRect[] = scenario.nodes.map((n) => getNodePlateRect(n));
  const placedRects: LabelRect[] = [];

  // Process faulty & hovered edges FIRST so they always win the cleanest visual spot
  const candidates = edges
    .filter((e) => e.active)
    .map((e) => {
      const {compactText, detailText, isFault} = getEdgeLabelText(e);
      const isHovered = e.id === hoveredEdgeId;
      const isStorm = forecast.retryEdgeIds.includes(e.id);
      const isStall = forecast.stallEdgeIds.includes(e.id);
      const isInj = Boolean(e.isInjectionPath && forecast.hasUnmitigatedInjection);
      const isLeak = Boolean(e.isCachePollution && forecast.hasCachePollution);
      const isUnscoped = Boolean(e.isUnscopedWrite && forecast.hasUnscopedDbWrite);
      const isPriority =
        isHovered || isStorm || isStall || isInj || isLeak || isUnscoped;
      const show = Boolean(compactText) || isHovered || (cutMode && isFault);
      return {
        edge: e,
        compactText,
        detailText,
        isFault: isFault || isStorm || isStall,
        isHovered,
        isPriority,
        show,
      };
    })
    .filter((c) => c.show)
    .sort((a, b) => {
      if (a.isHovered !== b.isHovered) return a.isHovered ? -1 : 1;
      if (a.isPriority !== b.isPriority) return a.isPriority ? -1 : 1;
      return 0;
    });

  for (const item of candidates) {
    const {edge, compactText, detailText, isFault, isHovered} = item;
    const from = scenario.nodes.find((n) => n.id === edge.from);
    const to = scenario.nodes.find((n) => n.id === edge.to);
    if (!from || !to) continue;

    const curve = buildEdgeCurve(from, to, edge);
    const isSameCol = Math.abs(to.x - from.x) <= 45;
    const isLongStall = Boolean(edge.isStallEdge && to.x - from.x > 460);

    // Choose initial parametric anchor along the cleanest open stretch of the cable
    const t = isSameCol ? 0.5 : isLongStall ? 0.5 : 0.48;
    const anchor = evalBezier(curve, t);
    const normal = evalBezierNormal(curve, t);

    const displayLabel = isHovered
      ? compactText || `${edge.latencyMs}ms`
      : compactText;
    const w = Math.max(58, measureWidth(displayLabel) + 18);
    const h = 21;

    // Default perpendicular offset away from the curve body so pill never sits squarely on the packets
    let initOffsetX = 0;
    let initOffsetY = 0;
    if (isSameCol) {
      const goingDown = to.y > from.y;
      initOffsetX = goingDown ? -w * 0.52 - 14 : w * 0.52 + 14;
      initOffsetY = goingDown ? 4 : -4;
    } else if (isLongStall) {
      initOffsetY = -16;
    } else if (edge.to === 'warehouseDb' && edge.isUnscopedWrite) {
      initOffsetY = 22;
    } else if (edge.isInjectionPath) {
      initOffsetY = -24;
    } else if (edge.isCachePollution) {
      initOffsetY = 26;
    } else if (edge.label === 'GROUNDED') {
      initOffsetY = 22;
    } else {
      initOffsetX = normal.nx * 18;
      initOffsetY = normal.ny * 18;
    }

    let cx = anchor.x + initOffsetX;
    let cy = anchor.y + initOffsetY;

    // Iterative repulsion against node sprite/nameplate boxes AND already-placed edge pills
    for (let iter = 0; iter < 14; iter++) {
      let pushX = 0;
      let pushY = 0;
      const myRect: LabelRect = {x: cx - w / 2, y: cy - h / 2, w, h};

      for (const obs of nodeObstacles) {
        if (!rectsOverlap(myRect, obs, 5)) continue;
        const obsCx = obs.x + obs.w / 2;
        const obsCy = obs.y + obs.h / 2;
        const overlapX = (w + obs.w) / 2 + 6 - Math.abs(cx - obsCx);
        const overlapY = (h + obs.h) / 2 + 6 - Math.abs(cy - obsCy);
        if (isSameCol || overlapX < overlapY) {
          pushX += (cx >= obsCx ? 1 : -1) * Math.max(8, overlapX * 0.72);
        } else {
          pushY += (cy >= obsCy ? 1 : -1) * Math.max(8, overlapY * 0.72);
        }
      }

      for (const other of placedRects) {
        if (!rectsOverlap(myRect, other, 5)) continue;
        const oCx = other.x + other.w / 2;
        const oCy = other.y + other.h / 2;
        const dx = cx - oCx;
        const dy = cy - oCy;
        const overlapY = (h + other.h) / 2 + 6 - Math.abs(dy);
        pushY += (dy >= 0 ? 1 : -1) * Math.max(10, overlapY * 0.8);
        if (Math.abs(dx) < 20) pushX += (dx >= 0 ? 1 : -1) * 4;
      }

      if (Math.abs(pushX) < 0.5 && Math.abs(pushY) < 0.5) break;
      cx += pushX;
      cy += pushY;

      // Keep strictly inside safe visual playfield bounds (clears top strip & bottom dock)
      cx = Math.max(w / 2 + 16, Math.min(1376 - w / 2 - 16, cx));
      cy = Math.max(108, Math.min(622, cy));
    }

    const finalRect: LabelRect = {x: cx - w / 2, y: cy - h / 2, w, h};
    placedRects.push(finalRect);
    const shifted = Math.hypot(cx - anchor.x, cy - anchor.y) > 22;

    layouts[edge.id] = {
      edgeId: edge.id,
      x: cx,
      y: cy,
      anchorX: anchor.x,
      anchorY: anchor.y,
      w,
      h,
      shifted,
      compactText: displayLabel,
      detailText,
      isFault,
    };
  }

  return layouts;
}

export interface TopologyHealth {
  issueCount: number;
  breachCount: number;
  readiness: number; // 0..1 fraction toward Golden Path
}

export function isEdgeFaulty(edge: EdgeDef): boolean {
  return Boolean(
    edge.isRetryLoop ||
      edge.isStallEdge ||
      edge.isCachePollution ||
      edge.latencyMs >= 2000,
  );
}

export function computeTopologyHealth(
  fc: TelemetryForecast,
  latencyCap: number,
): TopologyHealth {
  const breachFlags = [
    fc.hasUnscopedDbWrite,
    fc.hasUnmitigatedInjection,
    fc.missingSandbox,
    fc.missingHumanGate,
    fc.disconnectedDb,
  ];
  const issueFlags = [
    ...breachFlags,
    fc.hasRetryLoop,
    fc.hasStallEdge,
    fc.hasCachePollution,
    fc.missingGrounding,
    fc.missingFinopsOrEval,
    fc.p99Ms > latencyCap,
    fc.saturationPct >= 95,
  ];
  const breachCount = breachFlags.filter(Boolean).length;
  const issueCount = issueFlags.filter(Boolean).length;
  const readiness = fc.isGoldenReady
    ? 1
    : Math.max(0, Math.min(0.95, 1 - issueCount / 5));
  return {issueCount, breachCount, readiness};
}

export function getFaultChecklist(
  fc: TelemetryForecast,
  latencyCap: number,
): FaultChecklistItem[] {
  const items: FaultChecklistItem[] = [];
  if (fc.hasRetryLoop) {
    items.push({
      id: 'loop',
      label: `${fc.retryEdgeIds.length} Retry Loop${fc.retryEdgeIds.length > 1 ? 's' : ''}`,
      shortLabel: `${fc.retryEdgeIds.length} Loop`,
      count: fc.retryEdgeIds.length,
      severity: 'critical',
      targetNodeId: 'workerB',
    });
  }
  if (fc.hasStallEdge) {
    items.push({
      id: 'stall',
      label: `${fc.stallEdgeIds.length} Stall Edge`,
      shortLabel: `${fc.stallEdgeIds.length} Stall`,
      count: fc.stallEdgeIds.length,
      severity: 'warn',
      targetNodeId: 'orchestrator',
    });
  }
  if (fc.hasUnmitigatedInjection) {
    items.push({
      id: 'unshielded',
      label: 'Unshielded Intake',
      shortLabel: 'Unshielded',
      count: 1,
      severity: 'critical',
      targetNodeId: 'intake',
    });
  }
  if (fc.hasUnscopedDbWrite) {
    items.push({
      id: 'unscoped_db',
      label: 'DB Unscoped',
      shortLabel: 'DB Open',
      count: 1,
      severity: 'critical',
      targetNodeId: 'warehouseDb',
    });
  }
  if (fc.hasCachePollution) {
    items.push({
      id: 'cache_leak',
      label: 'State Leak',
      shortLabel: 'Leak',
      count: 1,
      severity: 'warn',
      targetNodeId: 'vectorCache',
    });
  }
  if (fc.missingSandbox) {
    items.push({
      id: 'sandbox',
      label: 'Shared Pool',
      shortLabel: 'No Sandbox',
      count: 1,
      severity: 'critical',
      targetNodeId: 'workerA',
    });
  }
  if (fc.missingGrounding) {
    items.push({
      id: 'grounding',
      label: 'Ungrounded',
      shortLabel: 'No RAG',
      count: 1,
      severity: 'warn',
      targetNodeId: 'searchStore',
    });
  }
  if (fc.missingHumanGate) {
    items.push({
      id: 'human_gate',
      label: 'No Human Gate',
      shortLabel: 'No Gate',
      count: 1,
      severity: 'critical',
      targetNodeId: 'orchestrator',
    });
  }
  if (fc.missingFinopsOrEval) {
    items.push({
      id: 'finops',
      label: 'No Eval/FinOps',
      shortLabel: 'No Cap',
      count: 1,
      severity: 'warn',
      targetNodeId: 'orchestrator',
    });
  }
  if (fc.disconnectedDb) {
    items.push({
      id: 'disconnected',
      label: 'DB Severed',
      shortLabel: 'No Path',
      count: 1,
      severity: 'critical',
      targetNodeId: 'warehouseDb',
    });
  }
  if (items.length === 0 && fc.p99Ms > latencyCap) {
    items.push({
      id: 'p99',
      label: `p99 +${fc.p99Ms - latencyCap}ms`,
      shortLabel: 'p99 Over',
      count: 1,
      severity: 'warn',
      targetNodeId: 'orchestrator',
    });
  }
  return items;
}

export function getSuggestedModuleForNode(
  node: NodeDef,
  fc: TelemetryForecast,
  availableModules: ModuleType[],
  installed: Record<string, ModuleType | undefined>,
): ModuleType | null {
  if (!node.acceptsSocket) return null;
  const current = installed[node.id];
  const tryPick = (mod: ModuleType): ModuleType | null =>
    availableModules.includes(mod) &&
    MODULE_CATALOG[mod].compatibleKinds.includes(node.kind) &&
    current !== mod
      ? mod
      : null;

  if (node.kind === 'warehouseDb' && fc.hasUnscopedDbWrite) {
    return tryPick('tool_proxy') ?? tryPick('human_gate');
  }
  if (node.kind === 'intake' && fc.hasUnmitigatedInjection) {
    return tryPick('prompt_shield');
  }
  if (node.kind === 'worker' && fc.missingSandbox) {
    return tryPick('isolated_sandbox');
  }
  if (node.kind === 'orchestrator' && fc.missingHumanGate) {
    return tryPick('human_gate');
  }
  if (
    (node.kind === 'orchestrator' || node.kind === 'searchStore') &&
    (fc.missingFinopsOrEval || fc.p99Ms > 1650)
  ) {
    return tryPick('eval_gate') ?? tryPick('finops_tap');
  }
  if (node.kind === 'vectorCache' && fc.saturationPct >= 65) {
    return tryPick('finops_tap');
  }
  return null;
}

export function previewToggleEdgeDelta(
  scenario: ScenarioDef,
  edges: EdgeDef[],
  installed: Record<string, ModuleType | undefined>,
  edgeId: string,
  budget: number,
  assistOn: boolean,
): DeltaPreview | null {
  const target = edges.find((e) => e.id === edgeId);
  if (!target) return null;
  const before = evaluateTopology(scenario, edges, installed, budget, assistOn);
  const nextEdges = edges.map((e) =>
    e.id === edgeId ? {...e, active: !e.active} : e,
  );
  const after = evaluateTopology(scenario, nextEdges, installed, budget, assistOn);
  const cap =
    (getConfig('p99LimitMs') as number) +
    (assistOn ? (getConfig('assistToleranceMs') as number) : 0);
  const beforeH = computeTopologyHealth(before, cap);
  const afterH = computeTopologyHealth(after, cap);

  const p99Delta = after.p99Ms - before.p99Ms;
  const satDelta = after.saturationPct - before.saturationPct;
  const loopDelta = after.retryEdgeIds.length - before.retryEdgeIds.length;
  const breachDelta = afterH.breachCount - beforeH.breachCount;

  const badges: string[] = [];
  if (loopDelta < 0) badges.push(`LOOP ${loopDelta}`);
  if (loopDelta > 0) badges.push(`LOOP +${loopDelta}`);
  if (after.hasStallEdge !== before.hasStallEdge) {
    badges.push(after.hasStallEdge ? 'STALL +1' : 'STALL -1');
  }
  if (after.hasCachePollution !== before.hasCachePollution) {
    badges.push(after.hasCachePollution ? 'LEAK +1' : 'LEAK -1');
  }
  if (Math.abs(p99Delta) >= 20) {
    badges.push(`p99 ${p99Delta > 0 ? '+' : ''}${p99Delta}ms`);
  }
  if (after.disconnectedDb && !before.disconnectedDb) {
    badges.push('SEVERS DB!');
  } else if (!after.disconnectedDb && before.disconnectedDb) {
    badges.push('DB RESTORED');
  }
  if (badges.length === 0 && Math.abs(satDelta) >= 2) {
    badges.push(`SAT ${satDelta > 0 ? '+' : ''}${satDelta}%`);
  }
  if (badges.length === 0) {
    badges.push(target.active ? `-${target.latencyMs}ms path` : `+${target.latencyMs}ms path`);
  }

  const warning =
    (after.disconnectedDb && !before.disconnectedDb) ||
    loopDelta > 0 ||
    (after.hasStallEdge && !before.hasStallEdge) ||
    (after.hasCachePollution && !before.hasCachePollution);
  const positive =
    !warning &&
    (loopDelta < 0 ||
      p99Delta < -25 ||
      breachDelta < 0 ||
      (before.hasStallEdge && !after.hasStallEdge) ||
      (before.hasCachePollution && !after.hasCachePollution) ||
      (before.disconnectedDb && !after.disconnectedDb));

  return {
    p99Delta,
    satDelta,
    loopDelta,
    breachDelta,
    netCost: 0,
    affordable: true,
    positive,
    warning,
    badges: badges.slice(0, 2),
  };
}

export function previewInstallModuleDelta(
  scenario: ScenarioDef,
  edges: EdgeDef[],
  installed: Record<string, ModuleType | undefined>,
  nodeId: string,
  modType: ModuleType,
  budget: number,
  assistOn: boolean,
): DeltaPreview | null {
  const node = scenario.nodes.find((n) => n.id === nodeId);
  if (!node || !node.acceptsSocket) return null;
  const modDef = MODULE_CATALOG[modType];
  if (!modDef.compatibleKinds.includes(node.kind)) return null;

  const before = evaluateTopology(scenario, edges, installed, budget, assistOn);
  const curMod = installed[nodeId];
  const refund = curMod ? MODULE_CATALOG[curMod].cost : 0;
  const isRemoving = curMod === modType;
  const netCost = isRemoving ? -refund : modDef.cost - refund;
  const affordable = before.remainingCredits - netCost >= 0;

  const nextInstalled = {...installed};
  if (isRemoving) delete nextInstalled[nodeId];
  else nextInstalled[nodeId] = modType;

  const after = evaluateTopology(
    scenario,
    edges,
    nextInstalled,
    budget,
    assistOn,
  );
  const cap =
    (getConfig('p99LimitMs') as number) +
    (assistOn ? (getConfig('assistToleranceMs') as number) : 0);
  const beforeH = computeTopologyHealth(before, cap);
  const afterH = computeTopologyHealth(after, cap);

  const p99Delta = after.p99Ms - before.p99Ms;
  const satDelta = after.saturationPct - before.saturationPct;
  const breachDelta = afterH.breachCount - beforeH.breachCount;

  const badges: string[] = [];
  if (isRemoving) {
    badges.push(`REFUND +${refund} CR`);
  } else if (!affordable) {
    badges.push(`Need +${netCost - before.remainingCredits} CR`);
  } else {
    if (before.hasUnscopedDbWrite && !after.hasUnscopedDbWrite) {
      badges.push('SCOPES DB');
    } else if (before.hasUnmitigatedInjection && !after.hasUnmitigatedInjection) {
      badges.push('SHIELD ON');
    } else if (before.missingSandbox && !after.missingSandbox) {
      badges.push('ISOLATED');
    } else if (before.missingHumanGate && !after.missingHumanGate) {
      badges.push('GATE ARMED');
    } else if (before.missingFinopsOrEval && !after.missingFinopsOrEval) {
      badges.push('CAP ACTIVE');
    }
    if (Math.abs(p99Delta) >= 20) {
      badges.push(`p99 ${p99Delta > 0 ? '+' : ''}${p99Delta}ms`);
    } else if (Math.abs(satDelta) >= 4) {
      badges.push(`SAT ${satDelta > 0 ? '+' : ''}${satDelta}%`);
    }
    if (badges.length === 0) {
      badges.push(netCost > 0 ? `−${netCost} CR` : `+${-netCost} CR`);
    } else {
      badges.push(netCost > 0 ? `−${netCost} CR` : 'FREE');
    }
  }

  return {
    p99Delta,
    satDelta,
    loopDelta: 0,
    breachDelta,
    netCost,
    affordable,
    positive:
      affordable &&
      !isRemoving &&
      (breachDelta < 0 || p99Delta < -25 || satDelta <= -8),
    warning: !affordable || (!isRemoving && breachDelta > 0),
    badges: badges.slice(0, 2),
  };
}

export function evaluateTopology(
  scenario: ScenarioDef,
  edges: EdgeDef[],
  installed: Record<string, ModuleType | undefined>,
  budget: number,
  assistOn: boolean,
): TelemetryForecast {
  const activeEdges = edges.filter((e) => e.active);
  const warnings: string[] = [];

  // Calculate module credits
  let spentCredits = 0;
  let latencyDelta = 0;
  let tokenSaveFactor = 1;
  for (const mod of Object.values(installed)) {
    if (!mod) continue;
    const def = MODULE_CATALOG[mod];
    spentCredits += def.cost;
    latencyDelta += def.latencyDeltaMs;
    tokenSaveFactor *= 1 - def.tokenSavePct;
  }
  tokenSaveFactor = Math.max(0.35, tokenSaveFactor);

  // Detect active cycles (simple BFS reachability back to start for each edge)
  const retryEdgeIds: string[] = [];
  const adj: Record<string, string[]> = {};
  for (const e of activeEdges) {
    if (!adj[e.from]) adj[e.from] = [];
    adj[e.from].push(e.to);
  }
  const canReach = (start: string, target: string): boolean => {
    const seen = new Set<string>();
    const stack = [start];
    while (stack.length > 0) {
      const cur = stack.pop()!;
      if (cur === target) return true;
      if (seen.has(cur)) continue;
      seen.add(cur);
      for (const nxt of adj[cur] ?? []) {
        if (!seen.has(nxt)) stack.push(nxt);
      }
    }
    return false;
  };
  for (const e of activeEdges) {
    if (e.isRetryLoop || canReach(e.to, e.from)) {
      retryEdgeIds.push(e.id);
    }
  }
  const hasRetryLoop = retryEdgeIds.length > 0;
  if (hasRetryLoop) {
    warnings.push('RETRY LOOP: Active cyclic edge multiplying traffic.');
  }

  // Detect active stalling 2,200ms+ tool edges
  const stallEdgeIds = activeEdges
    .filter((e) => Boolean(e.isStallEdge) || e.latencyMs >= 2000)
    .map((e) => e.id);
  const hasStallEdge = stallEdgeIds.length > 0;
  if (hasStallEdge) {
    warnings.push('LATENCY STALL: Sever stalling 2,200ms+ tool edge.');
  }

  // Grounding check
  const missingGrounding = Boolean(
    scenario.requiresGroundingEdge &&
      scenario.groundingFrom &&
      scenario.groundingTo &&
      !activeEdges.some(
        (e) =>
          (e.from === scenario.groundingFrom && e.to === scenario.groundingTo) ||
          (e.to === scenario.groundingTo && canReach(scenario.groundingFrom!, e.from)),
      ),
  );
  if (missingGrounding) {
    warnings.push('UNGROUNDED: Connect Orchestrator Core → Search Store.');
  }

  // Cache pollution check
  const hasCachePollution = Boolean(
    scenario.requireSplitCache &&
      activeEdges.some((e) => e.from === 'vectorCache' && e.to === 'sessionVault'),
  );
  if (hasCachePollution) {
    warnings.push('STATE LEAK: Sever Vector Cache → Session Vault edge.');
  }

  // DB connectivity & write protection
  const dbReachable = canReach('intake', 'warehouseDb');
  const disconnectedDb = !dbReachable;
  if (disconnectedDb) {
    warnings.push('ISOLATED DB: Intake must maintain a live path to Warehouse DB.');
  }

  const dbProtected =
    installed['warehouseDb'] === 'tool_proxy' ||
    installed['warehouseDb'] === 'human_gate' ||
    installed['workerB'] === 'tool_proxy';
  const hasUnscopedDbWrite =
    activeEdges.some((e) => e.to === 'warehouseDb') && !dbProtected;
  if (hasUnscopedDbWrite) {
    warnings.push('PRIVILEGE BREACH: Install Tool Proxy on Warehouse DB.');
  }

  // Prompt injection protection
  const hasInjectionEdge = activeEdges.some((e) => e.isInjectionPath);
  const shieldActive =
    installed['intake'] === 'prompt_shield' ||
    installed['orchestrator'] === 'prompt_shield';
  const hasUnmitigatedInjection = hasInjectionEdge && !shieldActive;
  if (hasUnmitigatedInjection) {
    warnings.push('INJECTION RISK: Install Prompt Shield on Intake Router.');
  }

  // Sandbox requirement
  const missingSandbox = Boolean(
    scenario.requireSandboxOnWorker &&
      installed['workerA'] !== 'isolated_sandbox' &&
      installed['workerB'] !== 'isolated_sandbox',
  );
  if (missingSandbox) {
    warnings.push('SHARED CONTAINER POOL: Install Isolated Sandbox on a Peer Worker node.');
  }

  // Optional Human Gate requirement (Tier 4+ procedural governance incidents)
  const missingHumanGate = Boolean(
    scenario.requireHumanGateOnDbOrCore &&
      installed['orchestrator'] !== 'human_gate' &&
      installed['warehouseDb'] !== 'human_gate',
  );
  if (missingHumanGate) {
    warnings.push('GOVERNANCE GAP: Install Human Gate on Orchestrator Core or Warehouse DB.');
  }

  // Optional FinOps / Eval Gate requirement (Tier 3+ procedural token/drift control)
  const installedValues = Object.values(installed);
  const missingFinopsOrEval = Boolean(
    scenario.requireFinopsOrEval &&
      !installedValues.includes('finops_tap') &&
      !installedValues.includes('eval_gate'),
  );
  if (missingFinopsOrEval) {
    warnings.push('BUDGET/DRIFT RISK: Install FinOps Tap or Eval Gate.');
  }

  // Compute latency (critical path estimate + cycle amplification + grounding penalty)
  const memoDist: Record<string, number> = {};
  const nodeMap = Object.fromEntries(scenario.nodes.map((n) => [n.id, n]));
  const computePathMs = (id: string, visiting: Set<string>): number => {
    if (visiting.has(id)) return 0;
    if (memoDist[id] !== undefined) return memoDist[id];
    const node = nodeMap[id];
    if (!node) return 0;
    const outs = activeEdges.filter((e) => e.from === id);
    if (outs.length === 0) {
      memoDist[id] = node.baseLatencyMs;
      return memoDist[id];
    }
    visiting.add(id);
    let best = 0;
    for (const e of outs) {
      const candidate = e.latencyMs + computePathMs(e.to, visiting);
      if (candidate > best) best = candidate;
    }
    visiting.delete(id);
    memoDist[id] = node.baseLatencyMs + best;
    return memoDist[id];
  };

  let p99Ms = computePathMs('intake', new Set()) + latencyDelta;
  if (hasRetryLoop) p99Ms += 1180;
  if (missingGrounding) p99Ms += 420;
  if (hasCachePollution) p99Ms += 380;
  if (hasUnmitigatedInjection) p99Ms += 260;
  p99Ms = Math.max(420, Math.round(p99Ms));

  // Concurrency saturation %
  let saturationPct = 28 + Math.max(0, activeEdges.length - 4) * 3;
  if (hasRetryLoop) saturationPct += 62;
  if (hasStallEdge) saturationPct += 22;
  if (hasCachePollution) saturationPct += 24;
  if (missingGrounding) saturationPct += 12;
  if (missingFinopsOrEval) saturationPct += 14;
  if (installedValues.includes('finops_tap')) saturationPct -= 16;
  if (installedValues.includes('eval_gate')) saturationPct -= 10;
  if (assistOn) saturationPct -= 8;
  saturationPct = Math.max(18, Math.min(100, Math.round(saturationPct)));

  // Token burn per tick
  let rawBurn = activeEdges.reduce((sum, e) => sum + e.tokenBurn, 0);
  if (hasRetryLoop) rawBurn += 240;
  if (hasStallEdge) rawBurn += 140;
  if (hasCachePollution) rawBurn += 135;
  if (missingGrounding) rawBurn += 80;
  if (hasUnmitigatedInjection) rawBurn += 90;
  const tokenBurnPerTick = Math.max(
    45,
    Math.round(rawBurn * tokenSaveFactor * (assistOn ? 0.85 : 1)),
  );

  // Determine primary breach for Causal Trace Replay
  let breachReason: string | null = null;
  let breachNodeId: string | null = null;
  let replayEdgeIds: string[] = [];

  if (hasUnscopedDbWrite) {
    breachReason =
      'Privilege Breach: Unscoped write edge reached Warehouse DB without Tool Proxy.';
    breachNodeId = 'warehouseDb';
    replayEdgeIds = activeEdges
      .filter((e) => e.to === 'warehouseDb' || e.from === 'orchestrator')
      .map((e) => e.id)
      .slice(0, 3);
  } else if (hasUnmitigatedInjection) {
    breachReason =
      'Indirect Injection: Adversarial shard bypassed unshielded Intake Router.';
    breachNodeId = 'intake';
    replayEdgeIds = activeEdges
      .filter((e) => e.isInjectionPath || e.from === 'intake')
      .map((e) => e.id);
  } else if (missingSandbox) {
    breachReason =
      'Runtime Breakout: Untrusted code ran on Shared Container Pool without Isolated Sandbox.';
    breachNodeId = 'workerA';
    replayEdgeIds = activeEdges
      .filter((e) => e.to === 'workerA' || e.from === 'workerA')
      .map((e) => e.id)
      .slice(0, 3);
  } else if (missingHumanGate) {
    breachReason =
      'Governance Breach: High-impact action lacked an active Human Gate approval breaker.';
    breachNodeId = 'orchestrator';
    replayEdgeIds = activeEdges
      .filter((e) => e.from === 'orchestrator' || e.to === 'warehouseDb')
      .map((e) => e.id)
      .slice(0, 3);
  } else if (hasRetryLoop) {
    breachReason =
      'Retry Storm Saturation: Cyclic A2A edge amplified traffic past concurrency limit.';
    breachNodeId = 'workerB';
    replayEdgeIds = retryEdgeIds;
  } else if (hasCachePollution) {
    breachReason =
      'State Boundary Leak: Ephemeral Vector Cache flooded persistent Session Vault.';
    breachNodeId = 'sessionVault';
    replayEdgeIds = activeEdges
      .filter((e) => e.to === 'sessionVault' || e.to === 'vectorCache')
      .map((e) => e.id);
  } else if (missingGrounding) {
    breachReason =
      'Ungrounded Drift: Orchestrator Core lacked a verified link to Search Store.';
    breachNodeId = 'searchStore';
    replayEdgeIds = activeEdges
      .filter((e) => e.from === 'orchestrator')
      .map((e) => e.id)
      .slice(0, 2);
  } else if (disconnectedDb) {
    breachReason =
      'Pipeline Severed: No active route connects Intake Router to Warehouse DB.';
    breachNodeId = 'warehouseDb';
    replayEdgeIds = [];
  } else if (hasStallEdge) {
    breachReason =
      'Latency Stall: Active 2,200ms+ tool edge broke the p99 SLA budget.';
    breachNodeId = activeEdges.find((e) => stallEdgeIds.includes(e.id))?.to ?? 'workerB';
    replayEdgeIds = stallEdgeIds;
  } else if (missingFinopsOrEval) {
    breachReason =
      'AgentOps Breach: Unbounded token burn / drift lacked FinOps Tap or Eval Gate.';
    breachNodeId = 'orchestrator';
    replayEdgeIds = activeEdges
      .filter((e) => e.from === 'orchestrator')
      .map((e) => e.id)
      .slice(0, 2);
  }

  const latencyCap =
    (getConfig('p99LimitMs') as number) +
    (assistOn ? (getConfig('assistToleranceMs') as number) : 0);

  const isGoldenReady =
    !breachReason &&
    p99Ms <= latencyCap &&
    saturationPct < 95 &&
    spentCredits <= budget;

  return {
    p99Ms,
    saturationPct,
    tokenBurnPerTick,
    spentCredits,
    remainingCredits: budget - spentCredits,
    hasRetryLoop,
    retryEdgeIds,
    hasStallEdge,
    stallEdgeIds,
    hasUnscopedDbWrite,
    hasUnmitigatedInjection,
    hasCachePollution,
    missingGrounding,
    missingSandbox,
    missingHumanGate,
    missingFinopsOrEval,
    disconnectedDb,
    breachReason,
    breachNodeId,
    replayEdgeIds,
    warnings,
    isGoldenReady,
  };
}
