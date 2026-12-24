import { spawnSync } from "node:child_process"; import path from "node:path"; import { fileURLToPath } from "node:url";
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
export const CASES = [
  { id: "Flowchart-rest", K: "Flowchart", src: "flowchart TD\n  T{T constant?}\n  U[ΔU = 0]\n  Q[Q = W]\n  F[Find ΔU]\n  T -->|yes| U\n  U --> Q\n  T -->|no| F\n  F --> Q\n", alt: "Which equation fits this process?", e: [] },
  { id: "Flowchart-asked", K: "Flowchart", src: "flowchart TD\n  T{T constant?}\n  U[ΔU = 0]\n  Q[Q = W]\n  F[Find ΔU]\n  T -->|yes| U\n  U --> Q\n  T -->|no| F\n  F --> Q\n", alt: "Which equation fits this process?", e: ["Q = W"] },
  { id: "Flowchart-next", K: "Flowchart", src: "flowchart TD\n  T{T constant?}\n  U[ΔU = 0]\n  Q[Q = W]\n  F[Find ΔU]\n  T -->|yes| U\n  U --> Q\n  T -->|no| F\n  F --> Q\n", alt: "Which equation fits this process?", e: ["Q = W", "T constant?"] },
  { id: "State-rest", K: "State", src: "stateDiagram-v2\n  [*] --> Trying\n  Trying --> Checking\n  Checking --> Solved: right\n  Solved --> [*]\n  state \"Cluck unlocks\" as C\n  Checking --> C: wrong\n", alt: "When does Cluck open?", e: [] },
  { id: "State-asked", K: "State", src: "stateDiagram-v2\n  [*] --> Trying\n  Trying --> Checking\n  Checking --> Solved: right\n  Solved --> [*]\n  state \"Cluck unlocks\" as C\n  Checking --> C: wrong\n", alt: "When does Cluck open?", e: ["Cluck unlocks"] },
  { id: "State-next", K: "State", src: "stateDiagram-v2\n  [*] --> Trying\n  Trying --> Checking\n  Checking --> Solved: right\n  Solved --> [*]\n  state \"Cluck unlocks\" as C\n  Checking --> C: wrong\n", alt: "When does Cluck open?", e: ["Cluck unlocks", "Checking"] },
  { id: "Sequence-rest", K: "Sequence", src: "sequenceDiagram\n  participant S as Student\n  participant C as Cluck\n  participant G as Grader\n  S->>C: Answer\n  C->>G: Check step 4\n  G-->>C: Sign wrong\n  C-->>S: Explain\n", alt: "A wrong answer", e: [] },
  { id: "Sequence-asked", K: "Sequence", src: "sequenceDiagram\n  participant S as Student\n  participant C as Cluck\n  participant G as Grader\n  S->>C: Answer\n  C->>G: Check step 4\n  G-->>C: Sign wrong\n  C-->>S: Explain\n", alt: "A wrong answer", e: ["Grader"] },
  { id: "Sequence-next", K: "Sequence", src: "sequenceDiagram\n  participant S as Student\n  participant C as Cluck\n  participant G as Grader\n  S->>C: Answer\n  C->>G: Check step 4\n  G-->>C: Sign wrong\n  C-->>S: Explain\n", alt: "A wrong answer", e: ["Grader", "Cluck"] },
  { id: "Mindmap-rest", K: "Mindmap", src: "mindmap\n  root((First law))\n    Heat\n      Q in\n      Q out\n    Work\n      W by gas\n      W on gas\n", alt: "First law anatomy", e: [] },
  { id: "Mindmap-asked", K: "Mindmap", src: "mindmap\n  root((First law))\n    Heat\n      Q in\n      Q out\n    Work\n      W by gas\n      W on gas\n", alt: "First law anatomy", e: ["Work"] },
  { id: "Mindmap-next", K: "Mindmap", src: "mindmap\n  root((First law))\n    Heat\n      Q in\n      Q out\n    Work\n      W by gas\n      W on gas\n", alt: "First law anatomy", e: ["Work", "First law"] },
  { id: "Mindmap-leaf-asked", K: "Mindmap", src: "mindmap\n  root((First law))\n    Heat\n      Q in\n      Q out\n    Work\n      W by gas\n      W on gas\n", alt: "First law anatomy", e: ["W by gas", "Work"] },
  { id: "Mindmap-leaf-next", K: "Mindmap", src: "mindmap\n  root((First law))\n    Heat\n      Q in\n      Q out\n    Work\n      W by gas\n      W on gas\n", alt: "First law anatomy", e: ["Work", "W by gas"] },
  { id: "Mindmap-fan-3x1-rest", K: "Mindmap", src: "mindmap\n  root((Study plan))\n    Reading\n      Scan notes\n    Practice\n      Solve set\n    Review\n      Retest\n", alt: "Study map", e: [] },
  { id: "Mindmap-fan-3x1-asked", K: "Mindmap", src: "mindmap\n  root((Study plan))\n    Reading\n      Scan notes\n    Practice\n      Solve set\n    Review\n      Retest\n", alt: "Study map", e: ["Practice"] },
  { id: "Mindmap-fan-3x1-next", K: "Mindmap", src: "mindmap\n  root((Study plan))\n    Reading\n      Scan notes\n    Practice\n      Solve set\n    Review\n      Retest\n", alt: "Study map", e: ["Practice", "Study plan"] },
  { id: "Mindmap-fan-4-rest", K: "Mindmap", src: "mindmap\n  root((Plant care))\n    Water\n    Light\n    Soil\n    Air\n", alt: "Study map", e: [] },
  { id: "Mindmap-fan-4-asked", K: "Mindmap", src: "mindmap\n  root((Plant care))\n    Water\n    Light\n    Soil\n    Air\n", alt: "Study map", e: ["Light"] },
  { id: "Mindmap-fan-4-next", K: "Mindmap", src: "mindmap\n  root((Plant care))\n    Water\n    Light\n    Soil\n    Air\n", alt: "Study map", e: ["Light", "Soil"] },
  { id: "Mindmap-fan-6-rest", K: "Mindmap", src: "mindmap\n  root((Energy))\n    Heat\n    Work\n    Mass\n    Light\n    Sound\n    Spin\n", alt: "Study map", e: [] },
  { id: "Mindmap-fan-6-asked", K: "Mindmap", src: "mindmap\n  root((Energy))\n    Heat\n    Work\n    Mass\n    Light\n    Sound\n    Spin\n", alt: "Study map", e: ["Spin"] },
  { id: "Mindmap-fan-6-next", K: "Mindmap", src: "mindmap\n  root((Energy))\n    Heat\n    Work\n    Mass\n    Light\n    Sound\n    Spin\n", alt: "Study map", e: ["Spin", "Energy"] },
  { id: "Mindmap-fan-1x4-rest", K: "Mindmap", src: "mindmap\n  root((First law))\n    Signs\n      Q in\n      Q out\n      W by gas\n      W on gas\n", alt: "Study map", e: [] },
  { id: "Mindmap-fan-1x4-asked", K: "Mindmap", src: "mindmap\n  root((First law))\n    Signs\n      Q in\n      Q out\n      W by gas\n      W on gas\n", alt: "Study map", e: ["W by gas"] },
  { id: "Mindmap-fan-1x4-next", K: "Mindmap", src: "mindmap\n  root((First law))\n    Signs\n      Q in\n      Q out\n      W by gas\n      W on gas\n", alt: "Study map", e: ["W by gas", "Signs"] },
  { id: "Mindmap-fan-210-rest", K: "Mindmap", src: "mindmap\n  root((Gas))\n    Heat\n      Q in\n      Q out\n    Work\n      W by gas\n    Energy\n", alt: "Study map", e: [] },
  { id: "Mindmap-fan-210-asked", K: "Mindmap", src: "mindmap\n  root((Gas))\n    Heat\n      Q in\n      Q out\n    Work\n      W by gas\n    Energy\n", alt: "Study map", e: ["Q out"] },
  { id: "Mindmap-fan-210-next", K: "Mindmap", src: "mindmap\n  root((Gas))\n    Heat\n      Q in\n      Q out\n    Work\n      W by gas\n    Energy\n", alt: "Study map", e: ["Q out", "W by gas"] },
  { id: "Mindmap-fan-long-rest", K: "Mindmap", src: "mindmap\n  root((First law))\n    Heat\n      Q in\n    Work done by the gas while the piston moves up very slowly ok\n      W by gas\n      W on gas\n", alt: "Study map", e: [] },
  { id: "Mindmap-fan-long-asked", K: "Mindmap", src: "mindmap\n  root((First law))\n    Heat\n      Q in\n    Work done by the gas while the piston moves up very slowly ok\n      W by gas\n      W on gas\n", alt: "Study map", e: ["Heat"] },
  { id: "Mindmap-fan-long-next", K: "Mindmap", src: "mindmap\n  root((First law))\n    Heat\n      Q in\n    Work done by the gas while the piston moves up very slowly ok\n      W by gas\n      W on gas\n", alt: "Study map", e: ["Heat", "Work done by the gas while the piston moves up very slowly ok"] },
  { id: "Mindmap-fan-words-rest", K: "Mindmap", src: "mindmap\n  root((Thermodynamics))\n    Equilibrium constant\n      Spontaneous reaction\n    Electrochemistry\n      Concentration cell\n", alt: "Study map", e: [] },
  { id: "Mindmap-fan-words-asked", K: "Mindmap", src: "mindmap\n  root((Thermodynamics))\n    Equilibrium constant\n      Spontaneous reaction\n    Electrochemistry\n      Concentration cell\n", alt: "Study map", e: ["Equilibrium constant"] },
  { id: "Mindmap-fan-words-next", K: "Mindmap", src: "mindmap\n  root((Thermodynamics))\n    Equilibrium constant\n      Spontaneous reaction\n    Electrochemistry\n      Concentration cell\n", alt: "Study map", e: ["Equilibrium constant", "Thermodynamics"] },
  { id: "Pie-5-rest", K: "Pie", src: "pie\n  \"Units\" : 40\n  \"Sign\" : 25\n  \"Moles\" : 15\n  \"Vector\" : 12\n  \"Rounding\" : 8\n", alt: "Points lost by mistake", e: [] },
  { id: "Pie-5-asked", K: "Pie", src: "pie\n  \"Units\" : 40\n  \"Sign\" : 25\n  \"Moles\" : 15\n  \"Vector\" : 12\n  \"Rounding\" : 8\n", alt: "Points lost by mistake", e: ["Units"] },
  { id: "Pie-5-touch", K: "Pie", src: "pie\n  \"Units\" : 40\n  \"Sign\" : 25\n  \"Moles\" : 15\n  \"Vector\" : 12\n  \"Rounding\" : 8\n", alt: "Points lost by mistake", e: ["Units", "Sign"] },
  { id: "Pie-5-apart", K: "Pie", src: "pie\n  \"Units\" : 40\n  \"Sign\" : 25\n  \"Moles\" : 15\n  \"Vector\" : 12\n  \"Rounding\" : 8\n", alt: "Points lost by mistake", e: ["Units", "Moles"] },
  { id: "Pie-5-small", K: "Pie", src: "pie\n  \"Units\" : 40\n  \"Sign\" : 25\n  \"Moles\" : 15\n  \"Vector\" : 12\n  \"Rounding\" : 8\n", alt: "Points lost by mistake", e: ["Rounding", "Units"] },
  { id: "Pie-4-rest", K: "Pie", src: "pie\n  \"Units\" : 45\n  \"Sign\" : 30\n  \"Moles\" : 15\n  \"Vector\" : 10\n", alt: "Points lost by mistake", e: [] },
  { id: "Pie-3-rest", K: "Pie", src: "pie\n  \"Units\" : 55\n  \"Sign\" : 30\n  \"Moles\" : 15\n", alt: "Points lost by mistake", e: [] },
  { id: "Pie-3-touch", K: "Pie", src: "pie\n  \"Units\" : 55\n  \"Sign\" : 30\n  \"Moles\" : 15\n", alt: "Points lost by mistake", e: ["Moles", "Units"] },
  { id: "Pie-2-rest", K: "Pie", src: "pie\n  \"Right\" : 70\n  \"Wrong\" : 30\n", alt: "Right and wrong", e: [] },
  { id: "Pie-2-touch", K: "Pie", src: "pie\n  \"Right\" : 70\n  \"Wrong\" : 30\n", alt: "Right and wrong", e: ["Wrong", "Right"] },
  { id: "Timeline-look-3", K: "Timeline", src: "timeline\n  1824 : Carnot\n  1843 : Joule : heat is work\n  1850 : Clausius : first law\n", alt: "Thermo milestones", e: [] },
  { id: "Timeline-one-3", K: "Timeline", src: "timeline\n  1824 : Carnot\n  1843 : Joule : heat is work\n  1850 : Clausius : first law\n", alt: "Thermo milestones", e: ["1850"] },
  { id: "Timeline-together-3", K: "Timeline", src: "timeline\n  1824 : Carnot\n  1843 : Joule : heat is work\n  1850 : Clausius : first law\n", alt: "Thermo milestones", e: ["1824","1850"] },
  { id: "Timeline-look-6", K: "Timeline", src: "timeline\n  1824 : Carnot : best engine\n  1843 : Joule : heat is work\n  1850 : Clausius : first law\n  1877 : Boltzmann : counts states\n  1900 : Planck : energy steps\n  1906 : Nernst : third law\n", alt: "Thermo milestones", e: [] },
  { id: "Timeline-one-6", K: "Timeline", src: "timeline\n  1824 : Carnot : best engine\n  1843 : Joule : heat is work\n  1850 : Clausius : first law\n  1877 : Boltzmann : counts states\n  1900 : Planck : energy steps\n  1906 : Nernst : third law\n", alt: "Thermo milestones", e: ["1850"] },
  { id: "Timeline-together-6", K: "Timeline", src: "timeline\n  1824 : Carnot : best engine\n  1843 : Joule : heat is work\n  1850 : Clausius : first law\n  1877 : Boltzmann : counts states\n  1900 : Planck : energy steps\n  1906 : Nernst : third law\n", alt: "Thermo milestones", e: ["1850","1824"] },
  { id: "Timeline-look-words", K: "Timeline", src: "timeline\n  First : Read the graph\n  Then : Find the slope : rise over run\n  Next : Check the sign\n  Last : Write the units\n", alt: "Thermo milestones", e: [] },
  { id: "Timeline-together-words", K: "Timeline", src: "timeline\n  First : Read the graph\n  Then : Find the slope : rise over run\n  Next : Check the sign\n  Last : Write the units\n", alt: "Thermo milestones", e: ["Then","Last"] },
  { id: "Timeline-look-long", K: "Timeline", src: "timeline\n  1843 : Joule measures the heat that comes from falling weights\n  1850 : Clausius writes the first law down : energy of a closed system stays the same\n  1906 : Nernst\n", alt: "Thermo milestones", e: [] } ];
