#!/usr/bin/env node
/* prod-smoke (AC5.4): the public checks of ship.sh's smoke, against a live URL with plain fetch (no `vercel curl`, so it only works
   on a URL without a login wall: production). Used after a live ship and after a rollback.
     node tools/operations/prod-smoke.mjs <url> [--expect-sha <sha>] [--repo <owner/name>]
   --repo: a live sha that is a NEWER main descendant of <sha> passes too. Two PRs can merge < 60 s apart, so the ship run for A can
   go live after origin/main already moved to B; live deploys main only, so B = a newer descendant, not a red (GitHub compare API).
   exit 0 = every check ok, 1 = a check failed (or the URL is bad), 2 = usage. Each request has a 10 s timeout; <= 8 requests, so < 60 s. */
import { pathToFileURL } from "node:url";

const TIMEOUT_MS = 10_000;

// Compare <expectSha>...<liveSha> in <repo>: "ahead" (or "identical") = live contains the shipped commit. Any error is a red.
export async function newerDescendant({ expectSha, liveSha, repo, fetchImpl = fetch, token = "" } = {}) {
  if (!repo) return { ok: false, note: "no --repo to verify a newer live sha" };
  const api = (process.env.GITHUB_API_URL || "https://api.github.com").replace(/\/+$/, "");
  try {
    const r = await fetchImpl(`${api}/repos/${repo}/compare/${encodeURIComponent(expectSha)}...${encodeURIComponent(liveSha)}`, {
      headers: { accept: "application/vnd.github+json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
      signal: AbortSignal.timeout(TIMEOUT_MS), redirect: "follow",
    });
    if (r.status !== 200) return { ok: false, note: `compare API status ${r.status}` };
    const j = JSON.parse(await r.text());
    return { ok: j.status === "ahead" || j.status === "identical", note: `compare ${j.status || "no status"}` };
  } catch (e) { return { ok: false, note: `compare failed: ${e.message}` }; }
}

export async function smoke(base, { expectSha = "", repo = "", fetchImpl = fetch, token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || "" } = {}) {
  let root;
  try { root = new URL(base); if (!/^https?:$/.test(root.protocol)) throw new Error("not http(s)"); } catch { return [{ what: "url", ok: false, note: `bad URL ${base}` }]; }
  const get = async (path, init) => {
    try {
      const r = await fetchImpl(new URL(path, root), { ...init, signal: AbortSignal.timeout(TIMEOUT_MS), redirect: "follow" });
      return { status: r.status, text: await r.text() };
    } catch (e) { return { status: 0, text: "", err: e.message }; }
  };
  const res = [];
  const check = (what, ok, note = "") => res.push({ what, ok: !!ok, note });
  let r = await get("/");
  check("page loads", r.status === 200, r.err || `status ${r.status}`);
  r = await get("/version.json");
  let v = null; try { v = JSON.parse(r.text); } catch { /* not json */ }
  check("version.json", r.status === 200 && v && v.sha, r.err || `status ${r.status}`);
  if (expectSha) {
    const same = !!(v && v.sha && (expectSha.startsWith(v.sha) || v.sha.startsWith(expectSha)));
    let ok = same, note = same ? "" : `live ${v && v.sha} vs ${expectSha}`;
    if (!same && v && v.sha) {
      const d = await newerDescendant({ expectSha, liveSha: v.sha, repo, fetchImpl, token });
      ok = d.ok; note = `live ${v.sha} vs ${expectSha}: ${d.note}`;
    }
    check("version is the expected sha or a newer main descendant", ok, note);
  }
  r = await get("/p/PHYS_F3N.json"); check("a problem loads", r.status === 200, r.err || `status ${r.status}`);
  r = await get("/problems.json"); check("answers stay hidden", r.status === 404, r.err || `status ${r.status}`);
  r = await get("/banks/BANK_P2X.json"); check("banks stay hidden", r.status === 404, r.err || `status ${r.status}`);
  r = await get("/check", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: "PHYS_F3N", answer: "3.2" }) });
  check("grading works", r.status === 200 && r.text.includes('"correct"'), r.err || `status ${r.status}`);
  return res;
}

export async function main(argv) {
  const url = argv[0], i = argv.indexOf("--expect-sha"), ri = argv.indexOf("--repo");
  if (!url || url.startsWith("-")) { console.error("usage: prod-smoke.mjs <url> [--expect-sha <sha>] [--repo <owner/name>]"); return 2; }
  const res = await smoke(url, { expectSha: i >= 0 ? argv[i + 1] || "" : "", repo: ri >= 0 ? argv[ri + 1] || "" : "" });
  for (const c of res) console.log(`  ${c.ok ? "ok  " : "FAIL"} ${c.what}${c.ok ? "" : ` (${c.note})`}`);
  const bad = res.some((c) => !c.ok);
  console.log(bad ? `SMOKE RED: ${url}` : "smoke green");
  return bad ? 1 : 0;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exit(await main(process.argv.slice(2)));
