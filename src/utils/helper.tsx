// tslint:disable
/* eslint-disable */
import React, {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type MutableRefObject,
  type RefObject,
} from 'react';

/**  --- Overlay component ---
 * A full-screen UI overlay component used to display game states
 * such as Start Menus, Pause Screens, Game Over, and Victory screens.
 * It renders a semi-transparent background with a title, optional description,
 * and a primary action button.
 */

export type OverlayTone = 'neutral' | 'danger' | 'victory';

export interface OverlayProps {
  title: string;
  description?: string;
  actionLabel: string;
  onAction: () => void;
  icon?: React.ReactNode;
  tone?: OverlayTone;
  autoFocus?: boolean;
  children?: React.ReactNode;
}

const TONE_CLASS: Record<OverlayTone, string> = {
  neutral: 'bg-black/70',
  danger: 'bg-red-900/80',
  victory: 'bg-emerald-900/80',
};

const BUTTON_CLASS: Record<OverlayTone, string> = {
  neutral: 'hover:bg-yellow-400',
  danger: 'hover:bg-red-400',
  victory: 'hover:bg-emerald-400',
};

/**
 * @param title - The main, large heading text to display (e.g., "GAME OVER").
 * @param description - Optional subtitle text to display below the title (e.g., "Final Score: 42").
 * @param actionLabel - The text to display inside the primary action button (e.g., "PLAY AGAIN").
 * @param onAction - Callback function executed when the user clicks the primary action button.
 * @param icon - Optional React node (like a Lucide icon) rendered inside the action button next to the label.
 * @param tone - The visual theme of the overlay which dictates background and hover colors. Defaults to 'neutral'. ('neutral' | 'danger' | 'victory')
 */
/** Focuses the referenced element on mount to ensure Enter works. */
export function useAutoFocus<T extends HTMLElement>(enabled = true) {
  const ref = useRef<T>(null);
  useEffect(() => {
    // Only focus if enabled is true
    if (enabled && ref.current) {
      ref.current.focus();
    }
  }, [enabled]);
  return ref;
}

function isVisible(el: HTMLElement): boolean {
  const rect = el.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return false;
  const style = window.getComputedStyle(el);
  return (
    style.visibility !== 'hidden' &&
    style.display !== 'none' &&
    !el.closest('[inert]')
  );
}

function getActiveTvScope(): HTMLElement | null {
  const scopes = Array.from(
    document.querySelectorAll<HTMLElement>('[data-tv-scope]'),
  ).filter(isVisible);
  return scopes.length ? scopes[scopes.length - 1] : null;
}

/**
 * Auto-focuses the primary action button inside an overlay on mount and enables
 * D-pad arrow key focus navigation across focusable controls while cooperating
 * with `tv.tsx` (`useTvFocusRover`, `useTvModalStack`, and `TvScrollArea`).
 */
export function useOverlayFocusNavigation(
  containerRef: RefObject<HTMLElement>,
  autoFocus = true,
): void {
  useEffect(() => {
    const container = containerRef.current;
    if (autoFocus && container) {
      const activeScope = getActiveTvScope();
      const isBlockedByExternalScope =
        activeScope != null &&
        !container.contains(activeScope) &&
        !activeScope.contains(container);
      const active = document.activeElement;
      const alreadyFocusedInside =
        active instanceof HTMLElement &&
        active !== document.body &&
        container.contains(active);
      if (!isBlockedByExternalScope && !alreadyFocusedInside) {
        const focusables = Array.from(
          container.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [data-tv-focusable]',
          ),
        );
        const target =
          container.querySelector<HTMLElement>(
            '[data-testid="start-button"]',
          ) ??
          focusables.find(isVisible) ??
          focusables[0];
        target?.focus();
      }
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const currentContainer = containerRef.current;
      if (!currentContainer) return;
      const isDown = e.key === 'ArrowDown' || e.code === 'ArrowDown';
      const isUp = e.key === 'ArrowUp' || e.code === 'ArrowUp';
      const isRight = e.key === 'ArrowRight' || e.code === 'ArrowRight';
      const isLeft = e.key === 'ArrowLeft' || e.code === 'ArrowLeft';
      if (!isDown && !isUp && !isRight && !isLeft) return;

      const activeScope = getActiveTvScope();
      if (
        activeScope != null &&
        !currentContainer.contains(activeScope) &&
        !activeScope.contains(currentContainer)
      ) {
        return;
      }
      const active = document.activeElement;
      if (
        active &&
        active !== document.body &&
        !(active instanceof HTMLCanvasElement) &&
        !currentContainer.contains(active)
      ) {
        return;
      }

      const scopeRoot =
        activeScope != null && currentContainer.contains(activeScope)
          ? activeScope
          : currentContainer;
      const items = Array.from(
        scopeRoot.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [data-tv-focusable]',
        ),
      ).filter(isVisible);
      if (!items.length) return;

      const isRtl =
        typeof window.getComputedStyle === 'function'
          ? window.getComputedStyle(scopeRoot).direction === 'rtl'
          : (document.documentElement?.dir || '').toLowerCase() === 'rtl';
      const isNext = isDown || (isRtl ? isLeft : isRight);
      const index = active instanceof HTMLElement ? items.indexOf(active) : -1;
      const step = isNext ? 1 : -1;
      const next =
        index < 0
          ? items[0]
          : items[(index + step + items.length) % items.length];
      e.preventDefault();
      next.focus();
      next.scrollIntoView({block: 'nearest'});
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [containerRef, autoFocus]);
}

/**
 * Opens the referenced `<dialog>` element as a top-layer modal (`showModal()`)
 * and keeps it open while mounted.
 *
 * Sets `closedby="none"` (Chrome 134+, including Android TV WebView) so the
 * browser's `CloseWatcher` does not consume `Escape` / Android TV Back keys or
 * close the dialog on `START` screens, while keeping `cancel` / `close`
 * fallback listeners for engines without `closedby`.
 */
export function useModalDialog(dialogRef: RefObject<HTMLDialogElement>): void {
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    let mounted = true;
    dialog.setAttribute('closedby', 'none');
    const openModal = () => {
      if (!mounted || !dialog.isConnected) return;
      if (typeof dialog.showModal === 'function') {
        const isNativeModal =
          typeof dialog.matches === 'function' && dialog.matches(':modal');
        if (dialog.open && !isNativeModal) {
          dialog.removeAttribute('open');
        }
        if (!dialog.open) {
          try {
            dialog.showModal();
          } catch {
            dialog.setAttribute('open', '');
          }
        }
      } else if (!dialog.open) {
        dialog.setAttribute('open', '');
      }
    };
    const handleCancel = (e: Event) => {
      e.preventDefault();
    };
    const handleClose = () => {
      if (mounted && dialog.isConnected && !dialog.open) {
        openModal();
      }
    };
    dialog.addEventListener('cancel', handleCancel);
    dialog.addEventListener('close', handleClose);
    openModal();
    return () => {
      mounted = false;
      dialog.removeEventListener('cancel', handleCancel);
      dialog.removeEventListener('close', handleClose);
      if (dialog.open) {
        if (typeof dialog.close === 'function') {
          dialog.close();
        } else {
          dialog.removeAttribute('open');
        }
      }
    };
  }, [dialogRef]);
}

/**
 * Full-screen terminal state modal (Start Menu, Pause Screen, Game Over, Victory).
 *
 * Renders a native `<dialog>` opened via `showModal()` in the browser top layer
 * so background canvas and HUD elements are automatically marked `inert`.
 * Because `showModal()` places `<dialog>` in the top layer above all CSS
 * `z-index` stacking contexts, pass any secondary buttons or panels (such as a
 * "Quit to Menu" or "How to Play" button) as `children` inside `<Overlay>`—or
 * use `MenuOverlay`—rather than rendering sibling `z-index` elements outside it.
 */
export function Overlay({
  title,
  description,
  actionLabel,
  onAction,
  icon,
  tone = 'neutral',
  autoFocus = true,
  children,
}: OverlayProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useModalDialog(dialogRef);
  useOverlayFocusNavigation(dialogRef, autoFocus);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      data-overlay-container=""
      data-playground-modal="true"
      className={`fixed inset-0 z-50 m-0 p-0 max-w-none max-h-none w-full h-full border-0 text-inherit backdrop:bg-transparent ${TONE_CLASS[tone]} overflow-y-auto touch-auto`}>
      <div className="min-h-full flex flex-col items-center p-4">
        <div className="m-auto flex flex-col items-center w-full max-w-md">
          <h1
            id={titleId}
            className="text-3xl md:text-5xl font-black mb-4 text-yellow-400 text-center">
            {title}
          </h1>
          {description && (
            <p className="text-lg md:text-2xl mb-8 text-center">
              {description}
            </p>
          )}
          <button
            autoFocus={autoFocus}
            onClick={onAction}
            data-testid="start-button"
            className={`bg-white text-black px-6 md:px-8 py-2 md:py-3 rounded-full font-bold text-lg md:text-xl transition-colors flex items-center gap-2 ${BUTTON_CLASS[tone]}`}>
            {icon}
            {actionLabel}
          </button>
          {children}
        </div>
      </div>
    </dialog>
  );
}

export interface MenuOverlayProps {
  children: React.ReactNode;
  tone?: OverlayTone;
  zIndex?: number;
  autoFocus?: boolean;
  /** Classes of the backdrop. Defaults to the dim of `tone`. */
  backdropClassName?: string;
  /**
   * `card` centres the children in a narrow column. `fill` gives them the
   * whole overlay to lay out themselves.
   */
  layout?: 'card' | 'fill';
}