const PY = `
import json, sys
sys.path.insert(0, "tests"); sys.path.insert(0, "server")
from cluck_reply_checks import livefig, views_gate
ctx = livefig.context("KIND1", "A ladder leans on a wall. How long is the ladder? 55 30 0 4 15 40 25 12 8 45 10 70 1824 1843 1850 1877 1900 1906", "", [5.0])
out = []
for it in json.load(sys.stdin):
    f = views_gate.Fence(ctx); b = "root = View([d])\\nd = Diagram(" + json.dumps(it["source"]) + ", " + json.dumps(it["alt"]) + ", " + json.dumps(it.get("emphasis") or []) + ")"; r = "Here it is:\\n\`\`\`openui\\n" + b + "\\n\`\`\`\\n"; out.append({"text": "".join(f.feed(r[i:i+53]) for i in range(0, len(r), 53)) + f.end(), "log": f.log})
sys.stdout.write(json.dumps(out, ensure_ascii=False))
`;
// Graphs without a reference svg (not in CASES): long words and side lines that were drawn wrong once (brief point 4b).
export const RED = [
  { kind: "sequence", name: "two long actors", src: "sequenceDiagram\n  participant A as Phosphofructokinase\n  participant B as Thermodynamics\n  A->>B: phosphorylation\n  B-->>A: activation energy\n", picks: ["Thermodynamics", "Phosphofructokinase"] },
  { kind: "sequence", name: "three long actors", src: "sequenceDiagram\n  participant A as Stoichiometry\n  participant B as Thermodynamics\n  participant C as Equilibrium\n  A->>B: moles\n  B->>C: energy\n", picks: ["Thermodynamics", "Stoichiometry"] },
  { kind: "sequence", name: "one long actor, two short", src: "sequenceDiagram\n  participant A as Heat\n  participant B as Boil\n  participant C as Phosphofructokinase\n  C->>A: catalyst\n  A-->>C: yes\n  B->>C: melt\n", picks: ["Phosphofructokinase", "Heat"] },
  { kind: "sequence", name: "long message", src: "sequenceDiagram\n  participant A as Ana\n  participant B as Ben\n  participant C as Cy\n  A->>B: electronegativity\n  B->>C: ok\n", picks: ["Ana", "Ben"] },
  { kind: "sequence", name: "message over a life line", src: "sequenceDiagram\n  participant A as Thermodynamics\n  participant B as Ben\n  participant C as Cy\n  A->>B: electronegativity\n  B->>C: phosphofructokinase\n  C->>C: tetraiodophenolphthalein\n", picks: ["Ben", "Cy"] },
  { kind: "flowchart", name: "long label", src: "flowchart TD\n  A[Bond] -->|electronegativity| B[Polar]\n", picks: ["Polar", "Bond"] },
  { kind: "state", name: "long labels both ways", src: "stateDiagram-v2\n  [*] --> Wait\n  Wait --> Ready: ok\n  Ready --> Wait: electronegativity\n", picks: ["Ready", "Wait"] },
  { kind: "flowchart", name: "two lines skip", src: "flowchart TD\n  A[Start] --> B[Heat]\n  B --> C[Melt]\n  C --> D[Boil]\n  A --> D\n  A --> C\n", picks: ["Boil", "Start"] },
  { kind: "flowchart", name: "side lines overlap", src: "flowchart TD\n  A[Read] --> B[Plan]\n  B --> C[Solve]\n  C --> D[Check]\n  A --> C\n  B --> D\n", picks: ["Check", "Read"] },
  { kind: "flowchart", name: "three overlap, one crossing stays", src: "flowchart TD\n  A[One] --> B[Two]\n  B --> C[Three]\n  C --> D[Four]\n  D --> E[Five]\n  E --> F[Six]\n  A --> D\n  B --> E\n  C --> F\n", picks: ["Six", "One"] },
  { kind: "flowchart", name: "in and out at a diamond", src: "flowchart TD\n  A[Guess] --> B{Small x?}\n  B -->|yes| C[Report]\n  B -->|no| A\n  C -->|again| B\n", picks: ["Guess", "Report"] },
  { kind: "state", name: "freeze and condense", src: "stateDiagram-v2\n  [*] --> Solid\n  Solid --> Liquid: melt\n  Liquid --> Gas: boil\n  Gas --> Liquid: condense\n  Liquid --> Solid: freeze\n", picks: ["Liquid", "Gas"] },
  { kind: "state", name: "stop and again", src: "stateDiagram-v2\n  Idle --> Work\n  Work --> Rest\n  Rest --> Work: again\n  Work --> Idle: stop\n", picks: ["Idle", "Work"] },
];
const mindWords = n => [n.label, ...n.children.flatMap(mindWords)];
// every word a parsed source brings, for measureRepair
export const namesOf = d => d.kind === "sequence" ? [...d.actors.map(a => a.label), ...d.messages.map(m => m.text)] : d.kind === "mindmap" ? mindWords(d.root) : [...d.nodes.map(n => n.label), ...d.edges.map(e => e.label)];
export function gatePrograms() { const items = CASES.map(c => ({ kind: "diagram", source: c.src, alt: c.alt, emphasis: c.e })), r = spawnSync("python3", ["-c", PY], { cwd: ROOT, input: JSON.stringify(items), encoding: "utf8", env: { ...process.env, STEM_TODAY: "2026-10-23", FIG_DIAGRAM: "1" } });
  if (r.status !== 0) throw new Error(`gate failed: ${r.stderr || r.stdout}`);
  const rows = JSON.parse(r.stdout), out = rows.map(x => (/```openui\n([\s\S]*?)\n```/.exec(x.text) || [])[1] || "");
  CASES.forEach((c, i) => { if (!out[i] || !out[i].includes("Diagram(")) throw new Error(`${c.id}: gate dropped the reply (${rows[i].log})`); }); return out; }
