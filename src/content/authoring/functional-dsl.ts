import type {
  Band,
  ControlLayout,
  FunctionalControl,
  FunctionalTask,
  InstructionPlacement,
  SceneText,
  SceneTheme,
  SequenceStep
} from '../../domain/content-types';
import { slugify } from '../tokenize';
import { AuthoringError } from './text-formats';

export type Family =
  | 'door'
  | 'vault'
  | 'switches'
  | 'repair'
  | 'caption'
  | 'notify'
  | 'loadout'
  | 'zone'
  | 'craft'
  | 'dialogue'
  | 'lift'
  | 'play'
  | 'ebike'
  | 'popup'
  | 'keypad';

export const FAMILY_DEFAULTS: Record<Family, { templateId: string; layout: ControlLayout; theme: SceneTheme; name: string }> = {
  door: { templateId: 'door-panel', layout: 'row', theme: 'facility', name: 'Locked door' },
  vault: { templateId: 'inventory-select', layout: 'grid', theme: 'facility', name: 'Inventory constraint' },
  switches: { templateId: 'switch-order', layout: 'switches', theme: 'facility', name: 'Switch puzzle' },
  repair: { templateId: 'status-fix', layout: 'list', theme: 'facility', name: 'Status screen' },
  caption: { templateId: 'meme-caption', layout: 'list', theme: 'meme', name: 'Captioned picture' },
  notify: { templateId: 'phone-notification', layout: 'list', theme: 'phone', name: 'Phone notification' },
  loadout: { templateId: 'loadout-select', layout: 'grid', theme: 'arena', name: 'Loadout' },
  zone: { templateId: 'map-direction', layout: 'dpad', theme: 'arena', name: 'Map and zone' },
  craft: { templateId: 'crafting', layout: 'grid', theme: 'sandbox', name: 'Crafting recipe' },
  dialogue: { templateId: 'npc-dialogue', layout: 'grid', theme: 'creature', name: 'Character dialogue' },
  lift: { templateId: 'trail-map', layout: 'list', theme: 'snow', name: 'Trail and lift board' },
  play: { templateId: 'play-call', layout: 'grid', theme: 'rink', name: 'Coach play call' },
  ebike: { templateId: 'ebike-display', layout: 'row', theme: 'trail', name: 'E-bike display' },
  popup: { templateId: 'match-popup', layout: 'dialog', theme: 'arena', name: 'Pop-up dialog' },
  keypad: { templateId: 'button-prompt', layout: 'keypad', theme: 'facility', name: 'Button prompt' }
};

type PlacedText = string | [InstructionPlacement, string];

export interface TaskSpec {
  id: string;
  fam: Family;
  band: Band;
  topic: string;
  obj: string;
  say: string;
  at?: InstructionPlacement;
  also?: PlacedText[];
  ctrl: string;
  seq: string;
  held?: boolean;
  theme?: SceneTheme;
  layout?: ControlLayout;
  title?: string;
  art?: string;
  hud?: string;
  noise?: PlacedText[];
  labels?: PlacedText[];
  neutral?: string;
  why?: string;
  hint?: string;
}

export const NEUTRAL_HINT = 'Check the screen for useful information.';

function placed(text: PlacedText, fallback: InstructionPlacement): [InstructionPlacement, string] {
  return typeof text === 'string' ? [fallback, text] : text;
}

function parseControls(spec: string, where: string): FunctionalControl[] {
  return spec.split('|').map((raw) => {
    const part = raw.trim();
    const [labelPart, icon] = part.split('#').map((value) => value.trim());
    const [maybeId, maybeLabel] = labelPart.includes('=') ? labelPart.split('=').map((value) => value.trim()) : [slugify(labelPart, 24), labelPart];
    if (!maybeId || !maybeLabel) throw new AuthoringError(`${where}: bad control "${part}"`);
    return { id: maybeId, label: maybeLabel, action: 'tap', icon: icon || undefined };
  });
}

function parseSequence(spec: string, controls: FunctionalControl[], where: string): { steps: SequenceStep[]; orderMatters: boolean } {
  const groups = spec.split('>').map((group) => group.split('+'));
  const grouped = groups.length > 1 && groups.some((group) => group.length > 1);
  const steps = groups.flatMap((group, groupIndex) =>
    group.map((raw) => {
      const [reference, hold] = raw.trim().split('@').map((value) => value.trim());
      const control = controls.find((candidate) => candidate.id === reference || candidate.label === reference || candidate.id === slugify(reference, 24));
      if (!control) throw new AuthoringError(`${where}: sequence refers to unknown control "${reference}"`);
      const step: SequenceStep = { controlId: control.id };
      if (hold) step.minHoldMs = Number(hold);
      if (grouped) step.group = groupIndex;
      return step;
    })
  );
  return { steps, orderMatters: groups.length > 1 || steps.length === 1 };
}

export function task(spec: TaskSpec): FunctionalTask {
  const defaults = FAMILY_DEFAULTS[spec.fam];
  const where = `functional ${spec.id}`;
  const controls = parseControls(spec.ctrl, where);
  const { steps, orderMatters } = parseSequence(spec.seq, controls, where);
  for (const step of steps) {
    if (step.minHoldMs === undefined) continue;
    const control = controls.find((candidate) => candidate.id === step.controlId);
    if (control) control.action = 'hold';
  }
  const instructions: PlacedText[] = [[spec.at ?? 'bottom', spec.say], ...(spec.also ?? [])];
  const texts: SceneText[] = [
    ...instructions.map((text, index) => {
      const [placement, value] = placed(text, 'bottom');
      return { id: `i${index + 1}`, text: value, placement, role: 'instruction' as const };
    }),
    ...(spec.noise ?? []).map((text, index) => {
      const [placement, value] = placed(text, 'top-right');
      return { id: `n${index + 1}`, text: value, placement, role: 'distractor' as const };
    }),
    ...(spec.labels ?? []).map((text, index) => {
      const [placement, value] = placed(text, 'center');
      return { id: `l${index + 1}`, text: value, placement, role: 'label' as const };
    })
  ];
  const hud = (spec.hud ?? '')
    .split('|')
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      const [label, ...value] = entry.split(':');
      return { label: label.trim(), value: value.join(':').trim() };
    });
  const instructionText = texts
    .filter((text) => text.role === 'instruction')
    .map((text) => text.text)
    .join(' ');
  return {
    id: `fn-${spec.id}`,
    revision: 1,
    band: spec.band,
    pool: spec.held ? 'assessment' : 'practice',
    topic: spec.topic,
    locale: 'en-CA',
    source: 'original',
    kind: 'functional',
    templateId: defaults.templateId,
    objective: spec.obj,
    scene: {
      theme: spec.theme ?? defaults.theme,
      title: spec.title ?? '',
      art: (spec.art ?? '').split(/\s+/).filter(Boolean),
      hud,
      texts,
      layout: spec.layout ?? defaults.layout
    },
    controls,
    requiredSequence: steps,
    orderMatters,
    neutralControlIds: (spec.neutral ?? '')
      .split('|')
      .map((value) => value.trim())
      .filter(Boolean)
      .map((value) => controls.find((control) => control.label === value || control.id === value || control.id === slugify(value, 24))?.id ?? value),
    hints: [NEUTRAL_HINT, spec.hint ?? 'Read the highlighted text, then try again.'],
    explanation: spec.why ?? `The screen said: ${/[.!?]$/.test(instructionText) ? instructionText : `${instructionText}.`}`
  };
}
