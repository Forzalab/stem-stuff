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
  { id: "Pie", K: "Pie", src: "pie\n  \"Units\" : 55\n  \"Sign\" : 30\n  \"Moles\" : 15\n", alt: "Points lost by mistake", e: ["Units"] },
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
ctx = livefig.context("KIND1", "A ladder leans on a wall. How long is the ladder? 55 30 0 4 15 1824 1843 1850 1877 1900 1906", "", [5.0])
out = []
for it in json.load(sys.stdin):
    f = views_gate.Fence(ctx); b = "root = View([d])\\nd = Diagram(" + json.dumps(it["source"]) + ", " + json.dumps(it["alt"]) + ", " + json.dumps(it.get("emphasis") or []) + ")"; r = "Here it is:\\n\`\`\`openui\\n" + b + "\\n\`\`\`\\n"; out.append({"text": "".join(f.feed(r[i:i+53]) for i in range(0, len(r), 53)) + f.end(), "log": f.log})
sys.stdout.write(json.dumps(out, ensure_ascii=False))
`;
export function gatePrograms() { const items = CASES.map(c => ({ kind: "diagram", source: c.src, alt: c.alt, emphasis: c.e })), r = spawnSync("python3", ["-c", PY], { cwd: ROOT, input: JSON.stringify(items), encoding: "utf8", env: { ...process.env, STEM_TODAY: "2026-10-23", FIG_DIAGRAM: "1" } });
  if (r.status !== 0) throw new Error(`gate failed: ${r.stderr || r.stdout}`);
  const rows = JSON.parse(r.stdout), out = rows.map(x => (/```openui\n([\s\S]*?)\n```/.exec(x.text) || [])[1] || "");
  CASES.forEach((c, i) => { if (!out[i] || !out[i].includes("Diagram(")) throw new Error(`${c.id}: gate dropped the reply (${rows[i].log})`); }); return out; }
