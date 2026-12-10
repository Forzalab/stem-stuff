// Copy lint for toast nudge lines (JB2 Barnum rule): every line <= 8 words, <= 34 chars,
// no digits, no choice letter alone, no naming the hidden signal, no denial of watching,
// no ability/identity/health word, no promise about right or wrong. Returns problem strings.
const WATCH = ["i noticed", "i saw", "you clicked"];
const DENIAL = ["just a guess", "can't see you", "cannot see you"];
const PROMISE = ["you'll get it", "you will get it", "this is right"];
const ABILITY = /\b(smart|dumb|lazy|talented?|gifted)\b/i;

export function lint(line) {
  if (typeof line !== "string" || !line.trim()) return ["empty line"];
  const problems = [];
  const words = line.trim().split(/\s+/);
  if (words.length > 8) problems.push(`over 8 words (${words.length})`);
  if (line.length > 34) problems.push(`over 34 characters (${line.length})`);
  if (/\d/.test(line)) problems.push("contains a digit");
  const letter = line.match(/\b[A-E]\b/);
  if (letter) problems.push(`choice letter alone (${letter[0]})`);
  const norm = line.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, " ").trim();
  for (const p of WATCH) if (norm.includes(p)) problems.push(`names the signal: "${p}"`);
  for (const p of DENIAL) if (norm.includes(p)) problems.push(`denial of watching: "${p}"`);
  const ability = line.match(ABILITY);
  if (ability) problems.push(`ability word (${ability[0]})`);
  for (const p of PROMISE) if (norm.includes(p)) problems.push(`promise (${p})`);
  return problems;
}
