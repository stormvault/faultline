import React from 'react';
import type {DomainCode, ModuleType, NodeKind} from './gameData';

export type ServiceIconKey =
  | NodeKind
  | ModuleType
  | 'schemaPatcher'
  | 'registry'
  | 'bridge'
  | 'audit'
  | 'vise';

export interface ServiceBadgeMeta {
  icon: ServiceIconKey;
  name: string;
  roleCode: string;
  color: string;
}

export const SERVICE_PALETTE = {
  bgObsidian: '#0E141B',
  bgSlate: '#15202B',
  teal: '#2DE2E6',
  emerald: '#38E58B',
  amber: '#F6AE2D',
  crimson: '#FF4D6D',
  violet: '#9B87F5',
} as const;

export const NODE_ROLE_META: Record<NodeKind, ServiceBadgeMeta> = {
  intake: {
    icon: 'intake',
    name: 'Intake Router',
    roleCode: 'S1 · INTAKE',
    color: SERVICE_PALETTE.teal,
  },
  orchestrator: {
    icon: 'orchestrator',
    name: 'Orchestrator Core',
    roleCode: 'S2/S3 · GRAPH',
    color: SERVICE_PALETTE.teal,
  },
  worker: {
    icon: 'worker',
    name: 'Peer Worker',
    roleCode: 'S3 · A2A',
    color: SERVICE_PALETTE.violet,
  },
  searchStore: {
    icon: 'searchStore',
    name: 'Search Store',
    roleCode: 'S1/S3 · GROUND',
    color: SERVICE_PALETTE.teal,
  },
  sessionVault: {
    icon: 'sessionVault',
    name: 'Session Vault',
    roleCode: 'S3 · STATE',
    color: SERVICE_PALETTE.emerald,
  },
  vectorCache: {
    icon: 'vectorCache',
    name: 'Vector Cache',
    roleCode: 'S3 · CACHE',
    color: SERVICE_PALETTE.amber,
  },
  warehouseDb: {
    icon: 'warehouseDb',
    name: 'Warehouse DB',
    roleCode: 'S5 · DB',
    color: SERVICE_PALETTE.amber,
  },
};

export const MODULE_ROLE_META: Record<ModuleType, ServiceBadgeMeta> = {
  prompt_shield: {
    icon: 'prompt_shield',
    name: 'Prompt Shield',
    roleCode: 'S5 · SHIELD',
    color: SERVICE_PALETTE.teal,
  },
  tool_proxy: {
    icon: 'tool_proxy',
    name: 'Tool Proxy',
    roleCode: 'S5 · OAUTH',
    color: SERVICE_PALETTE.emerald,
  },
  isolated_sandbox: {
    icon: 'isolated_sandbox',
    name: 'Isolated Sandbox',
    roleCode: 'S3 · SANDBOX',
    color: SERVICE_PALETTE.amber,
  },
  eval_gate: {
    icon: 'eval_gate',
    name: 'Eval Gate',
    roleCode: 'S4 · EVAL',
    color: SERVICE_PALETTE.teal,
  },
  human_gate: {
    icon: 'human_gate',
    name: 'Human Gate',
    roleCode: 'S5 · GATE',
    color: SERVICE_PALETTE.amber,
  },
  finops_tap: {
    icon: 'finops_tap',
    name: 'FinOps Tap',
    roleCode: 'S4 · FINOPS',
    color: SERVICE_PALETTE.emerald,
  },
};

export const DOMAIN_BADGE_META: Record<DomainCode, ServiceBadgeMeta> = {
  S1: {
    icon: 'intake',
    name: 'Flow Studio',
    roleCode: 'S1 · INTAKE',
    color: SERVICE_PALETTE.teal,
  },
  S2: {
    icon: 'orchestrator',
    name: 'Agent SDK',
    roleCode: 'S2 · GRAPH',
    color: SERVICE_PALETTE.violet,
  },
  S3: {
    icon: 'worker',
    name: 'Graph Workflow',
    roleCode: 'S3 · A2A',
    color: SERVICE_PALETTE.violet,
  },
  S4: {
    icon: 'eval_gate',
    name: 'Eval Gate',
    roleCode: 'S4 · OPS',
    color: SERVICE_PALETTE.emerald,
  },
  S5: {
    icon: 'prompt_shield',
    name: 'Prompt Shield',
    roleCode: 'S5 · GUARD',
    color: SERVICE_PALETTE.crimson,
  },
};