/**
 * A highly resilient menu wrapper that statically decouples scrolling from flexbox alignment.
 * It strictly avoids the clipping bug on mobile by preventing flex justify-center from being assigned
 * to the overflow-y-auto boundary. Plugs seamlessly into the AI's generation workflows.
 * The inner children should provide their own box styling (e.g., w-full max-w-md bg-slate-900 rounded).
 *
 * Kept as a `zIndex`-positioned `<div role="dialog" aria-modal="true" data-playground-modal="true">`
 * (backed by the host modal containment runtime) rather than a top-layer `showModal()` `<dialog>`,
 * so custom settings panels, confirmation `div`s, or toasts with a higher `zIndex` can still stack
 * above `MenuOverlay` without being trapped underneath the browser top layer.
 */
export function MenuOverlay({
  children,
  tone = 'neutral',
  zIndex = 40,
  autoFocus = true,
  backdropClassName,
  layout = 'card',
}: MenuOverlayProps): React.ReactElement {
  const containerRef = useRef<HTMLDivElement>(null);
  const fallbackTitleId = useId();
  const [titleId, setTitleId] = useState<string | undefined>(undefined);
  useOverlayFocusNavigation(containerRef, autoFocus);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const heading = container.querySelector<HTMLElement>(
      'h1, h2, h3, [role="heading"]',
    );
    if (heading && heading.textContent?.trim()) {
      if (!heading.id) {
        heading.id = fallbackTitleId;
      }
      setTitleId(heading.id);
    } else {
      setTitleId(undefined);
    }
  }, [children, fallbackTitleId]);

  useLayoutEffect(() => {
    const previousActive =
      document.activeElement instanceof HTMLElement &&
      document.activeElement !== document.body
        ? document.activeElement
        : null;
    return () => {
      if (previousActive && previousActive.isConnected) {
        previousActive.focus();
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-label={titleId ? undefined : 'Game menu'}
      data-overlay-container=""
      data-playground-modal="true"
      className={`absolute inset-0 ${backdropClassName ?? TONE_CLASS[tone]} overflow-y-auto touch-auto`}
      style={{zIndex}}>
      {layout === 'fill' ? (
        <div className="min-h-full w-full flex flex-col">{children}</div>
      ) : (
        <div className="min-h-full flex flex-col items-center p-4">
          <div className="m-auto w-full max-w-md flex flex-col items-center">
            {children}
          </div>
        </div>
      )}
    </div>
  );
}

/** Actions that can be triggered by the user. */
export type InputAction =
  | 'left'
  | 'right'
  | 'up'
  | 'down'
  | 'confirm'
  | 'cancel'
  | 'tap';

/** Represents the state of the pointer (mouse or touch). */
export interface PointerState {
  /** The X coordinate of the pointer. */
  x: number;
  /** The Y coordinate of the pointer. */
  y: number;
  /** Whether the pointer is currently pressed down. */
  down: boolean;
}

/** A snapshot of the input state at a specific frame. */
export interface InputSnapshot {
  /** Map of actions to their active state. */
  actions: Record<InputAction, boolean>;
  /** The current state of the pointer. */
  pointer: PointerState;
}

interface LogicalSize {
  width: number;
  height: number;
}

interface AndroidTvWindow extends Window {
  /** Injected by Android TV WebView when the host handles the Back key. */
  canHandleBackKey?: boolean;
}

const ACTION_KEYS: Record<string, InputAction> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
  a: 'left',
  A: 'left',
  KeyA: 'left',
  d: 'right',
  D: 'right',
  KeyD: 'right',
  w: 'up',
  W: 'up',
  KeyW: 'up',
  s: 'down',
  S: 'down',
  KeyS: 'down',
  Enter: 'confirm',
  ' ': 'confirm',
  Space: 'confirm',
  Escape: 'cancel',
};

/**
 * Initializes all input actions to a default 'false' state.
 */
const createEmptyActions = (): Record<InputAction, boolean> => ({
  left: false,
  right: false,
  up: false,
  down: false,
  confirm: false,
  cancel: false,
  tap: false,
});

/**
 * Calculates the pointer's logical X/Y coordinates on the canvas.
 */
const getPointerPosition = (
  event: PointerEvent,
  canvas: HTMLCanvasElement,
  logicalSize?: LogicalSize,
): {x: number; y: number} => {
  const rect = canvas.getBoundingClientRect();
  const width = logicalSize?.width ?? rect.width;
  const height = logicalSize?.height ?? rect.height;
  const x = (event.clientX - rect.left) * (width / rect.width);
  const y = (event.clientY - rect.top) * (height / rect.height);
  return {x, y};
};

/**
 * Hook to capture and manage user input (keyboard and pointer).
 * @param canvasRef Reference to the game canvas element.
 * @param enabled Whether input capture is enabled.
 * @param logicalSize Optional logical size of the canvas for coordinate scaling.
 * @returns A mutable ref containing the current input snapshot.
 */
export const useInput = (
  canvasRef: RefObject<HTMLCanvasElement>,
  enabled = true,
  logicalSize?: LogicalSize,
): MutableRefObject<InputSnapshot> => {
  const inputRef = useRef<InputSnapshot>({
    actions: createEmptyActions(),
    pointer: {x: 0, y: 0, down: false},
  });

  useEffect(() => {
    if (!enabled) {
      inputRef.current.actions = createEmptyActions();
      inputRef.current.pointer = {x: 0, y: 0, down: false};
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      const action = ACTION_KEYS[event.key] ?? ACTION_KEYS[event.code];
      if (!action) return;
      const isArrowOrSpace =
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(
          event.key,
        ) ||
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(
          event.code,
        );
      const isEscapeWithHandshake =
        (event.key === 'Escape' || event.code === 'Escape') &&
        Boolean((window as AndroidTvWindow).canHandleBackKey);
      if (isEscapeWithHandshake) {
        event.preventDefault();
      } else if (isArrowOrSpace) {
        const active = document.activeElement;
        const isUiControlFocused =
          active instanceof HTMLElement &&
          active.matches(
            'button:not([disabled]), [data-tv-focusable], input, select, textarea',
          );
        const hasVisibleOverlayOrModal = Array.from(
          document.querySelectorAll<HTMLElement>(
            '[data-overlay-container], [data-tv-scope]',
          ),
        ).some(isVisible);
        if (!isUiControlFocused && !hasVisibleOverlayOrModal) {
          event.preventDefault();
        }
      }
      inputRef.current.actions[action] = true;
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      const action = ACTION_KEYS[event.key] ?? ACTION_KEYS[event.code];
      if (!action) return;
      inputRef.current.actions[action] = false;
    };

    const canvas = canvasRef.current;
    const handlePointerDown = (event: PointerEvent) => {
      if (!canvas) return;
      try {
        if (
          canvas.isConnected &&
          typeof canvas.setPointerCapture === 'function'
        ) {
          canvas.setPointerCapture(event.pointerId);
        }
      } catch {
        // Ignore InvalidStateError from synthetic or stale pointerIds.
      }
      inputRef.current.pointer = {
        ...getPointerPosition(event, canvas, logicalSize),
        down: true,
      };
      inputRef.current.actions.tap = true;
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (!canvas) return;
      inputRef.current.pointer = {
        ...getPointerPosition(event, canvas, logicalSize),
        down: inputRef.current.pointer.down,
      };
    };

    const handlePointerUp = (event: PointerEvent) => {
      if (!canvas) return;
      try {
        if (
          typeof canvas.releasePointerCapture === 'function' &&
          canvas.hasPointerCapture(event.pointerId)
        ) {
          canvas.releasePointerCapture(event.pointerId);
        }
      } catch {
        // Ignore InvalidStateError when pointer capture was already lost.
      }
      inputRef.current.pointer = {
        ...getPointerPosition(event, canvas, logicalSize),
        down: false,
      };
      inputRef.current.actions.tap = false;
    };

    const handleBlur = () => {
      inputRef.current.actions = createEmptyActions();
      if (inputRef.current.pointer) {
        inputRef.current.pointer.down = false;
      }
      inputRef.current.actions.tap = false;
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        handleBlur();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    if (canvas) {
      canvas.addEventListener('pointerdown', handlePointerDown);
      canvas.addEventListener('pointermove', handlePointerMove);
      canvas.addEventListener('pointerup', handlePointerUp);
      canvas.addEventListener('pointercancel', handlePointerUp);
    }

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('visibilitychange', handleVisibilityChange);

      if (canvas) {
        canvas.removeEventListener('pointerdown', handlePointerDown);
        canvas.removeEventListener('pointermove', handlePointerMove);
        canvas.removeEventListener('pointerup', handlePointerUp);
        canvas.removeEventListener('pointercancel', handlePointerUp);
      }
    };
  }, [canvasRef, enabled]);

  return inputRef;
};

/**
 * audio.ts — procedural sound effects via the Web Audio API.
 *
 * No asset files, no network: every sound is synthesized on the fly. Import the
 * shared `gameAudio` singleton, insert required SFX methods, and call them:
 *
 *   import { gameAudio } from './utils/helper';
 *
 *   // After inserting playArcadeLaser:
 *   gameAudio.playArcadeLaser();         // on shoot
 *
 * Autoplay: browsers block audio until the first user gesture. This module
 * unlocks itself on the first pointer/key/touch event, and every play call also
 * resumes the context — so it is safe to call any method at any time; calls made
 * before the first interaction simply no-op instead of throwing.
 *
 * Volume & mute are global (master): gameAudio.setVolume(0.4),
 * gameAudio.toggleMute().
 */

interface Beat {
  ctx: AudioContext;
  out: GainNode;
  now: number;
}

const UNLOCK_EVENTS = [
  'pointerdown',
  'keydown',
  'touchstart',
  'touchend',
  'click',
] as const;

function isResumableAudioState(state: AudioContextState): boolean {
  return state !== 'running' && state !== 'closed';
}

function isInterruptedAudioState(state: AudioContextState): boolean {
  // iOS Safari emits 'interrupted' on background/calls, omitted from lib.dom.d.ts.
  return (state as string) === 'interrupted';
}

function isDocumentHidden(): boolean {
  return typeof document !== 'undefined' && document.hidden;
}

function kickstartSilentAudio(ctx: AudioContext): void {
  try {
    const silent = ctx.createBuffer(1, 1, 22050);
    const src = ctx.createBufferSource();
    src.buffer = silent;
    src.connect(ctx.destination);
    src.start(0);
  } catch {
    // Ignore silent unlock kickstart errors.
  }
}

const MAJOR_SCALE_ST = [0, 2, 4, 5, 7, 9, 11, 12] as const;
const CHORD_LADDER: ReadonlyArray<readonly number[]> = [
  [261.63, 329.63, 392.0, 523.25], // C major (I)
  [349.23, 440.0, 523.25, 698.46], // F major (IV)
  [392.0, 493.88, 587.33, 783.99], // G major (V)
  [523.25, 659.25, 739.99, 783.99, 1046.5], // C Lydian octave shimmer
];

function transpose(freq: number, semitones: number): number {
  return freq * Math.pow(2, semitones / 12);
}

class GameAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxMaster: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private warmCeiling: BiquadFilterNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private shimmerSend: GainNode | null = null;
  private muted = false; // SFX muted
  private volume = 0.6; // master volume, 0..1
  private unlockCleanup: (() => void) | null = null;
  private suspendedByHidden = false;
  private cooldowns: Record<string, number> = {};
  private duckListener: ((factor: number, durationMs: number) => void) | null =
    null;

  constructor() {
    if (
      typeof window !== 'undefined' &&
      typeof window.addEventListener === 'function'
    ) {
      window.addEventListener('playground-mute', (e: Event) => {
        const customEvent = e as CustomEvent<{muted?: boolean}>;
        if (typeof customEvent.detail?.muted === 'boolean') {
          this.setMuted(customEvent.detail.muted);
        }
      });
    }
    if (
      typeof document !== 'undefined' &&
      typeof document.addEventListener === 'function'
    ) {
      document.addEventListener('visibilitychange', () =>
        this.handleVisibilityChange(),
      );
    }
  }

  private handleVisibilityChange(): void {
    if (!this.ctx || this.ctx.state === 'closed') return;
    if (document.hidden) {
      if (this.ctx.state === 'running') {
        this.suspendedByHidden = true;
        this.suspendAndReconcile(this.ctx);
      } else if (!this.muted && isInterruptedAudioState(this.ctx.state)) {
        this.suspendedByHidden = true;
      }
      return;
    }
    const shouldResume =
      this.suspendedByHidden || isInterruptedAudioState(this.ctx.state);
    this.suspendedByHidden = false;
    if (shouldResume && isResumableAudioState(this.ctx.state) && !this.muted) {
      this.resumeWithUnlock(this.ctx);
    }
  }

  private suspendAndReconcile(ctx: AudioContext): void {
    if (!this.muted && isDocumentHidden()) {
      this.suspendedByHidden = true;
    }
    void ctx
      .suspend()
      .then(() => {
        if (
          this.ctx !== ctx ||
          !isResumableAudioState(ctx.state) ||
          this.muted
        ) {
          return;
        }
        if (isDocumentHidden()) {
          this.suspendedByHidden = true;
          return;
        }
        this.suspendedByHidden = false;
        this.resumeWithUnlock(ctx);
      })
      .catch(() => {
        // Ignore suspend() failures on closing or unsupported AudioContexts.
      });
  }

  private reconcilePostResume(
    ctx: AudioContext,
    onInvalid: () => void,
  ): boolean {
    if (this.ctx !== ctx || ctx.state === 'closed') {
      onInvalid();
      return false;
    }
    const isHidden = isDocumentHidden();
    if (this.muted || isHidden) {
      if (!this.muted && isHidden) {
        this.suspendedByHidden = true;
      }
      if (ctx.state === 'running') {
        this.suspendAndReconcile(ctx);
      }
      return false;
    }
    return true;
  }

  private resumeWithUnlock(ctx: AudioContext): void {
    if (
      this.ctx !== ctx ||
      ctx.state === 'closed' ||
      this.muted ||
      isDocumentHidden()
    ) {
      return;
    }
    if (isResumableAudioState(ctx.state)) {
      this.attachUnlock();
    }
    void ctx
      .resume()
      .then(() => {
        if (this.reconcilePostResume(ctx, () => this.unlockCleanup?.())) {
          if (ctx.state === 'running') {
            this.unlockCleanup?.();
          }
        }
      })
      .catch(() => {
        // Autoplay policy blocks AudioContext.resume() until a user gesture.
        if (this.ctx !== ctx || ctx.state === 'closed') {
          this.unlockCleanup?.();
        }
      });
  }

  // --- Context lifecycle -----------------------------------------------------

  /**
   * Lazily create the AudioContext + master gain on first use. Returns null when
   * Web Audio is unavailable (e.g. during SSR), in which case all play calls
   * become no-ops.
   */
  private ensure(): AudioContext | null {
    if (this.ctx) return this.ctx;
    if (typeof window === 'undefined') return null;

    const Ctor =
      window.AudioContext ||
      (window as unknown as {webkitAudioContext?: typeof AudioContext})
        .webkitAudioContext;
    if (!Ctor) {
      console.warn('[audio] Web Audio API not supported');
      return null;
    }

    this.ctx = new Ctor();
    this.master = this.ctx.createGain();
    this.sfxMaster = this.ctx.createGain();
    this.sfxBus = this.ctx.createGain();

    // Warm gentle lowpass ceiling so highs sparkle cleanly without piercing
    this.warmCeiling = this.ctx.createBiquadFilter();
    this.warmCeiling.type = 'lowpass';
    this.warmCeiling.frequency.setValueAtTime(6400, this.ctx.currentTime);
    this.warmCeiling.Q.setValueAtTime(0.65, this.ctx.currentTime);

    // Gentle glue compressor to keep overlapping chimes silky and zero-clipping
    this.compressor = this.ctx.createDynamicsCompressor();
    this.compressor.threshold.setValueAtTime(-14, this.ctx.currentTime);
    this.compressor.knee.setValueAtTime(18, this.ctx.currentTime);
    this.compressor.ratio.setValueAtTime(4, this.ctx.currentTime);
    this.compressor.attack.setValueAtTime(0.004, this.ctx.currentTime);
    this.compressor.release.setValueAtTime(0.18, this.ctx.currentTime);

    // Subtle shimmering micro-delay tail bus for reward chimes & fanfares
    this.shimmerSend = this.ctx.createGain();
    const delay = this.ctx.createDelay(0.5);
    delay.delayTime.setValueAtTime(0.115, this.ctx.currentTime);
    const delayLP = this.ctx.createBiquadFilter();
    delayLP.type = 'lowpass';
    delayLP.frequency.setValueAtTime(3400, this.ctx.currentTime);
    const feedback = this.ctx.createGain();
    feedback.gain.setValueAtTime(0.24, this.ctx.currentTime);
    const shimmerReturn = this.ctx.createGain();
    shimmerReturn.gain.setValueAtTime(0.22, this.ctx.currentTime);

    this.shimmerSend.connect(delay);
    delay.connect(delayLP);
    delayLP.connect(feedback);
    feedback.connect(delay);
    delayLP.connect(shimmerReturn);
    shimmerReturn.connect(this.warmCeiling);

    this.sfxBus.connect(this.warmCeiling);
    this.warmCeiling.connect(this.compressor);
    this.compressor.connect(this.sfxMaster);
    this.sfxMaster.connect(this.master);
    this.master.connect(this.ctx.destination);

    this.master.gain.setValueAtTime(this.volume, this.ctx.currentTime);
    this.sfxMaster.gain.setValueAtTime(
      this.muted ? 0 : 1,
      this.ctx.currentTime,
    );
    if (!this.muted && !isDocumentHidden()) {
      if (isResumableAudioState(this.ctx.state)) {
        this.attachUnlock();
      }
    } else if (this.ctx.state === 'running') {
      this.suspendAndReconcile(this.ctx);
    }
    return this.ctx;
  }

  /** Resumes the context on the first user gesture (one-shot, iOS Safari safe). */
  private attachUnlock() {
    if (
      typeof window === 'undefined' ||
      !this.ctx ||
      this.ctx.state === 'closed'
    ) {
      return;
    }
    if (this.unlockCleanup) {
      return;
    }
    const ctx = this.ctx;
    const cleanup = () => {
      for (const ev of UNLOCK_EVENTS) {
        window.removeEventListener(ev, unlock);
      }
      if (this.unlockCleanup === cleanup) {
        this.unlockCleanup = null;
      }
    };
    const unlock = () => {
      if (
        this.ctx !== ctx ||
        ctx.state === 'running' ||
        ctx.state === 'closed'
      ) {
        cleanup();
        return;
      }
      if (this.muted || isDocumentHidden()) {
        return;
      }
      kickstartSilentAudio(ctx);
      void ctx
        .resume()
        .then(() => {
          if (this.reconcilePostResume(ctx, cleanup)) {
            if (ctx.state === 'running') cleanup();
          }
        })
        .catch(() => {
          // Autoplay policy blocks AudioContext.resume() until a user gesture.
          if (this.ctx !== ctx || ctx.state === 'closed') cleanup();
        });
    };
    this.unlockCleanup = cleanup;
    for (const ev of UNLOCK_EVENTS) {
      window.addEventListener(ev, unlock, {passive: true});
    }
  }

  /**
   * Manually resumes the context — call from a click handler if needed.
   * No-ops while muted or `document.hidden` is true.
   */
  resume() {
    if (this.muted || isDocumentHidden()) {
      return;
    }
    const ctx = this.ensure();
    if (ctx && isResumableAudioState(ctx.state)) {
      this.resumeWithUnlock(ctx);
    }
  }

  /** Prepares to play a one-shot. Returns null when muted, hidden, or unavailable. */
  private begin(): Beat | null {
    if (this.muted || isDocumentHidden()) {
      return null;
    }
    const ctx = this.ensure();
    const out = this.sfxBus ?? this.sfxMaster;
    if (!ctx || !out) return null;
    if (isResumableAudioState(ctx.state)) {
      this.resumeWithUnlock(ctx);
    }
    return {ctx, out, now: ctx.currentTime};
  }

  /** Registers a callback to smoothly duck background music during major fanfares. */
  setDuckListener(fn: ((factor: number, durationMs: number) => void) | null) {
    this.duckListener = fn;
  }

  private duckBgm(factor = 0.35, durationMs = 750) {
    if (this.muted || isDocumentHidden()) return;
    this.duckListener?.(factor, durationMs);
  }

  /** Per-cue cooldown guard to stop rapid events from spamming or clipping. */
  private allowCue(key: string, minIntervalMs: number): boolean {
    const nowMs =
      typeof performance !== 'undefined' ? performance.now() : Date.now();
    const prev = this.cooldowns[key] ?? -Infinity;
    if (nowMs - prev < minIntervalMs) return false;
    this.cooldowns[key] = nowMs;
    return true;
  }

  // --- Master controls -------------------------------------------------------

  /** Set master volume (0..1). Affects SFX. */
  setVolume(v: number) {
    if (!Number.isFinite(v)) return;
    this.volume = Math.max(0, Math.min(1, v));
    if (
      this.master &&
      this.ctx &&
      !this.muted &&
      Number.isFinite(this.ctx.currentTime)
    ) {
      this.master.gain.setValueAtTime(
        this.volume,
        Math.max(0, this.ctx.currentTime),
      );
    }
  }

  /** Toggle global SFX mute. Returns the new muted state. */
  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.sfxMaster && this.ctx && Number.isFinite(this.ctx.currentTime)) {
      this.sfxMaster.gain.setValueAtTime(
        muted ? 0 : 1,
        Math.max(0, this.ctx.currentTime),
      );
    }
    if (!this.ctx || this.ctx.state === 'closed') return;
    if (muted) {
      this.suspendedByHidden = false;
      if (this.ctx.state === 'running') {
        this.suspendAndReconcile(this.ctx);
      }
      return;
    }
    if (isResumableAudioState(this.ctx.state)) {
      if (isDocumentHidden()) {
        this.suspendedByHidden = true;
        return;
      }
      this.suspendedByHidden = false;
      this.resumeWithUnlock(this.ctx);
    }
  }

  getMuteState(): boolean {
    return this.muted;
  }

  // --- Synthesis helpers -----------------------------------------------------

  /** Schedule one enveloped oscillator. */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  private blip(
    b: Beat,
    at: number,
    o: {
      freq: number;
      freqTo?: number;
      dur: number;
      type?: OscillatorType;
      gain?: number;
      glide?: 'exp' | 'lin';
    },
  ) {
    if (
      !Number.isFinite(at) ||
      !Number.isFinite(o.freq) ||
      !Number.isFinite(o.dur) ||
      o.dur <= 0
    ) {
      return;
    }
    const {ctx, out} = b;
    const startAt = Math.max(0, at);
    const dur = o.dur;
    const isLinear = (o.glide ?? 'exp') === 'lin';
    const startFreq = isLinear ? o.freq : Math.max(1, o.freq);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();

    osc.type = o.type ?? 'square';
    osc.frequency.setValueAtTime(startFreq, startAt);
    if (o.freqTo !== undefined && Number.isFinite(o.freqTo)) {
      if (isLinear) {
        osc.frequency.linearRampToValueAtTime(o.freqTo, startAt + dur);
      } else {
        // Exponential ramps cannot target <= 0.
        osc.frequency.exponentialRampToValueAtTime(
          Math.max(1, o.freqTo),
          startAt + dur,
        );
      }
    }

    const peak =
      o.gain !== undefined && Number.isFinite(o.gain)
        ? Math.max(0.0001, o.gain)
        : 0.15;
    g.gain.setValueAtTime(peak, startAt);
    g.gain.exponentialRampToValueAtTime(0.0001, startAt + dur);

    osc.connect(g);
    g.connect(out);
    osc.start(startAt);
    osc.stop(startAt + dur + 0.02);
  }

  /** Schedule a filtered white-noise burst (impacts, explosions). */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  private noiseBurst(
    b: Beat,
    at: number,
    o: {dur: number; gain?: number; from?: number; to?: number},
  ) {
    if (!Number.isFinite(at) || !Number.isFinite(o.dur) || o.dur <= 0) {
      return;
    }
    const {ctx, out} = b;
    const startAt = Math.max(0, at);
    const dur = o.dur;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const fromFreq =
      o.from !== undefined && Number.isFinite(o.from)
        ? Math.max(1, o.from)
        : 1000;
    const toFreq =
      o.to !== undefined && Number.isFinite(o.to) ? Math.max(1, o.to) : 80;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(fromFreq, startAt);
    filter.frequency.exponentialRampToValueAtTime(toFreq, startAt + dur);

    const peak =
      o.gain !== undefined && Number.isFinite(o.gain)
        ? Math.max(0.0001, o.gain)
        : 0.18;
    const g = ctx.createGain();
    g.gain.setValueAtTime(peak, startAt);
    g.gain.exponentialRampToValueAtTime(0.0001, startAt + dur);

    src.connect(filter);
    filter.connect(g);
    g.connect(out);
    src.start(startAt);
    src.stop(startAt + dur);
  }

  /** Small random multiplier so rapid-fire sounds don't feel robotic. */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  private vary(amount = 0.05): number {
    return 1 + (Math.random() * 2 - 1) * amount;
  }

  /** Smoothly enveloped tone with optional per-voice lowpass and shimmer send. */
  private softTone(
    b: Beat,
    at: number,
    o: {
      freq: number;
      freqTo?: number;
      dur: number;
      type?: OscillatorType;
      gain?: number;
      attack?: number;
      filterHz?: number;
      q?: number;
      shimmer?: number;
    },
  ) {
    if (
      !Number.isFinite(at) ||
      !Number.isFinite(o.freq) ||
      !Number.isFinite(o.dur) ||
      o.dur <= 0
    ) {
      return;
    }
    const {ctx, out} = b;
    const startAt = Math.max(0, at);
    const dur = o.dur;
    const atk = Math.min(dur * 0.35, Math.max(0.002, o.attack ?? 0.006));
    const peak = Math.max(0.0002, o.gain ?? 0.1);

    const osc = ctx.createOscillator();
    osc.type = o.type ?? 'triangle';
    osc.frequency.setValueAtTime(Math.max(1, o.freq), startAt);
    if (o.freqTo !== undefined && Number.isFinite(o.freqTo)) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(1, o.freqTo),
        startAt + dur,
      );
    }

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, startAt);
    g.gain.linearRampToValueAtTime(peak, startAt + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, startAt + dur);

    let dest: AudioNode = g;
    if (o.filterHz !== undefined && Number.isFinite(o.filterHz)) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(Math.max(80, o.filterHz), startAt);
      f.Q.setValueAtTime(o.q ?? 0.8, startAt);
      osc.connect(f);
      f.connect(g);
    } else {
      osc.connect(g);
    }

    dest.connect(out);
    if (o.shimmer && o.shimmer > 0 && this.shimmerSend) {
      const sendG = ctx.createGain();
      sendG.gain.setValueAtTime(o.shimmer, startAt);
      dest.connect(sendG);
      sendG.connect(this.shimmerSend);
    }

    osc.start(startAt);
    osc.stop(startAt + dur + 0.03);
  }

  /** Bright, sparkling major-key chime note (triangle + sine + bell overtone). */
  private bellNote(
    b: Beat,
    at: number,
    freq: number,
    dur = 0.24,
    gain = 0.09,
    shimmer = 0.28,
  ) {
    this.softTone(b, at, {
      type: 'triangle',
      freq,
      dur,
      gain: gain * 0.72,
      attack: 0.004,
      filterHz: Math.min(5200, freq * 4.5),
      shimmer,
    });
    this.softTone(b, at, {
      type: 'sine',
      freq,
      dur: dur * 1.15,
      gain: gain * 0.65,
      attack: 0.003,
      shimmer: shimmer * 0.8,
    });
    // Subtle bell harmonic overtone (fast decay, zero harshness)
    this.softTone(b, at, {
      type: 'sine',
      freq: freq * 2,
      dur: dur * 0.42,
      gain: gain * 0.22,
      attack: 0.002,
      shimmer: shimmer * 0.6,
    });
  }

  /** Warm, muted woody/marimba pluck for neutral hints and gentle warnings. */
  private woodPluck(
    b: Beat,
    at: number,
    freq: number,
    dur = 0.14,
    gain = 0.11,
    filterHz = 1100,
  ) {
    this.softTone(b, at, {
      type: 'triangle',
      freq: freq * 1.02,
      freqTo: freq,
      dur,
      gain,
      attack: 0.004,
      filterHz,
      q: 1.1,
    });
    this.softTone(b, at, {
      type: 'sine',
      freq,
      dur: dur * 0.85,
      gain: gain * 0.55,
      attack: 0.003,
    });
  }

  /** Crisp tactile mechanical click / switch / snip transient. */
  private mechClick(b: Beat, at: number, pitch = 1100, gain = 0.065) {
    this.softTone(b, at, {
      type: 'triangle',
      freq: pitch,
      freqTo: pitch * 0.38,
      dur: 0.026,
      gain,
      attack: 0.001,
      filterHz: 3200,
    });
    this.noiseBurst(b, at, {
      dur: 0.022,
      gain: gain * 0.55,
      from: Math.min(4800, pitch * 2.4),
      to: 700,
    });
  }

  /** Staggered or block chord helper. */
  private chord(
    b: Beat,
    at: number,
    freqs: readonly number[],
    dur: number,
    gain: number,
    opts?: {stagger?: number; type?: OscillatorType; filterHz?: number; shimmer?: number},
  ) {
    const stagger = opts?.stagger ?? 0;
    freqs.forEach((f, i) => {
      this.softTone(b, at + i * stagger, {
        type: opts?.type ?? 'triangle',
        freq: f,
        dur,
        gain,
        attack: 0.008,
        filterHz: opts?.filterHz ?? 3200,
        shimmer: opts?.shimmer ?? 0.25,
      });
    });
  }

  // --- Sound effects ---------------------------------------------------------

  /** Generic one-shot tone — escape hatch for custom blips. */
  playTone(o: {
    type?: OscillatorType;
    freq: number;
    freqTo?: number;
    dur?: number;
    gain?: number;
  }) {
    const b = this.begin();
    if (!b) return;
    this.softTone(b, b.now, {
      type: o.type ?? 'triangle',
      freq: o.freq,
      freqTo: o.freqTo,
      dur: o.dur ?? 0.15,
      gain: o.gain ?? 0.09,
    });
  }

  // INSERT_SFX_HERE

  /** Crisp, tactile UI button click. */
  playCrispClick() {
    if (!this.allowCue('click', 28)) return;
    const b = this.begin();
    if (!b) return;
    const v = this.vary(0.03);
    this.mechClick(b, b.now, 1280 * v, 0.055);
  }

  /** Subtle quiet hover micro-ping (rate-limited). */
  playHoverMicroTone() {
    if (!this.allowCue('hover', 50)) return;
    const b = this.begin();
    if (!b) return;
    const v = this.vary(0.025);
    this.softTone(b, b.now, {
      type: 'sine',
      freq: 920 * v,
      dur: 0.038,
      gain: 0.032,
      attack: 0.004,
      shimmer: 0.12,
    });
  }

  /** Tactile confirmation chime (rising major fifth). */
  playConfirmSelect() {
    const b = this.begin();
    if (!b) return;
    this.bellNote(b, b.now, 523.25, 0.15, 0.075, 0.2);
    this.bellNote(b, b.now + 0.065, 783.99, 0.24, 0.09, 0.28);
  }

  /** Friendly muted low woody double-tap (never harsh/buzzy). */
  playErrorBuzz() {
    if (!this.allowCue('blocked', 70)) return;
    const b = this.begin();
    if (!b) return;
    this.woodPluck(b, b.now, 293.66, 0.095, 0.11, 680); // D4
    this.woodPluck(b, b.now + 0.085, 233.08, 0.135, 0.12, 620); // Bb3
  }

  /** Equipping a module card — softly pitch-scaled tactile click. */
  playEquipTick(index = 0) {
    if (!this.allowCue('equip', 35)) return;
    const b = this.begin();
    if (!b) return;
    const st = MAJOR_SCALE_ST[Math.abs(index) % MAJOR_SCALE_ST.length];
    const f = transpose(523.25, st);
    this.mechClick(b, b.now, 1450, 0.05);
    this.softTone(b, b.now + 0.01, {
      type: 'sine',
      freq: f,
      dur: 0.09,
      gain: 0.06,
      attack: 0.003,
      shimmer: 0.15,
    });
  }

  /** Node focus cycling — airy quiet pitch-indexed tick. */
  playFocusTick(index = 0) {
    if (!this.allowCue('focus', 45)) return;
    const b = this.begin();
    if (!b) return;
    const st = MAJOR_SCALE_ST[Math.abs(index) % 5];
    this.softTone(b, b.now, {
      type: 'sine',
      freq: transpose(659.25, st),
      dur: 0.045,
      gain: 0.04,
      attack: 0.003,
    });
  }

  /** Magnetic port snap feedback (valid harmonic tick vs muffled tap). */
  playPortSnap(valid: boolean) {
    if (!this.allowCue(valid ? 'snap_ok' : 'snap_bad', 55)) return;
    const b = this.begin();
    if (!b) return;
    if (valid) {
      this.softTone(b, b.now, {
        type: 'triangle',
        freq: 1046.5,
        dur: 0.055,
        gain: 0.048,
        attack: 0.002,
        filterHz: 4200,
        shimmer: 0.16,
      });
      this.softTone(b, b.now, {
        type: 'sine',
        freq: 1567.98,
        dur: 0.06,
        gain: 0.025,
        attack: 0.002,
      });
    } else {
      this.woodPluck(b, b.now, 196.0, 0.065, 0.065, 520);
    }
  }

  /** Tactile rewind pluck for Undo. */
  playUndoRewind() {
    if (!this.allowCue('undo', 45)) return;
    const b = this.begin();
    if (!b) return;
    this.woodPluck(b, b.now, 440.0, 0.075, 0.07, 1300);
    this.woodPluck(b, b.now + 0.045, 349.23, 0.085, 0.065, 1100);
    this.woodPluck(b, b.now + 0.09, 293.66, 0.11, 0.06, 950);
  }

  /** Truthful cable cut audio reflecting graph delta. */
  playCableCut(outcome: 'fault' | 'neutral' | 'harmful', streak = 0) {
    const b = this.begin();
    if (!b) return;
    if (outcome === 'fault') {
      // Metallic snip + rising major-key coin/chime micro-fanfare stepping with streak
      this.mechClick(b, b.now, 2100, 0.08);
      this.noiseBurst(b, b.now, {dur: 0.055, gain: 0.065, from: 3200, to: 1100});
      const step = Math.min(streak, MAJOR_SCALE_ST.length - 1);
      const root = transpose(587.33, MAJOR_SCALE_ST[step]); // D5 climbing up major scale
      this.bellNote(b, b.now + 0.025, root, 0.16, 0.085, 0.25);
      this.bellNote(b, b.now + 0.095, transpose(root, 4), 0.18, 0.085, 0.3);
      this.bellNote(b, b.now + 0.16, transpose(root, 7), 0.3, 0.105, 0.38);
      return;
    }
    // Neutral / healthy edge cut: soft damped click + gentle unresolved low-mid hint
    this.mechClick(b, b.now, 880, 0.055);
    this.woodPluck(b, b.now + 0.035, 329.63, 0.11, 0.09, 900); // E4
    this.woodPluck(b, b.now + 0.125, 293.66, 0.15, 0.095, 780); // D4
  }

  /** Truthful cable reconnect/rewire audio reflecting graph delta. */
  playCableRewire(outcome: 'improve' | 'neutral' | 'risky', streak = 0) {
    const b = this.begin();
    if (!b) return;
    if (outcome === 'improve') {
      // Magnetic lock + bright rising major triad chime
      this.mechClick(b, b.now, 1520, 0.065);
      const st = MAJOR_SCALE_ST[Math.min(streak, 5)];
      const root = transpose(523.25, st);
      this.bellNote(b, b.now + 0.02, root, 0.17, 0.085, 0.24);
      this.bellNote(b, b.now + 0.08, transpose(root, 4), 0.2, 0.09, 0.3);
      this.bellNote(b, b.now + 0.145, transpose(root, 7), 0.32, 0.105, 0.36);
      return;
    }
    if (outcome === 'risky') {
      // Soft muted suspended 2nd / descending minor nudge (non-annoying warning)
      this.mechClick(b, b.now, 740, 0.045);
      this.woodPluck(b, b.now + 0.03, 349.23, 0.12, 0.085, 860); // F4
      this.woodPluck(b, b.now + 0.095, 311.13, 0.18, 0.09, 760); // Eb4
      this.softTone(b, b.now + 0.03, {
        type: 'sine',
        freq: 392.0,
        dur: 0.19,
        gain: 0.032,
        attack: 0.015,
        filterHz: 850,
      });
      return;
    }
    // Neutral valid connection: relay click + soft open 5th ping
    this.mechClick(b, b.now, 1180, 0.055);
    this.softTone(b, b.now + 0.025, {
      type: 'triangle',
      freq: 392.0,
      dur: 0.14,
      gain: 0.06,
      attack: 0.005,
      filterHz: 1800,
    });
    this.softTone(b, b.now + 0.075, {
      type: 'sine',
      freq: 587.33,
      dur: 0.18,
      gain: 0.06,
      attack: 0.005,
      shimmer: 0.18,
    });
  }

  /** Truthful module placement audio reflecting socket validity & graph readiness. */
  playModulePlace(
    outcome: 'effective' | 'neutral' | 'blocked',
    readiness = 0,
  ) {
    const b = this.begin();
    if (!b) return;
    if (outcome === 'blocked') {
      // Friendly low woody marimba double-tap
      this.woodPluck(b, b.now, 261.63, 0.09, 0.11, 660); // C4
      this.woodPluck(b, b.now + 0.085, 220.0, 0.13, 0.115, 580); // A3
      return;
    }
    // Crisp mechanical latch + damped seat thump
    this.mechClick(b, b.now, 1380, 0.07);
    this.softTone(b, b.now, {
      type: 'sine',
      freq: 145,
      freqTo: 72,
      dur: 0.085,
      gain: 0.12,
      attack: 0.002,
    });
    if (outcome === 'effective') {
      // Uplifting bonus-item catch jingle rising toward Golden Path
      const liftSt = Math.round(Math.max(0, Math.min(1, readiness)) * 5);
      const root = transpose(523.25, MAJOR_SCALE_ST[liftSt] ?? 0);
      this.bellNote(b, b.now + 0.03, root, 0.15, 0.085, 0.25);
      this.bellNote(b, b.now + 0.085, transpose(root, 4), 0.16, 0.085, 0.28);
      this.bellNote(b, b.now + 0.14, transpose(root, 7), 0.19, 0.095, 0.34);
      this.bellNote(b, b.now + 0.195, transpose(root, 14), 0.36, 0.1, 0.42); // Maj 9th sparkle!
      if (readiness >= 0.99) {
        this.duckBgm(0.55, 550);
      }
      return;
    }
    // Neutral valid install: calm muted neutral 5th
    this.woodPluck(b, b.now + 0.035, 329.63, 0.13, 0.075, 1400);
    this.woodPluck(b, b.now + 0.09, 493.88, 0.17, 0.07, 1500);
  }

  /** Removing / refunding a module card. */
  playModuleRemove() {
    const b = this.begin();
    if (!b) return;
    this.mechClick(b, b.now, 900, 0.05);
    this.woodPluck(b, b.now + 0.02, 493.88, 0.08, 0.07, 1300);
    this.woodPluck(b, b.now + 0.07, 329.63, 0.12, 0.07, 1100);
  }

  /** Satisfying hardware Circuit Breaker switch flip + harmonic ping. */
  playCircuitBreakerFlip(breaker: 1 | 2) {
    const b = this.begin();
    if (!b) return;
    this.duckBgm(0.55, 520);
    // Mechanical relay snap
    this.mechClick(b, b.now, 1650, 0.085);
    this.softTone(b, b.now, {
      type: 'triangle',
      freq: 120,
      freqTo: 52,
      dur: 0.09,
      gain: 0.14,
      attack: 0.002,
      filterHz: 320,
    });
    // Rising octave-fifth confirmation ping
    const base = breaker === 1 ? 329.63 : 392.0; // E4 for CB1, G4 for CB2
    this.bellNote(b, b.now + 0.045, base, 0.2, 0.075, 0.22);
    this.bellNote(b, b.now + 0.1, transpose(base, 7), 0.24, 0.085, 0.28);
    this.bellNote(b, b.now + 0.16, transpose(base, 12), 0.38, 0.095, 0.38);
  }

  /** Semantic Vise probe result — sparkling coin chime combo vs warm hint. */
  playSemanticProbeResult(ok: boolean, combo = 0) {
    const b = this.begin();
    if (!b) return;
    if (ok) {
      const st = MAJOR_SCALE_ST[Math.min(combo, MAJOR_SCALE_ST.length - 1)];
      const root = transpose(659.25, st);
      this.bellNote(b, b.now, root, 0.12, 0.095, 0.26);
      this.bellNote(b, b.now + 0.07, transpose(root, 5), 0.28, 0.11, 0.38);
      return;
    }
    // Warm gentle muted unresolved interval
    this.woodPluck(b, b.now, 349.23, 0.13, 0.09, 860);
    this.woodPluck(b, b.now + 0.09, 329.63, 0.18, 0.09, 760);
  }

  /** Subtle tap when Semantic Vise bonus window hits 0s. */
  playSemanticTimeoutHint() {
    if (!this.allowCue('sem_to', 500)) return;
    const b = this.begin();
    if (!b) return;
    this.woodPluck(b, b.now, 311.13, 0.12, 0.06, 700);
  }

  /** Forensic Diff Audit genuine defect discovery rising chime + completion chord. */
  playDiffFinding(foundCount: number, totalCount: number) {
    const b = this.begin();
    if (!b) return;
    const idx = Math.max(0, Math.min(CHORD_LADDER.length - 1, foundCount - 1));
    const chordFreqs = CHORD_LADDER[idx];
    this.bellNote(b, b.now, chordFreqs[1] * 1.5, 0.14, 0.085, 0.26);
    this.bellNote(b, b.now + 0.065, chordFreqs[2] * 1.5, 0.2, 0.095, 0.32);
    if (foundCount >= totalCount && totalCount > 0) {
      // Celebratory completion resolution!
      this.duckBgm(0.42, 850);
      const res = [523.25, 659.25, 783.99, 1046.5];
      res.forEach((f, i) => {
        this.bellNote(b, b.now + 0.16 + i * 0.055, f, 0.42, 0.085, 0.4);
      });
    }
  }

  /** Soft woody clue-check interval when tapping a clean/safe diff line. */
  playDiffCleanCheck() {
    if (!this.allowCue('diff_clean', 60)) return;
    const b = this.begin();
    if (!b) return;
    this.woodPluck(b, b.now, 293.66, 0.08, 0.075, 920);
    this.woodPluck(b, b.now + 0.065, 261.63, 0.11, 0.07, 820);
  }

  /** Live Simulation passing tick ascending major-key harmonic ladder 1 -> 2 -> 3 -> 4. */
  playSimTickPass(tick: number, totalTicks: number) {
    const b = this.begin();
    if (!b) return;
    const idx = Math.max(
      0,
      Math.min(
        CHORD_LADDER.length - 1,
        Math.floor(((tick - 1) / Math.max(1, totalTicks - 1)) * (CHORD_LADDER.length - 1)),
      ),
    );
    const ladderChord = CHORD_LADDER[idx];
    this.bellNote(b, b.now, ladderChord[0] * 1.5, 0.16, 0.075, 0.24);
    this.bellNote(b, b.now + 0.055, ladderChord[1] * 1.5, 0.18, 0.08, 0.28);
    if (tick >= totalTicks) {
      this.bellNote(b, b.now + 0.11, ladderChord[2] * 1.5, 0.24, 0.09, 0.34);
      this.bellNote(b, b.now + 0.165, ladderChord[ladderChord.length - 1], 0.38, 0.1, 0.42);
    }
  }

  /** Subtle warm muted pulsing suspended fifth for amber latency ticks. */
  playSimTickWarn() {
    const b = this.begin();
    if (!b) return;
    this.chord(b, b.now, [293.66, 329.63, 440.0], 0.24, 0.055, {
      type: 'triangle',
      filterHz: 1150,
      shimmer: 0.14,
    });
  }

  /** Muffled low sub-thud + soft descending suspended alert chime (clear urgency, never grating). */
  playSimTickFault() {
    const b = this.begin();
    if (!b) return;
    this.softTone(b, b.now, {
      type: 'sine',
      freq: 98,
      freqTo: 42,
      dur: 0.22,
      gain: 0.16,
      attack: 0.004,
    });
    this.woodPluck(b, b.now + 0.03, 392.0, 0.14, 0.08, 920); // G4
    this.woodPluck(b, b.now + 0.11, 349.23, 0.16, 0.08, 820); // F4
    this.woodPluck(b, b.now + 0.19, 261.63, 0.22, 0.085, 700); // C4
  }

  /** Rate-limited subtle sparkling micro-ping when Prompt Shield / Tool Proxy deflects a packet. */
  playPacketDeflect() {
    if (!this.allowCue('deflect', 115)) return;
    const b = this.begin();
    if (!b) return;
    const v = this.vary(0.06);
    this.softTone(b, b.now, {
      type: 'sine',
      freq: 1318.51 * v,
      freqTo: 1567.98 * v,
      dur: 0.075,
      gain: 0.042,
      attack: 0.002,
      shimmer: 0.28,
    });
    this.softTone(b, b.now + 0.02, {
      type: 'triangle',
      freq: 2093.0 * v,
      dur: 0.065,
      gain: 0.024,
      attack: 0.002,
      filterHz: 4600,
    });
  }

  /** Governance Tradeoff confirmation chord weighted by stability vs risk. */
  playTradeoffPick(optimal: boolean) {
    const b = this.begin();
    if (!b) return;
    if (optimal) {
      this.duckBgm(0.38, 900);
      const notes = [261.63, 392.0, 493.88, 587.33, 783.99]; // Cmaj9 glowing voicing
      notes.forEach((f, i) => {
        this.bellNote(b, b.now + i * 0.055, f, 0.55, 0.075, 0.36);
      });
    } else {
      // Muted reflective suspended cadence (clearly suboptimal risk, calm & tactile)
      this.chord(b, b.now, [293.66, 349.23, 392.0], 0.35, 0.06, {
        type: 'triangle',
        filterHz: 1100,
        stagger: 0.04,
      });
      this.woodPluck(b, b.now + 0.16, 261.63, 0.32, 0.08, 760);
    }
  }

  /** Gentle reflective minor-9th / suspended cadence for Causal Trace Replay. */
  playCausalTrace() {
    if (!this.allowCue('causal', 300)) return;
    const b = this.begin();
    if (!b) return;
    this.duckBgm(0.45, 1100);
    this.softTone(b, b.now, {
      type: 'sine',
      freq: 110,
      freqTo: 58,
      dur: 0.3,
      gain: 0.13,
      attack: 0.01,
    });
    const cad = [440.0, 392.0, 329.63, 293.66, 261.63]; // Calm descending Am9 -> C
    cad.forEach((f, i) => {
      this.softTone(b, b.now + i * 0.095, {
        type: 'triangle',
        freq: f,
        dur: 0.42,
        gain: 0.062,
        attack: 0.012,
        filterHz: 1350,
        shimmer: 0.22,
      });
    });
  }

  /** Softened deflection fallback (legacy name mapped to crystalline ping). */
  playShieldBlock() {
    this.playPacketDeflect();
  }

  /** Damped structural thump + crisp short filtered snip (for severe shockwaves). */
  playChiptuneExplosion() {
    const b = this.begin();
    if (!b) return;
    this.noiseBurst(b, b.now, {dur: 0.16, gain: 0.1, from: 900, to: 140});
    this.softTone(b, b.now, {
      type: 'triangle',
      freq: 145,
      freqTo: 42,
      dur: 0.24,
      gain: 0.18,
      attack: 0.003,
      filterHz: 420,
    });
  }

  /** Classic bright platformer coin/bell chime (warm triangle + sine + overtone). */
  playCoinPickup() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary(0.02);
    this.bellNote(b, b.now, 987.77 * v, 0.11, 0.078, 0.22);
    this.bellNote(b, b.now + 0.065, 1318.51 * v, 0.24, 0.09, 0.34);
  }

  /** Uplifting ascending major 9th bonus chime with shimmer tail. */
  playPowerupChime() {
    const b = this.begin();
    if (!b) return;
    const notes = [523.25, 659.25, 783.99, 987.77, 1174.66];
    notes.forEach((freq, i) => {
      this.bellNote(b, b.now + i * 0.055, freq, 0.22, 0.07, 0.32);
    });
  }

  /** Short triumphant adventure/platformer major-key wave-clear fanfare. */
  playLevelUpStinger() {
    const b = this.begin();
    if (!b) return;
    this.duckBgm(0.32, 1100);
    const arp = [261.63, 329.63, 392.0, 523.25, 587.33, 659.25, 783.99];
    arp.forEach((freq, i) => {
      this.bellNote(b, b.now + i * 0.058, freq, 0.24, 0.075, 0.28);
    });
    const resolveAt = b.now + arp.length * 0.058 + 0.02;
    const glowTriad = [261.63, 392.0, 523.25, 659.25, 1046.5];
    glowTriad.forEach((freq) => {
      this.softTone(b, resolveAt, {
        type: 'triangle',
        freq,
        dur: 0.72,
        gain: 0.065,
        attack: 0.012,
        filterHz: 3200,
        shimmer: 0.36,
      });
      this.softTone(b, resolveAt, {
        type: 'sine',
        freq,
        dur: 0.78,
        gain: 0.05,
        attack: 0.01,
        shimmer: 0.3,
      });
    });
  }

  /** Celebratory major-key victory fanfare with warm glowing octave chord. */
  playVictoryFanfare() {
    const b = this.begin();
    if (!b) return;
    this.duckBgm(0.28, 1450);
    const motif = [
      {f: 392.0, t: 0, d: 0.12}, // G4
      {f: 523.25, t: 0.1, d: 0.12}, // C5
      {f: 659.25, t: 0.2, d: 0.12}, // E5
      {f: 783.99, t: 0.3, d: 0.22}, // G5
      {f: 659.25, t: 0.44, d: 0.12}, // E5
      {f: 1046.5, t: 0.56, d: 0.65}, // C6 heroic resolve!
    ];
    motif.forEach((n) => {
      this.bellNote(b, b.now + n.t, n.f, n.d + 0.12, 0.088, 0.36);
    });
    const chordAt = b.now + 0.56;
    [261.63, 329.63, 392.0, 523.25, 783.99].forEach((f) => {
      this.softTone(b, chordAt, {
        type: 'triangle',
        freq: f,
        dur: 0.92,
        gain: 0.058,
        attack: 0.016,
        filterHz: 3000,
        shimmer: 0.38,
      });
    });
  }

  /** Calm reflective muted minor-9th/suspended cadence (invites retry, zero harshness). */
  playDefeatMotif() {
    const b = this.begin();
    if (!b) return;
    this.duckBgm(0.4, 1250);
    const notes = [392.0, 349.23, 329.63, 293.66]; // G4 -> F4 -> E4 -> D4
    notes.forEach((freq, i) => {
      this.softTone(b, b.now + i * 0.14, {
        type: 'triangle',
        freq,
        dur: 0.38,
        gain: 0.072,
        attack: 0.014,
        filterHz: 1250,
        shimmer: 0.24,
      });
      this.softTone(b, b.now + i * 0.14, {
        type: 'sine',
        freq: freq * 0.5,
        dur: 0.44,
        gain: 0.055,
        attack: 0.016,
      });
    });
    // Settle warmly on Am9
    [220.0, 261.63, 329.63, 392.0, 493.88].forEach((f) => {
      this.softTone(b, b.now + 0.58, {
        type: 'sine',
        freq: f,
        dur: 0.85,
        gain: 0.04,
        attack: 0.03,
        shimmer: 0.28,
      });
    });
  }
}

