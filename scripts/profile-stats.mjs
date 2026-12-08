// Generates branded, animated GitHub stats SVGs for the profile README.
// Runs in GitHub Actions (see .github/workflows/profile-assets.yml). No dependencies: Node 18+.
//   env GITHUB_TOKEN  token for the GraphQL API (the workflow's built-in token is enough)
//   env GH_USER       GitHub login (defaults to YoussefMo-22)
//   env OUT_DIR       output folder (defaults to dist)
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const USER = process.env.GH_USER || "YoussefMo-22";
const OUT = process.env.OUT_DIR || "dist";
const TOKEN = process.env.GITHUB_TOKEN;
if (!TOKEN) throw new Error("GITHUB_TOKEN is required");

// Brand palette (matches banner illustration)
const C = {
  bg: "#0a0f1e", panel: "#0f1a30", border: "#1e3a5f",
  cyan: "#22d3ee", gold: "#f6b93b", text: "#e2e8f0", muted: "#94a3b8", dim: "#64748b",
};
const LANG_COLORS = [C.cyan, C.gold, "#38bdf8", "#fb923c", "#a78bfa", "#4ade80"];
const FONT = "'Segoe UI',-apple-system,'Helvetica Neue',Arial,sans-serif";
const MONO = "'Fira Code',Consolas,'Courier New',monospace";

const query = `query($login:String!){
  user(login:$login){
    followers{totalCount}
    pullRequests{totalCount}
    repositories(ownerAffiliations:OWNER,isFork:false,first:100,orderBy:{field:STARGAZERS,direction:DESC}){
      totalCount
      nodes{ stargazerCount languages(first:10,orderBy:{field:SIZE,direction:DESC}){ edges{ size node{ name } } } }
    }
    contributionsCollection{
      totalCommitContributions
      contributionCalendar{ totalContributions weeks{ contributionDays{ date contributionCount } } }
    }
  }
}`;

const res = await fetch("https://api.github.com/graphql", {
  method: "POST",
  headers: { Authorization: `bearer ${TOKEN}`, "Content-Type": "application/json", "User-Agent": "profile-stats" },
  body: JSON.stringify({ query, variables: { login: USER } }),
});
const json = await res.json();
if (!res.ok || json.errors) throw new Error(`GitHub API error: ${JSON.stringify(json.errors || json)}`);
const u = json.data.user;

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const fmt = (n) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : String(n));

// ── data ──────────────────────────────────────────────────────────
const cal = u.contributionsCollection.contributionCalendar;
const days = cal.weeks.flatMap((w) => w.contributionDays);
const stars = u.repositories.nodes.reduce((s, r) => s + r.stargazerCount, 0);
const stats = [
  ["Contributions (last year)", cal.totalContributions, "◆"],
  ["Commits (last year)", u.contributionsCollection.totalCommitContributions, "⌘"],
  ["Pull requests", u.pullRequests.totalCount, "⇄"],
  ["Public repositories", u.repositories.totalCount, "▣"],
  ["Stars earned", stars, "★"],
  ["Followers", u.followers.totalCount, "◉"],
];

const langBytes = {};
for (const r of u.repositories.nodes)
  for (const e of r.languages.edges) langBytes[e.node.name] = (langBytes[e.node.name] || 0) + e.size;
const totalBytes = Object.values(langBytes).reduce((a, b) => a + b, 0) || 1;
const langs = Object.entries(langBytes).sort((a, b) => b[1] - a[1]).slice(0, 6)
  .map(([name, size], i) => ({ name, pct: (size / totalBytes) * 100, color: LANG_COLORS[i] }));

