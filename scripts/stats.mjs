// Генерирует assets/stats.svg (цифры + тепловая карта за полгода).
//   GITHUB_TOKEN=... node scripts/stats.mjs
// В GitHub Actions запускается раз в день (.github/workflows/profile.yml).
import { writeFileSync } from "node:fs";

const USER = "L1DRE";
const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
if (!token) throw new Error("нужен GITHUB_TOKEN");

const query = `query($u:String!){user(login:$u){
  followers{totalCount}
  repositories(ownerAffiliations:OWNER,privacy:PUBLIC,first:100,isFork:false){totalCount nodes{stargazerCount languages(first:6,orderBy:{field:SIZE,direction:DESC}){edges{size node{name}}}}}
  contributionsCollection{totalCommitContributions totalPullRequestContributions restrictedContributionsCount
    contributionCalendar{totalContributions weeks{contributionDays{contributionCount date}}}}}}`;

const res = await fetch("https://api.github.com/graphql", {
  method: "POST",
  headers: { Authorization: `bearer ${token}`, "Content-Type": "application/json" },
  body: JSON.stringify({ query, variables: { u: USER } }),
});
const { data, errors } = await res.json();
if (errors) throw new Error(JSON.stringify(errors));
const u = data.user, cc = u.contributionsCollection;

const stars = u.repositories.nodes.reduce((s, r) => s + r.stargazerCount, 0);
const langs = {};
for (const r of u.repositories.nodes)
  for (const e of r.languages.edges) langs[e.node.name] = (langs[e.node.name] || 0) + e.size;
const total = Object.values(langs).reduce((a, b) => a + b, 0) || 1;
const top = Object.entries(langs).sort((a, b) => b[1] - a[1]).slice(0, 5);

const weeks = cc.contributionCalendar.weeks.slice(-26);
const max = Math.max(1, ...weeks.flatMap(w => w.contributionDays.map(d => d.contributionCount)));
const shade = n => n === 0 ? "#161a21" : ["#3a3f49", "#6b707b", "#a9aeb8", "#ffffff"][Math.min(3, Math.floor((n / max) * 3.999))];

const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const stat = (x, y, label, value) =>
  `<text x="${x}" y="${y}" font-size="11" fill="#6b707b" letter-spacing="1">${label}</text>` +
  `<text x="${x}" y="${y + 30}" font-size="26" font-weight="700" fill="#ffffff">${value}</text>`;

let cells = "";
weeks.forEach((w, i) => w.contributionDays.forEach(d => {
  const day = new Date(d.date).getUTCDay();
  cells += `<rect x="${440 + i * 14}" y="${62 + day * 14}" width="11" height="11" rx="2" fill="${shade(d.contributionCount)}" class="c" style="animation-delay:${(i * 0.03).toFixed(2)}s"><title>${d.date}: ${d.contributionCount}</title></rect>`;
}));

let x = 24, bar = "", legend = "";
top.forEach(([name, size], i) => {
  const w = Math.max(4, Math.round((size / total) * 792));
  const col = ["#ffffff", "#b7bcc6", "#80858f", "#545963", "#353942"][i];
  bar += `<rect x="${x}" y="220" width="${w}" height="8" fill="${col}"/>`;
  legend += `<circle cx="${30 + i * 160}" cy="252" r="4" fill="${col}"/><text x="${40 + i * 160}" y="256" font-size="12" fill="#9aa0aa">${esc(name)} ${((size / total) * 100).toFixed(1)}%</text>`;
  x += w;
});

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="840" height="280" viewBox="0 0 840 280" font-family="'JetBrains Mono','Cascadia Mono',Consolas,'DejaVu Sans Mono',Menlo,monospace" role="img" aria-label="GitHub статистика ${USER}">
<title>GitHub статистика ${USER}</title>
<style>text{white-space:pre}.c{opacity:0;animation:in .5s ease-out forwards}@keyframes in{to{opacity:1}}</style>
<defs><clipPath id="b"><rect x="24" y="220" width="792" height="8" rx="4"/></clipPath></defs>
<rect x="1" y="1" width="838" height="278" rx="10" fill="#0a0c11" stroke="#262a33"/>
<circle cx="24" cy="22" r="4.5" fill="none" stroke="#5b606b"/><circle cx="40" cy="22" r="4.5" fill="none" stroke="#5b606b"/><circle cx="56" cy="22" r="4.5" fill="#e8e8e8"/>
<text x="816" y="26" font-size="11" fill="#5b606b" text-anchor="end" letter-spacing="2">git log --stat · за год</text>
<line x1="1" y1="40" x2="839" y2="40" stroke="#1c1f26"/>
${stat(24, 72, "ВКЛАД ЗА ГОД", cc.contributionCalendar.totalContributions)}
${stat(224, 72, "КОММИТЫ", cc.totalCommitContributions + cc.restrictedContributionsCount)}
${stat(24, 140, "РЕПОЗИТОРИИ", u.repositories.totalCount)}
${stat(224, 140, "ЗВЁЗДЫ · ПОДПИСЧИКИ", `${stars} · ${u.followers.totalCount}`)}
${cells}
<text x="440" y="176" font-size="10" fill="#5b606b">последние 26 недель</text>
<g clip-path="url(#b)"><rect x="24" y="220" width="792" height="8" fill="#161a21"/>${bar}</g>
${legend}
</svg>
`;
writeFileSync(new URL("../assets/stats.svg", import.meta.url), svg);
console.log("assets/stats.svg готов");
