import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import type { FunctionalControl, FunctionalTask, InstructionPlacement, SceneText } from '../../domain/content-types';
import './scene.css';

export type ControlState = 'idle' | 'done' | 'reveal';

interface SceneViewProps {
  task: FunctionalTask;
  highlightInstructions: boolean;
  controlStates: Record<string, ControlState>;
  holdFillMs: number | null;
  disabled: boolean;
  onAction: (controlId: string, holdMs: number) => void;
  message?: string | null;
}

const GRID_AREAS: Partial<Record<InstructionPlacement, string>> = {
  'top-left': 'tl',
  top: 't',
  'top-right': 'tr',
  center: 'c',
  'bottom-left': 'bl',
  bottom: 'b',
  'bottom-right': 'br'
};

function SceneTextView({ text, highlight }: { text: SceneText; highlight: boolean }) {
  const isInstruction = text.role === 'instruction';
  return (
    <div className={`scene-text place-${text.placement} role-${text.role} ${highlight && isInstruction ? 'highlight' : ''}`} style={{ gridArea: GRID_AREAS[text.placement] }}>
      {text.text}
    </div>
  );
}

function HoldableControl({
  control,
  state,
  holdFillMs,
  disabled,
  onAction
}: {
  control: FunctionalControl;
  state: ControlState;
  holdFillMs: number | null;
  disabled: boolean;
  onAction: (controlId: string, holdMs: number) => void;
}) {
  const pressStart = useRef<number | null>(null);
  const frame = useRef<number | null>(null);
  const [fill, setFill] = useState(0);

  useEffect(
    () => () => {
      if (frame.current) cancelAnimationFrame(frame.current);
    },
    []
  );

  const begin = () => {
    if (disabled || pressStart.current !== null) return;
    pressStart.current = performance.now();
    if (holdFillMs) {
      const step = () => {
        if (pressStart.current === null) return;
        setFill(Math.min(1, (performance.now() - pressStart.current) / holdFillMs));
        frame.current = requestAnimationFrame(step);
      };
      frame.current = requestAnimationFrame(step);
    }
  };

  const end = (commit: boolean) => {
    if (pressStart.current === null) return;
    const heldMs = Math.round(performance.now() - pressStart.current);
    pressStart.current = null;
    if (frame.current) cancelAnimationFrame(frame.current);
    setFill(0);
    if (commit) onAction(control.id, heldMs);
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    event.currentTarget.setPointerCapture?.(event.pointerId);
    begin();
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if ((event.key === 'Enter' || event.key === ' ') && !event.repeat) {
      event.preventDefault();
      begin();
    }
  };

  const onKeyUp = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      end(true);
    }
  };

  return (
    <button
      type="button"
      className={`scene-control tone-${control.id} state-${state}`}
      disabled={disabled}
      onPointerDown={onPointerDown}
      onPointerUp={() => end(true)}
      onPointerCancel={() => end(false)}
      onContextMenu={(event) => event.preventDefault()}
      onKeyDown={onKeyDown}
      onKeyUp={onKeyUp}
      aria-label={control.label}
    >
      {holdFillMs !== null && <span className="hold-fill" style={{ transform: `scaleX(${fill})` }} aria-hidden="true" />}
      {control.icon && (
        <span className="control-icon" aria-hidden="true">
          {control.icon}
        </span>
      )}
      <span className="control-label">{control.label}</span>
      {state === 'done' && (
        <span className="control-check" aria-hidden="true">
          ✓
        </span>
      )}
    </button>
  );
}

export function SceneView({ task, highlightInstructions, controlStates, holdFillMs, disabled, onAction, message }: SceneViewProps) {
  const { scene } = task;
  const gridTexts = scene.texts.filter((text) => GRID_AREAS[text.placement]);
  const banners = scene.texts.filter((text) => text.placement === 'banner');
  const toasts = scene.texts.filter((text) => text.placement === 'toast');
  const captions = scene.texts.filter((text) => text.placement === 'caption');

  return (
    <div className={`scene theme-${scene.theme} layout-${scene.layout}`} aria-label="Game screen">
      {(scene.title || scene.hud.length > 0) && (
        <div className="scene-hud">
          {scene.title && <span className="scene-title">{scene.title}</span>}
          <span className="scene-hud-items">
            {scene.hud.map((entry) => (
              <span key={entry.label} className="hud-item">
                <span className="hud-label">{entry.label}</span> {entry.value}
              </span>
            ))}
          </span>
        </div>
      )}
      {banners.map((text) => (
        <SceneTextView key={text.id} text={text} highlight={highlightInstructions} />
      ))}
      {toasts.map((text) => (
        <div key={text.id} className={`scene-toast ${highlightInstructions && text.role === 'instruction' ? 'highlight' : ''}`}>
          <span aria-hidden="true">🔔</span> {text.text}
        </div>
      ))}
      <div className="scene-stage">
        <div className="scene-art" aria-hidden="true" style={{ gridArea: 'art' }}>
          {scene.art.join(' ')}
        </div>
        {gridTexts.map((text) => (
          <SceneTextView key={text.id} text={text} highlight={highlightInstructions} />
        ))}
      </div>
      {captions.map((text) => (
        <div key={text.id} className={`scene-caption ${highlightInstructions && text.role === 'instruction' ? 'highlight' : ''}`}>
          {text.text}
        </div>
      ))}
      <div className="scene-message" role="status" aria-live="polite">
        {message ?? ''}
      </div>
      <div className="scene-controls">
        {task.controls.map((control) => (
          <HoldableControl
            key={control.id}
            control={control}
            state={controlStates[control.id] ?? 'idle'}
            holdFillMs={holdFillMs}
            disabled={disabled}
            onAction={onAction}
          />
        ))}
      </div>
    </div>
  );
}