// ── card 1: stats ────────────────────────────────────────────────
function statsCard() {
  const W = 495, H = 195;
  const rows = stats.map(([label, value, icon], i) => {
    const y = 66 + i * 21;
    return `<g class="row" style="animation-delay:${0.15 + i * 0.12}s">
      <text x="26" y="${y}" fill="${C.cyan}" font-size="13">${icon}</text>
      <text x="46" y="${y}" fill="${C.muted}" font-size="13">${label}</text>
      <text x="300" y="${y}" fill="${C.text}" font-size="13" font-weight="700" text-anchor="end">${fmt(value)}</text>
    </g>`;
  }).join("");
  const total = cal.totalContributions;
  const r = 46, circ = 2 * Math.PI * r;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="GitHub stats for ${esc(USER)}">
  <style>
    text{font-family:${FONT}}
    .row{opacity:0;animation:in .5s ease-out forwards}
    @keyframes in{from{opacity:0;transform:translateX(-8px)}to{opacity:1;transform:none}}
    .ring{stroke-dasharray:${circ};stroke-dashoffset:${circ};animation:draw 1.6s cubic-bezier(.6,0,.2,1) .3s forwards}
    @keyframes draw{to{stroke-dashoffset:${circ * 0.08}}}
    .num{opacity:0;animation:in .6s ease-out 1.2s forwards}
  </style>
  <defs><linearGradient id="rg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${C.cyan}"/><stop offset="100%" stop-color="${C.gold}"/></linearGradient></defs>
  <rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="12" fill="${C.bg}" stroke="${C.border}"/>
  <text x="26" y="34" fill="${C.gold}" font-size="17" font-weight="700">GitHub Pulse</text>
  <text x="${W - 26}" y="34" fill="${C.dim}" font-size="12" font-family="${MONO}" text-anchor="end">@${esc(USER)}</text>
  ${rows}
  <g transform="translate(398 104)">
    <circle r="${r}" fill="none" stroke="${C.border}" stroke-width="8"/>
    <circle class="ring" r="${r}" fill="none" stroke="url(#rg)" stroke-width="8" stroke-linecap="round" transform="rotate(-90)"/>
    <g class="num">
      <text y="6" text-anchor="middle" fill="${C.text}" font-size="24" font-weight="800">${fmt(total)}</text>
      <text y="26" text-anchor="middle" fill="${C.muted}" font-size="10">contributions</text>
    </g>
  </g>
</svg>`;
}

// ── card 2: top languages ────────────────────────────────────────
function langsCard() {
  const W = 495, H = 195, barX = 26, barW = W - 52;
  let x = barX;
  const segs = langs.map((l, i) => {
    const w = (l.pct / 100) * barW;
    const s = `<rect class="seg" style="animation-delay:${0.2 + i * 0.15}s" x="${x.toFixed(1)}" y="52" width="${Math.max(w, 2).toFixed(1)}" height="10" fill="${l.color}"/>`;
    x += w;
    return s;
  }).join("");
  const legend = langs.map((l, i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const lx = 26 + col * 230, ly = 98 + row * 30;
    return `<g class="row" style="animation-delay:${0.6 + i * 0.1}s">
      <circle cx="${lx + 6}" cy="${ly - 4}" r="6" fill="${l.color}"/>
      <text x="${lx + 20}" y="${ly}" fill="${C.text}" font-size="13">${esc(l.name)}</text>
      <text x="${lx + 205}" y="${ly}" fill="${C.muted}" font-size="12" font-family="${MONO}" text-anchor="end">${l.pct.toFixed(1)}%</text>
    </g>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Most used languages">
  <style>
    text{font-family:${FONT}}
    .seg{transform-box:fill-box;transform-origin:left;transform:scaleX(0);animation:grow .7s cubic-bezier(.3,.9,.3,1) forwards}
    @keyframes grow{to{transform:scaleX(1)}}
    .row{opacity:0;animation:in .5s ease-out forwards}
    @keyframes in{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
  </style>
  <defs><clipPath id="bar"><rect x="${barX}" y="52" width="${barW}" height="10" rx="5"/></clipPath></defs>
  <rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="12" fill="${C.bg}" stroke="${C.border}"/>
  <text x="26" y="34" fill="${C.gold}" font-size="17" font-weight="700">Most Used Languages</text>
  <rect x="${barX}" y="52" width="${barW}" height="10" rx="5" fill="${C.panel}"/>
  <g clip-path="url(#bar)">${segs}</g>
  ${legend || `<text x="26" y="110" fill="${C.muted}" font-size="13">No language data yet</text>`}
</svg>`;
}

// ── card 3: contribution rhythm (last 31 days) ───────────────────
function activityCard() {
  const W = 1000, H = 260, L = 50, R = 24, T = 62, B = 46;
  const last = days.slice(-31);
  const max = Math.max(4, ...last.map((d) => d.contributionCount));
  const px = (i) => L + (i / (last.length - 1)) * (W - L - R);
  const py = (v) => H - B - (v / max) * (H - T - B);
  const pts = last.map((d, i) => [px(i), py(d.contributionCount)]);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  const area = `${line} L${px(last.length - 1).toFixed(1)} ${H - B} L${L} ${H - B} Z`;
  const grid = [0, 0.5, 1].map((f) => {
    const v = Math.round(max * f), y = py(v);
    return `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" stroke="${C.border}" stroke-dasharray="3 5"/>
      <text x="${L - 10}" y="${y + 4}" fill="${C.dim}" font-size="11" text-anchor="end" font-family="${MONO}">${v}</text>`;
  }).join("");
  const labels = last.map((d, i) => (i % 5 === 0 || i === last.length - 1)
    ? `<text x="${px(i)}" y="${H - B + 22}" fill="${C.dim}" font-size="11" text-anchor="middle" font-family="${MONO}">${d.date.slice(5)}</text>` : "").join("");
  const dots = pts.map(([x, y], i) =>
    `<circle class="dot" style="animation-delay:${1.2 + i * 0.03}s" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.5" fill="${C.gold}" stroke="${C.bg}" stroke-width="1.5"/>`).join("");
  const month = last.reduce((s, d) => s + d.contributionCount, 0);
  const len = 2600;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Contributions over the last 31 days">
  <style>
    text{font-family:${FONT}}
    .line{stroke-dasharray:${len};stroke-dashoffset:${len};animation:draw 2s cubic-bezier(.6,0,.2,1) .2s forwards}
    @keyframes draw{to{stroke-dashoffset:0}}
    .area{opacity:0;animation:fade 1s ease-out 1s forwards}
    @keyframes fade{to{opacity:1}}
    .dot{opacity:0;animation:fade .3s ease-out forwards}
  </style>
  <defs>
    <linearGradient id="ag" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${C.cyan}" stop-opacity=".35"/><stop offset="100%" stop-color="${C.cyan}" stop-opacity="0"/></linearGradient>
    <linearGradient id="lg" gradientUnits="userSpaceOnUse" x1="${L}" y1="0" x2="${W - R}" y2="0"><stop offset="0%" stop-color="${C.cyan}"/><stop offset="100%" stop-color="${C.gold}"/></linearGradient>
  </defs>
  <rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="14" fill="${C.bg}" stroke="${C.border}"/>
  <text x="${L}" y="36" fill="${C.gold}" font-size="17" font-weight="700">Contribution Rhythm</text>
  <text x="${W - R}" y="36" fill="${C.muted}" font-size="13" text-anchor="end"><tspan fill="${C.cyan}" font-weight="700">${month}</tspan> contributions · last 31 days</text>
  ${grid}${labels}
  <path class="area" d="${area}" fill="url(#ag)"/>
  <path class="line" d="${line}" fill="none" stroke="url(#lg)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
  ${dots}
</svg>`;
}

await mkdir(OUT, { recursive: true });
await writeFile(join(OUT, "stats.svg"), statsCard());
await writeFile(join(OUT, "languages.svg"), langsCard());
await writeFile(join(OUT, "activity.svg"), activityCard());
console.log(`Wrote stats.svg, languages.svg, activity.svg to ${OUT}/ (${cal.totalContributions} contributions, ${langs.length} languages)`);