/** Shared singleton — import and use anywhere. */
export const gameAudio = new GameAudio();

// ============================================================================
// GENERAL UTILITIES & MATH HELPERS
// ============================================================================

export const clamp = (value: number, min: number, max: number): number => {
  return Math.max(min, Math.min(max, value));
};

export const shuffle = <T,>(items: T[]): T[] => {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
};

export const formatTime = (seconds: number): string => {
  const clamped = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(clamped / 60);
  const remaining = clamped % 60;
  return `${minutes}:${remaining.toString().padStart(2, '0')}`;
};

export const prepareCanvas = (
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
): void => {
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  const displayWidth = Math.floor(width * scale);
  const displayHeight = Math.floor(height * scale);

  if (
    ctx.canvas.width !== displayWidth ||
    ctx.canvas.height !== displayHeight
  ) {
    ctx.canvas.width = displayWidth;
    ctx.canvas.height = displayHeight;
  }

  ctx.setTransform(scale, 0, 0, scale, 0, 0);
};

export const createFixedStepper = (stepMs: number, maxSubSteps = 5) => {
  let lastTime = 0;
  let accumulator = 0;

  return (time: number, onStep: (deltaSeconds: number) => void): void => {
    if (lastTime === 0) {
      lastTime = time;
      return;
    }

    const frameMs = Math.min(time - lastTime, stepMs * maxSubSteps);
    lastTime = time;
    accumulator += frameMs;

    let steps = 0;
    while (accumulator >= stepMs && steps < maxSubSteps) {
      onStep(stepMs / 1000);
      accumulator -= stepMs;
      steps += 1;
    }
  };
};

