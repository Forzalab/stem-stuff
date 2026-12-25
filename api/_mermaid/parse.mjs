// parse.mjs — pure Mermaid 13 text -> public JSON. No network, no file reads at call time.
//
// Result: { ok: true, v: 1, kind, ... } or { ok: false, code, message }.
// Error codes: too_long | unknown_kind | syntax | unsafe | too_big | internal.
// Limits: source <= 1600 chars; flowchart/state <= 6 nodes, sequence <= 3 actors + 6 messages,
//         mindmap <= 7 nodes, timeline <= 6 periods, pie <= 5 slices. Labels trim, <= 80 chars.
// Shapes:
//   flowchart { dir, nodes:[{id,label,shape}], edges:[{from,to,label,style,arrow}] }
//     shape enum: rect | round | diamond | circle | stadium | other
//     style enum: solid | dotted | thick; arrow boolean. dir is Mermaid's normalized TB/BT/LR/RL.
//   state { nodes:[{id,label,type}], edges:[{from,to,label}] }
//     type enum: start | end | plain. Start/end do not count toward the 6-state cap.
//   sequence { actors:[{id,label}], messages:[{from,to,text,type}] }
//     type enum: solid | dotted.
//   pie { title, slices:[{label,value}] }
//   timeline { title, periods:[{label,events:[text]}] }
//   mindmap { root:{label,children:[...]} } (children recursive with children: [])
// Missing pie/timeline title = "". Groups (flowchart subgraphs, state composites) = too_big.
// So is anything whose words, numbers or arrow meaning these shapes cannot carry: never drop it and answer ok.
import {
  flowchart as parseFlowchart,
  state as parseState,
  sequence as parseSequence,
  pie as parsePie,
  timeline as parseTimeline,
  mindmap as parseMindmap,
} from './vendor.mjs';

const MAX_SOURCE = 1600;
const MAX_LABEL = 80;
const MSG = {
  too_long: 'The diagram source is too long.',
  unknown_kind: 'This diagram type is not supported.',
  syntax: 'The diagram syntax is not valid.',
  unsafe: 'The diagram contains unsafe content.',
  internal: 'The diagram parser failed.',
};
const err = (code, message = MSG[code]) => ({ ok: false, code, message });
const tooBig = (message) => ({ ok: false, code: 'too_big', message });