export function inferDomainIcon(domainText: string): ServiceBadgeMeta {
  if (domainText.includes('S5')) return DOMAIN_BADGE_META.S5;
  if (domainText.includes('S4')) return DOMAIN_BADGE_META.S4;
  if (domainText.includes('S2')) return DOMAIN_BADGE_META.S2;
  if (domainText.includes('S3')) return DOMAIN_BADGE_META.S3;
  return DOMAIN_BADGE_META.S1;
}

export function getNodeIconKey(kind: NodeKind, subLabel?: string): ServiceIconKey {
  if (kind === 'worker' && subLabel && /CODE|PATCH/i.test(subLabel)) {
    return 'schemaPatcher';
  }
  return kind;
}

export function ServiceIcon({
  icon,
  size = 18,
  color,
  framed = false,
  className = '',
}: {
  icon: ServiceIconKey;
  size?: number;
  color?: string;
  framed?: boolean;
  className?: string;
}) {
  const stroke =
    color ??
    (icon === 'audit'
      ? SERVICE_PALETTE.crimson
      : icon === 'vise'
        ? SERVICE_PALETTE.amber
        : icon === 'registry' || icon === 'schemaPatcher'
          ? SERVICE_PALETTE.violet
          : icon === 'bridge'
            ? SERVICE_PALETTE.teal
            : icon in MODULE_ROLE_META
              ? MODULE_ROLE_META[icon as ModuleType].color
              : NODE_ROLE_META[icon as NodeKind]?.color ?? SERVICE_PALETTE.teal);

  const svg = (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={stroke}
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={framed ? '' : className}>
      {icon === 'intake' && (
        <>
          <path d="M4 6h12l4 6-4 6H4z" fill={`${stroke}1A`} />
          <path d="M8 9.5l2.5 2.5L8 14.5" />
          <path d="M12.5 9.5L15 12l-2.5 2.5" />
        </>
      )}
      {icon === 'orchestrator' && (
        <>
          <polygon
            points="12,3 20,7.5 20,16.5 12,21 4,16.5 4,7.5"
            fill={`${stroke}1A`}
          />
          <circle cx="12" cy="12" r="2.2" fill={stroke} />
          <path d="M12 6.5v3.3M16.8 14.8l-2.9-1.7M7.2 14.8l2.9-1.7" />
        </>
      )}
      {icon === 'worker' && (
        <>
          <polygon
            points="8.5,3 15.5,3 21,8.5 21,15.5 15.5,21 8.5,21 3,15.5 3,8.5"
            fill={`${stroke}1A`}
          />
          <polygon points="12,8.5 15.5,12 12,15.5 8.5,12" />
          <path d="M7.5 7.5A6.5 6.5 0 0 1 16.5 7.5" />
          <path d="M16.5 16.5A6.5 6.5 0 0 1 7.5 16.5" />
        </>
      )}
      {icon === 'schemaPatcher' && (
        <>
          <polygon
            points="12,3 20,7.5 20,16.5 12,21 4,16.5 4,7.5"
            fill={`${stroke}1A`}
          />
          <path d="M9.5 9.5L7 12l2.5 2.5" />
          <path d="M14.5 9.5L17 12l-2.5 2.5" />
          <path d="M13 8.8l-2 6.4" />
        </>
      )}
      {icon === 'searchStore' && (
        <>
          <rect x="4" y="5" width="12" height="3.5" rx="1" fill={`${stroke}1A`} />
          <rect x="4" y="10.2" width="10" height="3.5" rx="1" fill={`${stroke}14`} />
          <rect x="4" y="15.5" width="8" height="3.5" rx="1" fill={`${stroke}14`} />
          <circle cx="16.5" cy="14.5" r="3.2" fill={SERVICE_PALETTE.bgObsidian} />
          <path d="M19 17l2.2 2.2" />
        </>
      )}
      {icon === 'sessionVault' && (
        <>
          <circle cx="12" cy="12" r="8.5" fill={`${stroke}1A`} />
          <circle cx="12" cy="12" r="4.5" />
          <path d="M12 3.5v4M12 16.5v4M3.5 12h4M16.5 12h4" />
          <circle cx="12" cy="12" r="1.4" fill={stroke} />
        </>
      )}
      {icon === 'vectorCache' && (
        <>
          <polygon points="12,3.5 20.5,9 12,14.5 3.5,9" fill={`${stroke}1F`} />
          <path d="M4.5 13L12 17.8L19.5 13" />
          <path d="M5.5 16.5L12 20.6L18.5 16.5" />
        </>
      )}
      {icon === 'warehouseDb' && (
        <>
          <path
            d="M5 7c0-1.7 3.1-3 7-3s7 1.3 7 3v10c0 1.7-3.1 3-7 3s-7-1.3-7-3V7z"
            fill={`${stroke}1A`}
          />
          <path d="M5 7c0 1.7 3.1 3 7 3s7-1.3 7-3" />
          <path d="M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3" />
          <path d="M9.5 12.2l5 0" />
        </>
      )}
      {icon === 'tool_proxy' && (
        <>
          <polygon points="12,3 21,12 12,21 3,12" fill={`${stroke}1A`} />
          <circle cx="12" cy="12" r="3.4" />
          <path d="M12 3v5.6M21 12h-5.6M12 21v-5.6M3 12h5.6" />
        </>
      )}
      {icon === 'prompt_shield' && (
        <>
          <path
            d="M12 3l8 3.2v5.4c0 4.8-3.2 8.2-8 9.4-4.8-1.2-8-4.6-8-9.4V6.2L12 3z"
            fill={`${stroke}1A`}
          />
          <path d="M8.5 10h7M8.5 13.5h7M12 6.8v10.2" />
        </>
      )}
      {icon === 'isolated_sandbox' && (
        <>
          <rect x="3.5" y="3.5" width="17" height="17" rx="2.5" fill={`${stroke}14`} />
          <polygon points="12,7.2 16.5,9.7 16.5,14.3 12,16.8 7.5,14.3 7.5,9.7" fill={`${stroke}22`} />
          <path d="M7.5 9.7L12 12.2l4.5-2.5M12 12.2v4.6" />
        </>
      )}
      {icon === 'human_gate' && (
        <>
          <circle cx="12" cy="12" r="8.5" fill={`${stroke}1A`} />
          <path d="M6.5 12h11" />
          <circle cx="12" cy="12" r="2.6" fill={SERVICE_PALETTE.bgObsidian} />
          <path d="M12 6.5v2.4M12 15.1v2.4" />
        </>
      )}
      {icon === 'eval_gate' && (
        <>
          <polygon points="12,3.5 21,19.5 3,19.5" fill={`${stroke}1A`} />
          <path d="M8.5 15.5h7M9.8 12.5h4.4" />
          <circle cx="12" cy="9.2" r="1" fill={stroke} />
        </>
      )}
      {icon === 'finops_tap' && (
        <>
          <polygon
            points="12,3 20,7.5 20,16.5 12,21 4,16.5 4,7.5"
            fill={`${stroke}1A`}
          />
          <path d="M8 9h8M8 12h5.5M8 15h3.5" />
          <circle cx="16" cy="14" r="1.4" fill={stroke} />
        </>
      )}
      {icon === 'registry' && (
        <>
          <rect x="4" y="4" width="6" height="6" rx="1.2" fill={`${stroke}1A`} />
          <rect x="14" y="4" width="6" height="6" rx="1.2" fill={`${stroke}1A`} />
          <rect x="9" y="14" width="6" height="6" rx="1.2" fill={`${stroke}1A`} />
          <path d="M10 7h4M7 10l3.5 4M17 10l-3.5 4" />
        </>
      )}
      {icon === 'bridge' && (
        <>
          <path d="M3 17h18" />
          <path d="M4.5 17v-5c2.5-3.2 12.5-3.2 15 0v5" fill={`${stroke}18`} />
          <path d="M9 12.2V17M12 11.4V17M15 12.2V17" />
        </>
      )}
      {icon === 'audit' && (
        <>
          <rect x="3.5" y="4" width="17" height="16" rx="2" fill={`${stroke}1A`} />
          <path d="M12 4v16" />
          <path d="M6.5 9h3M6.5 12.5h3M14.5 9h3M14.5 15h3" />
          <path d="M14.5 12h3" stroke={SERVICE_PALETTE.crimson} />
        </>
      )}
      {icon === 'vise' && (
        <>
          <path d="M4 6l4 6-4 6" fill={`${stroke}1A`} />
          <path d="M20 6l-4 6 4 6" fill={`${stroke}1A`} />
          <polygon points="12,8 15,12 12,16 9,12" />
        </>
      )}
    </svg>
  );

  if (!framed) return svg;

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 rounded-md border ${className}`}
      style={{
        width: size + 10,
        height: size + 10,
        backgroundColor: SERVICE_PALETTE.bgObsidian,
        borderColor: `${stroke}66`,
      }}>
      {svg}
    </span>
  );
}

/**
 * Draws the matching minimalist vector icon glyph inside a Canvas 2D
 * node nameplate chip (keeps the animated spritesheet center 100% clear).
 */
export function drawNodeGlyphOnCanvas(
  ctx: CanvasRenderingContext2D,
  icon: ServiceIconKey,
  cx: number,
  cy: number,
  size: number,
  color: string,
): void {
  const s = size / 24;
  ctx.save();
  ctx.translate(cx - size / 2, cy - size / 2);
  ctx.scale(s, s);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.0;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const drawPoly = (pts: [number, number][]) => {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.closePath();
    ctx.stroke();
  };

  switch (icon) {
    case 'intake':
      drawPoly([
        [4, 6],
        [16, 6],
        [20, 12],
        [16, 18],
        [4, 18],
      ]);
      ctx.beginPath();
      ctx.moveTo(8, 9.5);
      ctx.lineTo(10.8, 12);
      ctx.lineTo(8, 14.5);
      ctx.moveTo(12.5, 9.5);
      ctx.lineTo(15.3, 12);
      ctx.lineTo(12.5, 14.5);
      ctx.stroke();
      break;
    case 'orchestrator':
      drawPoly([
        [12, 3],
        [20, 7.5],
        [20, 16.5],
        [12, 21],
        [4, 16.5],
        [4, 7.5],
      ]);
      ctx.beginPath();
      ctx.arc(12, 12, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(12, 6.5);
      ctx.lineTo(12, 9.8);
      ctx.moveTo(16.8, 14.8);
      ctx.lineTo(13.9, 13.1);
      ctx.moveTo(7.2, 14.8);
      ctx.lineTo(10.1, 13.1);
      ctx.stroke();
      break;
    case 'schemaPatcher':
      drawPoly([
        [12, 3],
        [20, 7.5],
        [20, 16.5],
        [12, 21],
        [4, 16.5],
        [4, 7.5],
      ]);
      ctx.beginPath();
      ctx.moveTo(9.5, 9.5);
      ctx.lineTo(7, 12);
      ctx.lineTo(9.5, 14.5);
      ctx.moveTo(14.5, 9.5);
      ctx.lineTo(17, 12);
      ctx.lineTo(14.5, 14.5);
      ctx.moveTo(13, 8.8);
      ctx.lineTo(11, 15.2);
      ctx.stroke();
      break;
    case 'worker':
      drawPoly([
        [8.5, 3],
        [15.5, 3],
        [21, 8.5],
        [21, 15.5],
        [15.5, 21],
        [8.5, 21],
        [3, 15.5],
        [3, 8.5],
      ]);
      drawPoly([
        [12, 8.2],
        [15.8, 12],
        [12, 15.8],
        [8.2, 12],
      ]);
      break;
    case 'searchStore':
      ctx.strokeRect(4, 5, 11, 3.5);
      ctx.strokeRect(4, 10.5, 9, 3.5);
      ctx.strokeRect(4, 16, 7, 3.5);
      ctx.beginPath();
      ctx.arc(16.5, 14.5, 3.3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(19, 17);
      ctx.lineTo(21.2, 19.2);
      ctx.stroke();
      break;
    case 'sessionVault':
      ctx.beginPath();
      ctx.arc(12, 12, 8.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(12, 12, 4.4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(12, 3.5);
      ctx.lineTo(12, 7.6);
      ctx.moveTo(12, 16.4);
      ctx.lineTo(12, 20.5);
      ctx.moveTo(3.5, 12);
      ctx.lineTo(7.6, 12);
      ctx.moveTo(16.4, 12);
      ctx.lineTo(20.5, 12);
      ctx.stroke();
      break;
    case 'vectorCache':
      drawPoly([
        [12, 3.5],
        [20.5, 9],
        [12, 14.5],
        [3.5, 9],
      ]);
      ctx.beginPath();
      ctx.moveTo(4.5, 13.5);
      ctx.lineTo(12, 18);
      ctx.lineTo(19.5, 13.5);
      ctx.moveTo(5.5, 17);
      ctx.lineTo(12, 20.8);
      ctx.lineTo(18.5, 17);
      ctx.stroke();
      break;
    case 'warehouseDb':
      ctx.beginPath();
      ctx.ellipse(12, 7, 7, 3, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(5, 7);
      ctx.lineTo(5, 17);
      ctx.moveTo(19, 7);
      ctx.lineTo(19, 17);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(12, 12, 7, 3, 0, 0, Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(12, 17, 7, 3, 0, 0, Math.PI);
      ctx.stroke();
      break;
    case 'tool_proxy':
      drawPoly([
        [12, 3],
        [21, 12],
        [12, 21],
        [3, 12],
      ]);
      ctx.beginPath();
      ctx.arc(12, 12, 3.4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(12, 3);
      ctx.lineTo(12, 8.6);
      ctx.moveTo(21, 12);
      ctx.lineTo(15.4, 12);
      ctx.moveTo(12, 21);
      ctx.lineTo(12, 15.4);
      ctx.moveTo(3, 12);
      ctx.lineTo(8.6, 12);
      ctx.stroke();
      break;
    case 'prompt_shield':
      ctx.beginPath();
      ctx.moveTo(12, 3);
      ctx.lineTo(20, 6.2);
      ctx.lineTo(20, 11.6);
      ctx.quadraticCurveTo(20, 18.2, 12, 21);
      ctx.quadraticCurveTo(4, 18.2, 4, 11.6);
      ctx.lineTo(4, 6.2);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(8.5, 10);
      ctx.lineTo(15.5, 10);
      ctx.moveTo(8.5, 13.5);
      ctx.lineTo(15.5, 13.5);
      ctx.moveTo(12, 6.8);
      ctx.lineTo(12, 17);
      ctx.stroke();
      break;
    case 'isolated_sandbox':
      ctx.strokeRect(3.5, 3.5, 17, 17);
      drawPoly([
        [12, 7.2],
        [16.5, 9.7],
        [16.5, 14.3],
        [12, 16.8],
        [7.5, 14.3],
        [7.5, 9.7],
      ]);
      ctx.beginPath();
      ctx.moveTo(7.5, 9.7);
      ctx.lineTo(12, 12.2);
      ctx.lineTo(16.5, 9.7);
      ctx.moveTo(12, 12.2);
      ctx.lineTo(12, 16.8);
      ctx.stroke();
      break;
    case 'human_gate':
      ctx.beginPath();
      ctx.arc(12, 12, 8.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(6.5, 12);
      ctx.lineTo(17.5, 12);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(12, 12, 2.5, 0, Math.PI * 2);
      ctx.fillStyle = SERVICE_PALETTE.bgObsidian;
      ctx.fill();
      ctx.stroke();
      break;
    case 'eval_gate':
      drawPoly([
        [12, 3.5],
        [21, 19.5],
        [3, 19.5],
      ]);
      ctx.beginPath();
      ctx.moveTo(8.5, 15.5);
      ctx.lineTo(15.5, 15.5);
      ctx.moveTo(9.8, 12.5);
      ctx.lineTo(14.2, 12.5);
      ctx.stroke();
      break;
    case 'finops_tap':
      drawPoly([
        [12, 3],
        [20, 7.5],
        [20, 16.5],
        [12, 21],
        [4, 16.5],
        [4, 7.5],
      ]);
      ctx.beginPath();
      ctx.moveTo(8, 9);
      ctx.lineTo(16, 9);
      ctx.moveTo(8, 12);
      ctx.lineTo(13.5, 12);
      ctx.moveTo(8, 15);
      ctx.lineTo(11.5, 15);
      ctx.stroke();
      break;
    default:
      ctx.beginPath();
      ctx.arc(12, 12, 7, 0, Math.PI * 2);
      ctx.stroke();
      break;
  }

  ctx.restore();
}