/**
 * A 2D coordinate representing a position in the game world.
 */
export interface Position {
  x: number;
  y: number;
}

/**
 * An entity within the game.
 */
export interface Entity extends Position {
  id: string;
  type: string;
  width: number;
  height: number;
  vx: number;
  vy: number;
  [key: string]: any; // Allow flexible properties
}

/**
 * The current phase of the game.
 */
export type GamePhase =
  | 'START'
  | 'PLAYING'
  | 'PAUSED'
  | 'GAME_OVER'
  | 'VICTORY'
  | 'LEVEL_COMPLETE';

/**
 * The overall state of the game.
 */
export interface GameState {
  status: GamePhase;
  score: number;
  level: number;
  timer?: number;
  moves?: number;
  lives?: number;
  [key: string]: any; // Allow flexible properties
}

/**
 * The music track to be used in the game.
 */
export interface MusicTrack {
  name: string;
  url: string;
  description: string;
}

declare global {
  interface Window {
    PlaygroundSDK: any;
  }
}

/**
 * Configuration for a sprite sheet.
 */
export interface SpriteConfig {
  url: string;
  frameWidth?: number;
  frameHeight?: number;
  frameCount?: number;
}

/**
 * Preloads all assets defined in the manifest.
 * Returns a dictionary of loaded images (keyed by manifest ID) and a loading state.
 *
 * WARNING: Generated sprites already have transparent backgrounds removed server-side.
 * Do not run client-side `ctx.getImageData()` loops to strip backgrounds. If you ever
 * call `ctx.getImageData()`, wrap it in `try / catch` and fall back to raw `ctx.drawImage()`
 * in case an external asset fell back to `no-cors` loading.
 */