const BR_RE = /<\s*br\s*\/?\s*>/gi;
const TAG_RE = /<(?:\/?[A-Za-z][\w:-]*\s*\/?>|[A-Za-z][\w:-]*\s+[^\s=/>]+\s*=|\!)/i;
const UNSAFE = [
  /%%\s*\{/i,
  /^\uFEFF?\s*---(?:\s|$)/,
  /\b[a-z][a-z0-9+.-]*:\/\//i,
  /\b(?:javascript|vbscript|mailto|file|tel):(?=\S)/i,
  /\bdata:[a-z0-9.+-]+\/[a-z0-9.+-]+/i,
  /\bwww\./i,
  /!\[/,
  /@\{[^}]*\b(?:img|image)\s*:/i,
  TAG_RE,
];
const KIND_UNSAFE = /(?:^|;)[ \t]*(?:click|href)\b/im;
const HEADERS = [
  [/^(?:flowchart|graph)\b/i, 'flowchart'],
  [/^stateDiagram(?:-v2)?\b/i, 'state'],
  [/^sequenceDiagram\b/i, 'sequence'],
  [/^pie\b/i, 'pie'],
  [/^timeline\b/i, 'timeline'],
  [/^mindmap\b/i, 'mindmap'],
];
const PARSERS = {
  flowchart: parseFlowchart,
  state: parseState,
  sequence: parseSequence,
  pie: parsePie,
  timeline: parseTimeline,
  mindmap: parseMindmap,
};

// Arrow types the shapes above can say (arrow true/false; solid/dotted with one filled head).
const FLOW_ARROWS = new Set(['arrow_point', 'arrow_open']);
const SEQ_ARROWS = new Set(['solid', 'dotted']);
const carried = (s) =>
  (s.kind === 'message' && SEQ_ARROWS.has(s.arrow) && !s.central) ||
  s.kind === 'activation' ||
  (s.kind === 'autonumber' && s.visible === false);

function cleanLabel(value, fallback = '') {
  let s = value == null || value === '' ? fallback : String(value);
  // Mermaid turns its documented quote code #quot; into &quot;; labels are drawn as text, so give the mark itself.
  s = s.replace(/[#&]quot;/g, '"').replace(/\s+/g, ' ').trim();
  const chars = Array.from(s);
  if (chars.length > MAX_LABEL) s = `${chars.slice(0, MAX_LABEL - 1).join('')}…`;
  return s;
}

function dropStyledLines(source) {
  return source
    .split(/\r?\n/)
    .filter((line) => !/^[ \t]*(?:style|classDef|class|linkStyle)\b/.test(line))
    .join('\n');
}

function detectKind(source) {
  for (const raw of source.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('%%')) continue;
    for (const [re, kind] of HEADERS) if (re.test(line)) return kind;
    return null;
  }
  return 'empty';
}

const FLOW_SHAPES = {
  square: 'rect',
  rect: 'rect',
  round: 'round',
  diamond: 'diamond',
  circle: 'circle',
  stadium: 'stadium',
};
const flowShape = (type) => FLOW_SHAPES[type] || 'other';
const flowStyle = (stroke) => (stroke === 'dotted' ? 'dotted' : stroke === 'thick' ? 'thick' : 'solid');
const flowArrow = (type) => type !== 'arrow_open' && type !== 'arrow_none';

function normalizeFlow(model) {
  if (Array.isArray(model.subgraphs) && model.subgraphs.length) return tooBig('groups are not supported');
  const vertices = Array.isArray(model.vertices) ? model.vertices : [];
  if (vertices.length > 6) return tooBig('The flowchart has too many nodes.');
  const edges = Array.isArray(model.edges) ? model.edges : [];
  if (edges.some((e) => !FLOW_ARROWS.has(e.type) || e.stroke === 'invisible')) return tooBig('This arrow kind is not supported.');
  return {
    ok: true,
    v: 1,
    kind: 'flowchart',
    dir: String(model.direction || 'TB'),
    nodes: vertices.map((v) => ({
      id: String(v.id),
      label: cleanLabel(v.text, String(v.id)),
      shape: flowShape(v.type),
    })),
    edges: edges.map((e) => ({
      from: String(e.start),
      to: String(e.end),
      label: cleanLabel(e.text),
      style: flowStyle(e.stroke),
      arrow: flowArrow(e.type),
    })),
  };
}

function normalizeState(model) {
  const states = Array.isArray(model.states) ? model.states : [];
  const regions = Array.isArray(model.regions) ? model.regions : [];
  if (regions.length || states.some((s) => s.kind === 'composite')) return tooBig('groups are not supported');
  if ((model.notes || []).length) return tooBig('notes are not supported');
  const nodes = states.map((s) => {
    const type = s.kind === 'start' || s.kind === 'end' ? s.kind : 'plain';
    const description = (s.descriptions || []).filter(Boolean).join(' ');
    return {
      id: String(s.id),
      label: type === 'plain' ? cleanLabel(description, String(s.id)) : '',
      type,
    };
  });
  if (nodes.filter((n) => n.type === 'plain').length > 6) return tooBig('The state diagram has too many states.');
  const edges = (model.transitions || []).map((t) => ({
    from: String(t.from),
    to: String(t.to),
    label: cleanLabel(t.label),
  }));
  return { ok: true, v: 1, kind: 'state', nodes, edges };
}

function normalizeSequence(model) {
  const participants = Array.isArray(model.participants) ? model.participants : [];
  if (participants.length > 3) return tooBig('The sequence diagram has too many actors.');
  if (model.title || (model.boxes || []).some((b) => b.label)) return tooBig('titles and box names are not supported');
  if (!(model.statements || []).every(carried)) return tooBig('Blocks, notes, numbers and this arrow kind are not supported.');
  const messages = (model.statements || [])
    .filter((s) => s.kind === 'message')
    .map((s) => ({
      from: String(s.from),
      to: String(s.to),
      text: cleanLabel(s.text),
      type: String(s.arrow || '').startsWith('dotted') ? 'dotted' : 'solid',
    }));
  if (messages.length > 6) return tooBig('The sequence diagram has too many messages.');
  return {
    ok: true,
    v: 1,
    kind: 'sequence',
    actors: participants.map((p) => ({ id: String(p.id), label: cleanLabel(p.label, String(p.id)) })),
    messages,
  };
}

function normalizePie(model) {
  const sections = Array.isArray(model.sections) ? model.sections : [];
  if (sections.length > 5) return tooBig('The pie chart has too many slices.');
  if ((model.warnings || []).some((w) => w.code === 'PIE_DUPLICATE_SLICE')) return tooBig('Two slices have the same label.');
  return {
    ok: true,
    v: 1,
    kind: 'pie',
    title: cleanLabel(model.title),
    slices: sections.map((s) => ({ label: cleanLabel(s.label), value: s.value })),
  };
}

function normalizeTimeline(model) {
  const periods = Array.isArray(model.periods) ? model.periods : [];
  if (periods.length > 6) return tooBig('The timeline has too many periods.');
  if ((model.sections || []).length) return tooBig('sections are not supported');
  return {
    ok: true,
    v: 1,
    kind: 'timeline',
    title: cleanLabel(model.title),
    periods: periods.map((p) => ({
      label: cleanLabel(p.text),
      events: (p.events || []).map((e) => cleanLabel(e.text)),
    })),
  };
}

function normalizeMindmap(model) {
  const nodes = Array.isArray(model.nodes) ? model.nodes : [];
  if (!nodes.length) return err('syntax');
  if (nodes.length > 7) return tooBig('The mindmap has too many nodes.');
  const seen = new Set();
  function build(i) {
    if (!Number.isInteger(i) || !nodes[i] || seen.has(i)) return null;
    seen.add(i);
    const children = [];
    for (const c of nodes[i].children || []) {
      const child = build(c);
      if (!child) return null;
      children.push(child);
    }
    return { label: cleanLabel(nodes[i].label, String(nodes[i].id || '')), children };
  }
  const rootIdx = nodes.findIndex((n) => n.parent === undefined || n.parent === null);
  const root = build(rootIdx >= 0 ? rootIdx : 0);
  if (!root || seen.size !== nodes.length) return err('syntax');
  return { ok: true, v: 1, kind: 'mindmap', root };
}

const NORMALIZERS = {
  flowchart: normalizeFlow,
  state: normalizeState,
  sequence: normalizeSequence,
  pie: normalizePie,
  timeline: normalizeTimeline,
  mindmap: normalizeMindmap,
};

export function parseDiagram(source) {
  if (typeof source !== 'string') return err('syntax');
  if (source.length > MAX_SOURCE) return err('too_long');
  const safe = source.replace(BR_RE, ' ');
  if (UNSAFE.some((re) => re.test(safe))) return err('unsafe');
  const kind = detectKind(safe);
  if (kind === null) return err('unknown_kind');
  if (kind === 'empty') return err('syntax');
  let cleaned = safe;
  if (kind === 'flowchart' || kind === 'state') {
    if (KIND_UNSAFE.test(safe)) return err('unsafe');
    cleaned = dropStyledLines(safe);
  }
  try {
    let res;
    try {
      res = PARSERS[kind](cleaned, { keepTokens: true });
    } catch {
      return err('syntax');
    }
    const diagnostics = res && Array.isArray(res.diagnostics) ? res.diagnostics : [];
    const hasError = diagnostics.some((d) => d && (d.severity === 'error' || d.severity === 'Error' || d.severity === 1));
    if (hasError || !res || !res.model || typeof res.model !== 'object') return err('syntax');
    return NORMALIZERS[kind](res.model);
  } catch {
    return err('internal');
  }
}