/** Manifest id of the LCP-critical background; the only high-priority fetch. */
const CRITICAL_ASSET_ID = 'bg_incident_bridge';

export function useAssets(manifest: Record<string, string>) {
  const [assets, setAssets] = useState<Record<string, HTMLImageElement | null>>(
    {},
  );
  const [isReady, setIsReady] = useState(false);

  // Stringify the manifest to prevent infinite re-renders if an inline object is passed
  const manifestStr = JSON.stringify(manifest);

  useEffect(() => {
    let cancelled = false;
    const currentManifest = JSON.parse(manifestStr) as Record<string, string>;
    // Deduplicate by URL: each unique URL is fetched/decoded once and the same
    // HTMLImageElement is shared by every manifest id that points at it.
    const idsByUrl = new Map<string, string[]>();
    for (const [id, url] of Object.entries(currentManifest)) {
      const ids = idsByUrl.get(url);
      if (ids) ids.push(id);
      else idsByUrl.set(url, [id]);
    }
    // The background is the LCP-critical image: start it first.
    const urls = [...idsByUrl.entries()].sort(
      (a, b) =>
        Number(b[1].includes(CRITICAL_ASSET_ID)) -
        Number(a[1].includes(CRITICAL_ASSET_ID)),
    );
    if (urls.length === 0) {
      setIsReady(true);
      return;
    }

    let loadedCount = 0;
    let nextIdx = 0;
    const maxConcurrent = 6;
    const loadedAssets: Record<string, HTMLImageElement | null> = {};

    const markDone = (ids: string[], img: HTMLImageElement | null) => {
      if (cancelled) return;
      for (const id of ids) loadedAssets[id] = img;
      loadedCount++;
      if (loadedCount === urls.length) {
        setAssets(loadedAssets);
        setIsReady(true);
      } else {
        pump();
      }
    };

    const loadSingle = (
      ids: string[],
      url: string,
      attempt: number,
      useCors: boolean,
      triedPngFallback = false,
    ) => {
      if (cancelled) return;
      const img = new Image();
      if (useCors) {
        img.crossOrigin = 'anonymous';
      } else {
        img.removeAttribute('crossorigin');
      }
      img.decoding = 'async';
      // Only the LCP-critical image gets a high fetch priority.
      if (ids.includes(CRITICAL_ASSET_ID)) {
        img.fetchPriority = 'high';
      }
      img.onload = () => {
        markDone(ids, img);
      };
      img.onerror = () => {
        if (cancelled) return;
        if (useCors) {
          // Retry on a brand-new HTMLImageElement without crossOrigin so Blink
          // never suppresses re-fetch or strips Corp SSO cookies.
          loadSingle(ids, url, attempt + 1, false, triedPngFallback);
          return;
        }
        if (attempt < 3) {
          const delayMs = attempt === 1 ? 120 : 350;
          setTimeout(
            () => loadSingle(ids, url, attempt + 1, false, triedPngFallback),
            delayMs,
          );
          return;
        }
        if (!triedPngFallback && /\.webp(?=$|[?#])/i.test(url)) {
          // Runtime fallback for hosts that do not serve the WebP transcode.
          loadSingle(
            ids,
            url.replace(/\.webp(?=$|[?#])/i, '.png'),
            0,
            !isCorpSsoHostUrl(url),
            true,
          );
          return;
        }
        console.warn(
          `[AssetPreloader] Failed to load asset: ${ids.join(',')} at ${url}`,
        );
        markDone(ids, null);
      };
      img.src = url;
    };

    const pump = () => {
      while (
        !cancelled &&
        nextIdx < urls.length &&
        nextIdx - loadedCount < maxConcurrent
      ) {
        const [url, ids] = urls[nextIdx++];
        const useCors = !isCorpSsoHostUrl(url);
        loadSingle(ids, url, 0, useCors);
      }
    };

    pump();
    return () => {
      cancelled = true;
    };
  }, [manifestStr]);

  return {assets, isReady};
}

function isCorpSsoHostUrl(url: string): boolean {
  try {
    const resolved = new URL(
      url,
      typeof window !== 'undefined'
        ? window.location.href
        : 'https://localhost/',
    );
    const host = resolved.hostname.toLowerCase();
    return (
      host.endsWith('.corp.google.com') ||
      host.endsWith('.corp.googleusercontent.com') ||
      host.endsWith('.googleplex.com')
    );
  } catch {
    return false;
  }
}

/**
 * Safely draws an entire image asset on the canvas. If the asset failed to load,
 * falls back to rendering a primitive geometric shape to prevent crashing.
 *
 * Note: Draws from top-left (consistent with standard Canvas drawImage).
 *
 * WARNING: This draws the WHOLE source image (5-arg drawImage) and does not support
 * frame extraction. For animated spritesheets, use the `html-sprite-renderer` skill
 * (`SpriteRenderer` class) instead.
 */
export function drawAsset(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null | undefined,
  x: number,
  y: number,
  w: number,
  h: number,
  fallbackDraw: (ctx: CanvasRenderingContext2D) => void,
) {
  if (img && img.complete && img.naturalWidth > 0) {
    ctx.drawImage(img, x, y, w, h);
  } else {
    fallbackDraw(ctx);
  }
}

/**
 * Robust background drawing function.
 * If a background image is provided, it draws it covering the full canvas width and height.
 * If camera coordinates are provided, it can optionally do parallax scrolling.
 * If the image fails to load, it falls back to a solid color.
 */
export function drawBackground(
  ctx: CanvasRenderingContext2D,
  bgImg: HTMLImageElement | null | undefined,
  canvasWidth: number,
  canvasHeight: number,
  fallbackColor = '#222222',
  camX = 0,
  camY = 0,
): void {
  if (bgImg && bgImg.complete && bgImg.naturalWidth > 0) {
    if (camX === 0 && camY === 0) {
      ctx.drawImage(bgImg, 0, 0, canvasWidth, canvasHeight);
      return;
    }
    // Seamless mirrored ping-pong parallax wrapping (`2 * W` / `2 * H` period)
    // guarantees C0 pixel continuity at every horizontal/vertical wrap boundary.
    const parallaxFactor = 0.5;
    const periodW = canvasWidth * 2;
    const periodH = canvasHeight * 2;
    const bgX = (((camX * parallaxFactor) % periodW) + periodW) % periodW;
    const bgY = (((camY * parallaxFactor) % periodH) + periodH) % periodH;

    const rowIndices = camY === 0 ? [0] : [0, 1, 2];
    const colIndices = camX === 0 ? [0] : [0, 1, 2];

    for (const rIdx of rowIndices) {
      const dy = Math.round(-bgY + rIdx * canvasHeight);
      if (dy >= canvasHeight || dy + canvasHeight <= 0) continue;
      const flipY = rIdx % 2 === 1;
      for (const cIdx of colIndices) {
        const dx = Math.round(-bgX + cIdx * canvasWidth);
        if (dx >= canvasWidth || dx + canvasWidth <= 0) continue;
        const flipX = cIdx % 2 === 1;
        const drawW = canvasWidth + 1;
        const drawH = canvasHeight + 1;
        if (!flipX && !flipY) {
          ctx.drawImage(bgImg, dx, dy, drawW, drawH);
        } else {
          ctx.save();
          ctx.translate(dx + (flipX ? drawW : 0), dy + (flipY ? drawH : 0));
          ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
          ctx.drawImage(bgImg, 0, 0, drawW, drawH);
          ctx.restore();
        }
      }
    }
  } else {
    // Fallback to solid color
    ctx.fillStyle = fallbackColor;
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);
  }
}

const MOBILE_MAX_WIDTH_PX = 768;
const MOBILE_LANDSCAPE_MAX_WIDTH_PX = 960;
const MOBILE_LANDSCAPE_MAX_HEIGHT_PX = 540;

function computeIsMobile(): boolean {
  if (typeof window === 'undefined') return false;
  const ua =
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
      navigator.userAgent,
    );
  const isIpadOs =
    /Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1;
  const coarsePointer =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  const hasTouch =
    (navigator.maxTouchPoints ?? 0) > 0 || 'ontouchstart' in window;
  const touchPhoneLandscape =
    hasTouch &&
    window.innerWidth <= MOBILE_LANDSCAPE_MAX_WIDTH_PX &&
    window.innerHeight <= MOBILE_LANDSCAPE_MAX_HEIGHT_PX;
  const small = window.innerWidth < MOBILE_MAX_WIDTH_PX;
  return ua || isIpadOs || coarsePointer || touchPhoneLandscape || small;
}

/**
 * Detects mobile/touch devices, including landscape phone viewports in
 * Chrome DevTools touch emulation without activating on full-size touch
 * laptops. Reacts to viewport resize, orientation changes, and DevTools
 * touch-emulation media query changes.
 */
export function useIsMobile(): boolean {
  const [isMobile, setIsMobile] = useState(computeIsMobile);

  useEffect(() => {
    const update = () => {
      setIsMobile(computeIsMobile());
    };
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    const mql =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(pointer: coarse)')
        : null;
    mql?.addEventListener?.('change', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      mql?.removeEventListener?.('change', update);
    };
  }, []);

  return isMobile;
}

/**
 * Tracks whether the document is visible (`!document.hidden`) so render loops,
 * physics, and post-processing can sleep while the tab or WebView is hidden.
 */
export function usePageVisibility(): boolean {
  const [visible, setVisible] = useState<boolean>(() =>
    typeof document === 'undefined' ? true : !document.hidden,
  );

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleVisibilityChange = () => {
      setVisible(!document.hidden);
    };
    const handlePageHide = () => {
      setVisible(false);
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    if (typeof window !== 'undefined') {
      window.addEventListener('pageshow', handleVisibilityChange);
      window.addEventListener('pagehide', handlePageHide);
    }
    handleVisibilityChange();
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (typeof window !== 'undefined') {
        window.removeEventListener('pageshow', handleVisibilityChange);
        window.removeEventListener('pagehide', handlePageHide);
      }
    };
  }, []);

  return visible;
}
