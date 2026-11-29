/*
  Rolldex — application (JJB no-gi), inspirée de Rockédex (MIT).

  Trois façons de stocker le graphe, détectées au démarrage :
   - « server » : la page est servie par server.js → graphe partagé, édition après connexion admin ;
   - « db »     : la page est une page Claude (window.claude) → stockage partagé de la page ;
   - « local »  : fichier ouvert directement ou hébergement statique → localStorage + export/import.
  « Mon graphe » et les étiquettes perso restent dans le navigateur (ou dans l'espace perso en mode db).
*/
(() => {
"use strict";

// ============================================================
// OUTILS
// ============================================================
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const LS = {
	get(k) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch { return null; } },
	set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } }
};
const K_GRAPH = "rolldex.graph.v1", K_USER = "rolldex.user.v1", K_UI = "rolldex.ui.v4";
const SMALL = matchMedia("(max-width: 820px)");
const HOVER = matchMedia("(hover: hover) and (pointer: fine)");
const collator = new Intl.Collator("fr", { sensitivity: "base", numeric: true });
const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const slug = s => norm(s).replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40) || "item";
const push = (map, k, v) => { if (!map.has(k)) map.set(k, []); map.get(k).push(v); };
const IN_CLAUDE = !!(window.claude && typeof window.claude.use === "function");
const LEARN = { id: "learn", name: "Mes étiquettes", scope: "edge", user: true, position: 99, values: [
	{ id: "l_todo", title: "À apprendre", color: "#dc3c3d", description: "Je veux la travailler." },
	{ id: "l_more", title: "À utiliser plus souvent", color: "#fbb315", description: "Je la connais, mais je ne la place pas assez." },
	{ id: "l_done", title: "Appris", color: "#0aac23", description: "Elle fait partie de mon jeu." }
]};

// ============================================================
// DONNÉES : nettoyage de tout ce qui vient du stockage ou d'un import
// ============================================================
const idOk = s => typeof s === "string" && /^[A-Za-z0-9_\-]{1,60}$/.test(s);
const str = (s, max) => (typeof s === "string" ? s : "").slice(0, max);
const int = (v, lo, hi, dflt) => Number.isFinite(+v) ? Math.min(hi, Math.max(lo, Math.round(+v))) : dflt;
const httpsOnly = s => typeof s === "string" && /^https:\/\/\S+$/i.test(s.trim()) ? s.trim().slice(0, 500) : "";

function sanitize(raw) {
	raw = raw && typeof raw === "object" ? raw : {};
	const out = { version: 1, title: str(raw.title, 80) || "JJB no-gi", attributes: [], nodes: [], edges: [], definitions: [] };
	const seen = new Set(), valScope = new Map();
	(Array.isArray(raw.attributes) ? raw.attributes : []).forEach(a => {
		if (!a || !idOk(a.id) || seen.has(a.id)) return;
		seen.add(a.id);
		const scope = ["node", "edge", "global"].includes(a.scope) ? a.scope : "edge";
		const values = [];
		(Array.isArray(a.values) ? a.values : []).forEach(v => {
			if (!v || !idOk(v.id) || seen.has(v.id)) return;
			seen.add(v.id); valScope.set(v.id, scope);
			const color = typeof v.color === "string" && /^#[0-9a-f]{6}$/i.test(v.color) ? v.color.toLowerCase() : null;
			values.push({ id: v.id, title: str(v.title, 100) || v.id, color, hue: int(v.hue, 0, 359, 210), sat: int(v.sat, 0, 100, 70), description: str(v.description, 2000) });
		});
		out.attributes.push({ id: a.id, name: str(a.name, 100) || a.id, scope, position: out.attributes.length, values });
	});
	const okFor = (type, vid) => { const sc = valScope.get(vid); return sc === "global" || sc === type; };
	const ids = new Set(seen);
	(Array.isArray(raw.nodes) ? raw.nodes : []).forEach(n => {
		if (!n || !idOk(n.id) || ids.has(n.id)) return;
		ids.add(n.id);
		const p = n.pos && Number.isFinite(+n.pos.x) && Number.isFinite(+n.pos.y) ? { x: Math.round(+n.pos.x), y: Math.round(+n.pos.y) } : null;
		out.nodes.push({ id: n.id, title: str(n.title, 120) || n.id, en: str(n.en, 120), description: str(n.description, 8000), video: httpsOnly(n.video),
			attrs: [...new Set((Array.isArray(n.attrs) ? n.attrs : []).filter(v => okFor("node", v)))], pos: p });
	});
	const nodeIds = new Set(out.nodes.map(n => n.id));
	(Array.isArray(raw.edges) ? raw.edges : []).forEach(e => {
		if (!e || !idOk(e.id) || ids.has(e.id) || !nodeIds.has(e.source) || !nodeIds.has(e.target)) return;
		ids.add(e.id);
		const d = Number.isFinite(+e.difficulty) && +e.difficulty >= 1 ? int(e.difficulty, 1, 5, null) : null;
		const st = e.stats && typeof e.stats === "object" ? { attempt: int(e.stats.attempt, 0, 100, null), success: int(e.stats.success, 0, 100, null), url: httpsOnly(e.stats.url), name: str(e.stats.name, 120) } : null;
		out.edges.push({ id: e.id, title: str(e.title, 120) || e.id, en: str(e.en, 120), source: e.source, target: e.target, difficulty: d,
			description: str(e.description, 8000), video: httpsOnly(e.video),
			attrs: [...new Set((Array.isArray(e.attrs) ? e.attrs : []).filter(v => okFor("edge", v)))], ...(st && (st.attempt !== null || st.success !== null) ? { stats: st } : {}) });
	});
	(Array.isArray(raw.definitions) ? raw.definitions : []).forEach(d => {
		const word = str(d && d.word, 60).trim();
		if (!word || !str(d.definition, 1).length) return;
		out.definitions.push({ word, synonyms: (Array.isArray(d.synonyms) ? d.synonyms : []).map(s => str(s, 60).trim()).filter(Boolean).slice(0, 10), definition: str(d.definition, 1000) });
	});
	return out;
}
// Données de départ + sélection importée de BJJGraph (fichier séparé, licence non commerciale)
function withExtra(base) {
	const x = window.ROLLDEX_EXTRA;
	if (!base || !x) return base;
	const d = JSON.parse(JSON.stringify(base));
	const ids = new Set([...d.nodes, ...d.edges].map(e => e.id));
	(x.edges || []).forEach(e => { if (!ids.has(e.id)) d.edges.push({ ...e, en: e.en || e.title }); });
	const byId = new Map(d.edges.map(e => [e.id, e]));
	Object.entries(x.stats || {}).forEach(([id, st]) => { const e = byId.get(id); if (e && !e.stats) e.stats = st; });
	return d;
}
const defaultData = () => sanitize(withExtra(window.ROLLDEX_DEFAULT));
// Données enregistrées avant les noms anglais : on reprend ceux des données d'origine (même identifiant)
function fillEnglish(d) {
	const ref = new Map();
	const base = withExtra(window.ROLLDEX_DEFAULT) || { nodes: [], edges: [] };
	[...base.nodes, ...base.edges].forEach(x => ref.set(x.id, x.en || ""));
	[...d.nodes, ...d.edges].forEach(x => { if (!x.en && ref.get(x.id)) x.en = ref.get(x.id); });
	return d;
}
function cleanUser(u) {
	u = u && typeof u === "object" ? u : {};
	const labels = {};
	if (u.labels && typeof u.labels === "object") for (const [k, v] of Object.entries(u.labels)) if (idOk(k) && Array.isArray(v)) labels[k] = v.filter(x => LEARN.values.some(l => l.id === x));
	return { mine: Array.isArray(u.mine) ? [...new Set(u.mine.filter(idOk))] : [], labels };
}

// ============================================================
// ÉTAT
// ============================================================
let DATA = fillEnglish(sanitize(LS.get(K_GRAPH) || withExtra(window.ROLLDEX_DEFAULT)));
// Graphe enregistré avec une version plus ancienne : on ajoute les nouveautés sans rien retirer
const K_REV = "rolldex.rev", DATA_REV = 6;
(function upgradeSaved() {
	if (LS.get(K_GRAPH) && (LS.get(K_REV) || 0) < DATA_REV) {
		const def = defaultData(), have = new Set([...DATA.nodes, ...DATA.edges].map(x => x.id));
		def.attributes.forEach(a => { const m = DATA.attributes.find(x => x.id === a.id); if (m) a.values.forEach(v => { if (!m.values.some(w => w.id === v.id)) m.values.push(v); }); });
		def.nodes.forEach(n => { if (!have.has(n.id)) DATA.nodes.push(n); });
		const nodeIds = new Set(DATA.nodes.map(n => n.id));
		def.edges.forEach(e => { if (!have.has(e.id) && nodeIds.has(e.source) && nodeIds.has(e.target)) DATA.edges.push(e); });
		DATA = sanitize(DATA);
		LS.set(K_GRAPH, DATA);
	}
	LS.set(K_REV, DATA_REV);
})();
let USER = cleanUser(LS.get(K_USER));
const uiSaved = LS.get(K_UI) || {};
const VIEWS = ["graph", "chains", "athletes", "matrix", "list"], PAGES = ["chains", "athletes", "matrix"];
const UI = {
	view: VIEWS.includes(uiSaved.view) ? uiSaved.view : (SMALL.matches ? "list" : "graph"),
	mode: ["full", "mine", "todo"].includes(uiSaved.mode) ? uiSaved.mode : "full",
	colorBy: uiSaved.colorBy || "type",
	layout: ["domination", "carte", "fixe", "flux", "physique"].includes(uiSaved.layout) ? uiSaved.layout : "carte",
	fluxRoot: idOk(uiSaved.fluxRoot) ? uiSaved.fluxRoot : "debout",
	zones: uiSaved.zones !== false, loops: uiSaved.loops === true, sizeByDeg: uiSaved.sizeByDeg !== false,
	lang: uiSaved.lang === "fr" ? "fr" : "en", bundle: uiSaved.bundle !== false, openBundle: null,
	opp: uiSaved.opp === true, trace: null, athlete: null, chainLevel: 0, matrixOpp: true,
	editing: false, layoutEditing: false, hist: [], histIdx: -1, current: null, hover: null
};
const F = { type: "edge", text: "", scope: "both", sources: [], targets: [], diffs: [], include: new Set(), exclude: new Set() };
const PATH = { open: false, from: null, to: null, by: "steps", opp: true, result: null };
const STORE = { mode: "pending", canEdit: false, admin: false, editable: true, rev: 0,
	sharedRef: null, userRef: null, lastJSON: "", writing: false, pending: false, uWriting: false, uPending: false, pendingRemote: null };
let cy = null;
let IDX = {};

function saveUI() { LS.set(K_UI, { view: UI.view, mode: UI.mode, colorBy: UI.colorBy, layout: UI.layout, fluxRoot: UI.fluxRoot, zones: UI.zones, loops: UI.loops, sizeByDeg: UI.sizeByDeg, lang: UI.lang, bundle: UI.bundle, opp: UI.opp }); }
// Nom affiché : anglais (vocabulaire des tapis) ou français ; l'autre sert de sous-titre
const nm = x => x ? (UI.lang === "en" && x.en ? x.en : x.title) : "";
const altName = x => { if (!x) return ""; const o = UI.lang === "en" ? x.title : x.en; return o && o !== nm(x) ? o : ""; };

function reindex() {
	const node = new Map(DATA.nodes.map(n => [n.id, n]));
	const edge = new Map(DATA.edges.map(e => [e.id, e]));
	const attrs = [...DATA.attributes, LEARN];
	const val = new Map();
	attrs.forEach(a => a.values.forEach((v, i) => val.set(v.id, { attr: a, value: v, order: i })));
	const famAttr = DATA.attributes.find(a => a.scope === "node") || null;
	const typeAttr = DATA.attributes.find(a => a.scope === "edge") || null;
	const out = new Map(), inc = new Map();
	DATA.edges.forEach(e => { push(out, e.source, e); if (e.source !== e.target) push(inc, e.target, e); });
	const terms = [];
	DATA.definitions.forEach((d, i) => [d.word, ...d.synonyms].forEach(t => terms.push([t, i])));
	terms.sort((a, b) => b[0].length - a[0].length);
	const termMap = new Map(terms.map(([t, i]) => [t.toLowerCase(), i]));
	const glossRe = terms.length ? new RegExp("(?<![\\p{L}\\p{N}])(" + terms.map(([t]) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")(?![\\p{L}\\p{N}])", "giu") : null;
	IDX = { node, edge, attrs, val, famAttr, typeAttr, out, inc, termMap, glossRe };
}
const ent = id => IDX.node.get(id) || IDX.edge.get(id) || null;
const isEdge = id => IDX.edge.has(id);
const attrsOf = x => isEdge(x.id) ? [...x.attrs, ...(USER.labels[x.id] || [])] : x.attrs;
const applies = (scope, type) => scope === "global" || scope === type;

// ============================================================
// COULEURS
// ============================================================
const probe = document.createElement("span");
probe.style.display = "none";
document.body.appendChild(probe);
function cssColor(v) { probe.style.color = `var(${v})`; return getComputedStyle(probe).color; }
function isDark() {
	const t = document.documentElement.dataset.theme;
	if (t === "dark") return true;
	if (t === "light") return false;
	return matchMedia("(prefers-color-scheme: dark)").matches;
}
function hueToHex(h, s = 70) { const l = .5, a = s / 100 * Math.min(l, 1 - l), f = n => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, "0"); }; return `#${f(0)}${f(8)}${f(4)}`; }
// Palette catégorielle validée (clair → sombre) ; les couleurs libres gardent la même teinte dans les deux thèmes
const PAL_DARK = { "#257de0": "#338ced", "#f47230": "#e76624", "#00b894": "#00a888", "#f2a600": "#d28e05", "#ee7fac": "#e24d8b",
	"#008a17": "#0aac23", "#6a4ce2": "#9887ef", "#ec4647": "#eb6263", "#8a929b": "#7d8590", "#a07a5a": "#b68e6c" };
const DIFF_LIGHT = ["#84b9f3", "#519ced", "#257de0", "#1b64be", "#0f4a96"], DIFF_DARK = ["#1757ac", "#257de0", "#519ced", "#84b9f3", "#b6d5f8"];
const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const rgbHex = c => "#" + c.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
const mix = (a, b, t) => { const x = hexRgb(a), y = hexRgb(b); return rgbHex(x.map((v, i) => v + (y[i] - v) * t)); };
const toHex = c => { const m = String(c).match(/\d+(\.\d+)?/g); return m && m.length >= 3 ? rgbHex(m.slice(0, 3).map(Number)) : "#888888"; };
function baseColor(v) {
	const hex = v.color || hueToHex(v.hue ?? 210, v.sat ?? 70);
	return isDark() ? (PAL_DARK[hex] || hex) : hex;
}
let THEME = null;
function theme() {
	if (!THEME) THEME = { plane: toHex(cssColor("--plane")), surface: toHex(cssColor("--surface")), ink: toHex(cssColor("--ink")), soft: toHex(cssColor("--ink-soft")), line: toHex(cssColor("--line-strong")) };
	return THEME;
}
function valColors(v) {
	const c = baseColor(v), T = theme(), dark = isDark();
	return {
		line: c, stroke: c,
		fill: mix(c, T.surface, dark ? .78 : .84),
		zone: mix(c, T.plane, dark ? .9 : .93),
		zoneLine: mix(c, T.plane, dark ? .55 : .5),
		zoneInk: mix(c, dark ? "#ffffff" : "#000000", dark ? .25 : .3),
		pillBg: mix(c, T.surface, dark ? .82 : .9), pillInk: T.ink
	};
}
const diffValue = d => d ? { color: (isDark() ? DIFF_DARK : DIFF_LIGHT)[d - 1], title: "★".repeat(d), d } : null;
function pillStyle(v) { const c = valColors(v); return `--pill-bg:${c.pillBg};--pill-ink:${c.pillInk};--pill-b:${mix(c.line, theme().surface, .55)};--pill-dot:${c.line}`; }
function colorOptions() {
	const opts = DATA.attributes.filter(a => applies(a.scope, "edge")).map(a => ({ id: a.id, name: a.name }));
	opts.push({ id: "difficulty", name: "Difficulté" }, { id: "learn", name: "Mes étiquettes" }, { id: "none", name: "Aucune" });
	return opts;
}
function edgeColorValue(e) {
	if (UI.colorBy === "none") return null;
	if (UI.colorBy === "difficulty") return diffValue(e.difficulty);
	const a = UI.colorBy === "learn" ? LEARN : DATA.attributes.find(x => x.id === UI.colorBy);
	if (!a) return null;
	const have = new Set(attrsOf(e));
	return a.values.find(v => have.has(v.id)) || null;
}
function nodeColorValue(n) { const a = IDX.famAttr; return a ? a.values.find(v => n.attrs.includes(v.id)) || null : null; }
function famOrder(n) { const v = n && nodeColorValue(n); return v ? IDX.famAttr.values.indexOf(v) : 99; }
const typeOf = e => IDX.typeAttr ? IDX.typeAttr.values.find(v => e.attrs.includes(v.id)) || null : null;
// Difficulté = couleur de ceinture (blanche → noire)
const BELTS = ["blanche", "bleue", "violette", "marron", "noire"];
const stars = d => d ? `<span class="belt b${d}" role="img" aria-label="Difficulté ${d} sur 5" title="Difficulté ${d} sur 5 : niveau ceinture ${BELTS[d - 1]}"></span>` : "";
const isOpp = e => e.attrs.includes("t_opp");
// Transitions de la carte : les actions de l'adversaire n'y figurent que sur demande
const mapEdges = () => displayedEdges().filter(e => UI.opp || !isOpp(e));

// ============================================================
// GRAPHE : contenu, dispositions
// ============================================================
// Moteurs de disposition (fCoSE pour la carte, Cola pour la physique en direct)
const LAYOUTS = { fcose: false, cola: false };
if (typeof window.cytoscape === "function") {
	try { if (window.cytoscapeFcose) { cytoscape.use(window.cytoscapeFcose); LAYOUTS.fcose = true; } } catch (err) { LAYOUTS.fcose = /already/i.test(String(err)); }
	try { if (window.cytoscapeCola) { cytoscape.use(window.cytoscapeCola); LAYOUTS.cola = true; } } catch (err) { LAYOUTS.cola = /already/i.test(String(err)); }
}
function metrics() {
	return SMALL.matches
		? { node: 24, nodeMax: 48, label: 15, edgeLabel: 11, wrap: 120, labelWrap: 104, edge: 1.4, zone: 17 }
		: { node: 26, nodeMax: 54, label: 16, edgeLabel: 11.5, wrap: 130, labelWrap: 116, edge: 1.5, zone: 18 };
}
// carte : forces (fCoSE) dans les zones ; fixe : disposition enregistrée ; flux : colonnes ; physique : simulation en direct
const activeLayout = () => UI.layoutEditing ? "fixe" : UI.layout;
const zonesShown = mode => (mode === "carte" || mode === "fixe") && UI.zones && !!IDX.famAttr;
function displayedEdges() {
	if (UI.mode === "full") return DATA.edges;
	const mine = new Set(USER.mine);
	return DATA.edges.filter(e => UI.mode === "mine" ? mine.has(e.id) : !mine.has(e.id));
}
function displayedNodes(edges) {
	const used = new Set();
	edges.forEach(e => { used.add(e.source); used.add(e.target); });
	return DATA.nodes.filter(n => used.has(n.id) || (UI.mode === "full" && UI.editing));
}
function degreeMap(edges) {
	const d = new Map();
	edges.forEach(e => { if (e.source === e.target) return; d.set(e.source, (d.get(e.source) || 0) + 1); d.set(e.target, (d.get(e.target) || 0) + 1); });
	return d;
}

// Disposition enregistrée (carte). Sur téléphone, l'écran est haut et la carte large : on la resserre
// en largeur et on l'étire en hauteur ; l'ordre gauche/droite et haut/bas ne change pas.
// Qui est dessus ? Sert au dessin des cercles (moitié pleine) et à l'échelle de domination.
const ROLE_TOP = new Set(["hq", "bodylock", "kob", "ns", "truck", "crucifix", "fhl", "smount", "kesa"]), ROLE_BOTTOM = new Set(["papillon", "slx", "x", "deep_half", "dlr", "rdlr", "kguard", "knee_shield"]);
function roleOf(n) {
	if (/_dessus$/.test(n.id) || ROLE_TOP.has(n.id)) return "top";
	if (/_dessous$/.test(n.id) || ROLE_BOTTOM.has(n.id)) return "bottom";
	const t = (n.title || "") + " " + (n.en || "");
	if (/\((dessus|top)\)/i.test(t)) return "top";
	if (/\((dessous|bottom)\)/i.test(t)) return "bottom";
	return "neutral";
}
// De −3 (le pire : dos pris) à +3 (le meilleur : contrôle du dos). Positions ajoutées : selon la famille.
const DOM = { dos_dessous: -3, monte_dessous: -2.6, side_dessous: -2.2, tortue_dessous: -1.8, jambe_piegee: -1.2, demi_dessous: -1.1, deep_half: -1.15,
	fermee_dessous: -.75, papillon: -.5, x: -.55, slx: -.6, dogfight: -.25, debout: 0, clinch: .25, single: .55, "5050": 0, ashi: .8, outside: .95, saddle: 1.3,
	fermee_dessus: .75, ouverte_dessus: .55, hq: .95, bodylock: 1.05, demi_dessus: 1.15, fhl: 1.5, tortue_dessus: 1.8, side_dessus: 2.2, kob: 2.35, ns: 2.3,
	truck: 2.5, crucifix: 2.6, monte_dessus: 2.6, dos_dessus: 3,
	ouverte_dessous: -.7, dlr: -.6, rdlr: -.65, kguard: -.45, knee_shield: -.9, smount: 2.75, kesa: 2.25, backside_5050: 1.1, fhl_dessous: -1.5, single_dessous: -.55 };
const FAM_DOM = { f_bad: -2.2, f_guard: -.7, f_stand: 0, f_legs: .6, f_pass: .9, f_dom: 2.3 };
function domScore(n) {
	if (n.id in DOM) return DOM[n.id];
	const f = n.attrs.find(a => a in FAM_DOM);
	const r = roleOf(n);
	return f ? FAM_DOM[f] : r === "top" ? 1.2 : r === "bottom" ? -1.2 : 0;
}
// Couloirs : debout en haut, sol au milieu, jeu de jambes en bas
function laneOf(n) { return n.attrs.includes("f_stand") ? 0 : n.attrs.includes("f_legs") ? 2 : 1; }
function dominanceLayout(nodes, edges) {
	const XS = 300, LANE_GAP = 70, ROW = 96, NEAR = 170;
	const pos = new Map(), byLane = [[], [], []];
	nodes.forEach(n => byLane[laneOf(n)].push(n));
	const adj = new Map(nodes.map(n => [n.id, []]));
	edges.forEach(e => { if (e.source !== e.target && adj.has(e.source) && adj.has(e.target)) { adj.get(e.source).push(e.target); adj.get(e.target).push(e.source); } });
	// hauteur de chaque couloir : nombre de positions qui se chevauchent en x
	const height = byLane.map(list => {
		let k = 1;
		list.forEach(a => { k = Math.max(k, list.filter(b => Math.abs(domScore(a) - domScore(b)) * XS < NEAR).length); });
		return list.length ? k * ROW : 0;
	});
	const centers = []; let y = 0;
	height.forEach((h, i) => { centers[i] = y + h / 2; y += h + (h ? LANE_GAP : 0); });
	// placement vertical : rapprocher les voisins, écarter les positions de même colonne ;
	// plusieurs départs déterministes, on garde celui qui croise le moins de flèches
	const sorted = [...nodes].sort((a, b) => a.id < b.id ? -1 : 1);
	const pairs = [], seen = new Set();
	edges.forEach(e => { if (e.source === e.target || !adj.has(e.source) || !adj.has(e.target)) return; const k = [e.source, e.target].sort().join("|"); if (!seen.has(k)) { seen.add(k); pairs.push([e.source, e.target]); } });
	function relax(mul) {
		const P = new Map(nodes.map(n => [n.id, { x: domScore(n) * XS, y: centers[laneOf(n)] }]));
		sorted.forEach((n, i) => { P.get(n.id).y += ((i * mul) % 11 - 5) / 10 * height[laneOf(n)] * .6; });
		for (let it = 0; it < 220; it++) {
			sorted.forEach(n => {
				const p = P.get(n.id), L = laneOf(n), nb = adj.get(n.id);
				if (nb.length) {
					let t = 0, w = 0;
					nb.forEach(m => { const q = P.get(m), wt = laneOf(IDX.node.get(m) || n) === L ? 1 : .35; t += q.y * wt; w += wt; });
					p.y += (t / w - p.y) * .08;
				}
				p.y += (centers[L] - p.y) * .015;
			});
			for (let k = 0; k < 3; k++) sorted.forEach((a, i) => { for (let j = i + 1; j < sorted.length; j++) {
				const b = sorted[j];
				if (laneOf(a) !== laneOf(b)) continue;
				const p = P.get(a.id), q = P.get(b.id), dx = Math.abs(p.x - q.x);
				if (dx >= NEAR) continue;
				const need = ROW * (1 - dx / NEAR * .45), dy = q.y - p.y;
				if (Math.abs(dy) < need) { const push = (need - Math.abs(dy)) / 2, dir = dy === 0 ? 1 : Math.sign(dy); p.y -= dir * push; q.y += dir * push; }
			} });
			sorted.forEach(n => { const L = laneOf(n), p = P.get(n.id), h = height[L] / 2; p.y = Math.max(centers[L] - h, Math.min(centers[L] + h, p.y)); });
		}
		return P;
	}
	const crossings = P => {
		const d = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
		let X = 0;
		for (let i = 0; i < pairs.length; i++) for (let j = i + 1; j < pairs.length; j++) {
			const [a1, a2] = pairs[i], [b1, b2] = pairs[j];
			if (a1 === b1 || a1 === b2 || a2 === b1 || a2 === b2) continue;
			const p = P.get(a1), q = P.get(a2), r = P.get(b1), t = P.get(b2);
			if (d(p, q, r) * d(p, q, t) < 0 && d(r, t, p) * d(r, t, q) < 0) X++;
		}
		return X;
	};
	let best = null, bestX = Infinity;
	[37, 41, 43, 47, 53, 59, 61, 67, 71, 73, 79, 83].forEach(mul => { const P = relax(mul), X = crossings(P); if (X < bestX) { bestX = X; best = P; } });
	best.forEach((v, k) => pos.set(k, v));
	// repères : couloirs à gauche, axe en haut
	const xs = nodes.map(n => pos.get(n.id).x), x0 = Math.min(...xs) - 230, x1 = Math.max(...xs);
	const labels = [];
	["Debout", "Au sol", "Jambes"].forEach((t, i) => { if (byLane[i].length) labels.push({ id: "lvl:lane" + i, label: t, position: { x: x0, y: centers[i] } }); });
	const top = -60;
	labels.push({ id: "lvl:axis-l", label: "← tu subis", position: { x: -2.4 * XS, y: top } });
	labels.push({ id: "lvl:axis-c", label: "égalité", position: { x: 0, y: top } });
	labels.push({ id: "lvl:axis-r", label: "tu domines →", position: { x: 2.4 * XS, y: top } });
	return { pos, labels, bands: centers.map((c, i) => ({ c, h: height[i] })).filter(b => b.h) };
}
function presetPositions(nodes) {
	const pos = new Map();
	const placed = nodes.filter(n => n.pos), unplaced = nodes.filter(n => !n.pos);
	let x1 = 0, x2 = 1000, y1 = 0, y2 = 0;
	if (placed.length) {
		x1 = Math.min(...placed.map(n => n.pos.x)); x2 = Math.max(...placed.map(n => n.pos.x));
		y1 = Math.min(...placed.map(n => n.pos.y)); y2 = Math.max(...placed.map(n => n.pos.y));
	}
	let sx = 1, sy = 1;
	if (SMALL.matches && !UI.layoutEditing && placed.length > 2) {
		const g = $("#graph"), vr = (g.clientWidth || 390) / Math.max(1, g.clientHeight || 700);
		const br = (x2 - x1 + 1) / Math.max(1, y2 - y1 + 1);
		if (br > vr) { const f = Math.max(.6, Math.sqrt(vr / br)); sx = f; sy = 1 / f; }
	}
	placed.forEach(n => pos.set(n.id, { x: n.pos.x * sx, y: n.pos.y * sy }));
	const step = 170, perRow = Math.max(1, Math.floor((x2 - x1) * sx / step) + 1);
	unplaced.forEach((n, i) => pos.set(n.id, { x: x1 * sx + (i % perRow) * step, y: y2 * sy + step * (1.6 + Math.floor(i / perRow)) }));
	return pos;
}

// Flux : colonnes = nombre d'actions depuis la racine (parcours en largeur), ordre dans chaque colonne
// par barycentre des voisines (allers-retours) pour limiter les croisements.
function fluxLayout(nodes, edges, rootId) {
	const ids = new Set(nodes.map(n => n.id));
	const succ = new Map(), pred = new Map();
	edges.forEach(e => { if (e.source === e.target || !ids.has(e.source) || !ids.has(e.target)) return; push(succ, e.source, e.target); push(pred, e.target, e.source); });
	if (!ids.has(rootId)) rootId = [...ids].sort((a, b) => (succ.get(b) || []).length - (succ.get(a) || []).length)[0];
	const level = new Map(), q = [];
	if (rootId) { level.set(rootId, 0); q.push(rootId); }
	while (q.length) { const u = q.shift(); for (const v of succ.get(u) || []) if (!level.has(v)) { level.set(v, level.get(u) + 1); q.push(v); } }
	const maxL = level.size ? Math.max(...level.values()) : 0;
	const lvl = id => level.has(id) ? level.get(id) : maxL + 1;
	const cols = [];
	nodes.forEach(n => { const l = lvl(n.id); (cols[l] = cols[l] || []).push(n.id); });
	const order = new Map();
	const setOrder = c => c.forEach((id, i) => order.set(id, i - (c.length - 1) / 2));
	cols.forEach(c => { if (!c) return; c.sort((a, b) => famOrder(IDX.node.get(a)) - famOrder(IDX.node.get(b)) || collator.compare(nm(IDX.node.get(a)), nm(IDX.node.get(b)))); setOrder(c); });
	for (let pass = 0; pass < 6; pass++) {
		const down = pass % 2 === 0;
		const seq = cols.map((_, i) => i);
		if (!down) seq.reverse();
		seq.forEach(l => {
			const c = cols[l];
			if (!c || c.length < 2) return;
			const nb = down ? pred : succ, adj = down ? l - 1 : l + 1;
			const b = new Map(c.map(id => { const ns = (nb.get(id) || []).filter(o => lvl(o) === adj); return [id, ns.length ? ns.reduce((s, o) => s + order.get(o), 0) / ns.length : order.get(id)]; }));
			c.sort((a, z) => b.get(a) - b.get(z));
			setOrder(c);
		});
	}
	const g = $("#graph"), tall = (g.clientHeight || 700) > (g.clientWidth || 1000) * 1.1;
	const X = 270, Y = 118;
	const pos = new Map();
	nodes.forEach(n => { const l = lvl(n.id), o = order.get(n.id); pos.set(n.id, tall ? { x: o * Y * 1.05, y: l * X * .8 } : { x: l * X, y: o * Y }); });
	const labels = [];
	const minO = Math.min(...[...order.values()]);
	cols.forEach((c, l) => {
		if (!c) return;
		const unreach = l === maxL + 1 && c.some(id => !level.has(id));
		const text = l === 0 ? "Départ" : unreach ? "Hors d'atteinte" : `${l} action${l > 1 ? "s" : ""}`;
		labels.push({ id: "lvl:" + l, label: text, position: tall ? { x: minO * Y * 1.05 - 120, y: l * X * .8 } : { x: l * X, y: minO * Y - 105 } });
	});
	const back = new Set(edges.filter(e => e.source !== e.target && lvl(e.target) <= lvl(e.source)).map(e => e.id));
	const unreach = new Set(nodes.filter(n => !level.has(n.id)).map(n => n.id));
	return { pos, labels, back, unreach, root: rootId };
}

function elementData() {
	const M = metrics(), T = theme();
	const edges = mapEdges(), nodes = displayedNodes(edges);
	const deg = degreeMap(edges), maxDeg = Math.max(1, ...deg.values());
	const mode = activeLayout();
	let pos, labels = [], back = new Set(), unreach = new Set();
	if (mode === "flux") { const f = fluxLayout(nodes, edges, UI.fluxRoot); pos = f.pos; labels = f.labels; back = f.back; unreach = f.unreach; }
	else if (mode === "domination") { const f = dominanceLayout(nodes, edges); pos = f.pos; labels = f.labels; }
	else pos = presetPositions(nodes);
	const els = [];
	const zonesOn = zonesShown(mode);
	if (zonesOn) IDX.famAttr.values.forEach(v => {
		if (!nodes.some(n => nodeColorValue(n) === v)) return;
		const c = valColors(v);
		els.push({ group: "nodes", data: { id: "zone:" + v.id, label: v.title, fill: c.zone, stroke: c.zoneLine, ink: c.zoneInk }, classes: "zone", selectable: false, grabbable: false });
	});
	nodes.forEach(n => {
		const v = nodeColorValue(n), c = v ? valColors(v) : { fill: T.surface, stroke: T.soft };
		const k = (deg.get(n.id) || 0) / maxDeg;
		const size = UI.sizeByDeg ? Math.round(M.node + (M.nodeMax - M.node) * Math.sqrt(k)) : Math.round((M.node + M.nodeMax) / 2);
		const subs = edges.filter(e => e.source === n.id && e.target === n.id).length;
		const data = { id: n.id, label: nm(n), fill: c.fill, stroke: c.stroke, size, ...nodeArt(c.stroke, roleOf(n), subs) };
		if (zonesOn && v) data.parent = "zone:" + v.id;
		els.push({ group: "nodes", data, position: { ...pos.get(n.id) }, classes: unreach.has(n.id) ? "ent unreach" : "ent" });
	});
	labels.forEach(l => els.push({ group: "nodes", data: { id: l.id, label: l.label }, position: l.position, classes: "lvl", selectable: false, grabbable: false }));
	edges.forEach(e => {
		if (!UI.loops && e.source === e.target) return;
		els.push(edgeElement(e, M, T, back, unreach));
	});
	buildBundles(els, M, T);
	return els;
}
function edgeElement(e, M = metrics(), T = theme(), back = new Set(), unreach = new Set()) {
	const v = edgeColorValue(e);
	const att = e.stats && e.stats.attempt !== null ? e.stats.attempt : null;
	const w = att === null ? M.edge : M.edge * .8 + Math.min(att, 30) / 30 * M.edge * 1.5;
	const cls = [back.has(e.id) ? "back" : "", unreach.has(e.source) ? "unreach" : "", e.attrs.includes("o_bjjgraph") ? "ext" : "", isOpp(e) ? "opp" : ""].join(" ").trim();
	return { group: "edges", data: { id: e.id, source: e.source, target: e.target, label: nm(e), color: v ? valColors(v).line : T.soft, w }, classes: cls };
}
// Transitions absentes de la carte (boucles masquées, actions de l'adversaire) ajoutées le temps d'un tracé
function syncTempEdges() {
	if (!cy) return;
	const need = new Set();
	if (PATH.open && PATH.result && PATH.result.edges) PATH.result.edges.forEach(id => need.add(id));
	if (UI.trace) UI.trace.edges.forEach(id => need.add(id));
	cy.edges(".tmp").forEach(e => { if (!need.has(e.id())) e.remove(); });
	const add = [];
	need.forEach(id => {
		if (cy.$id(id).length) return;
		const e = IDX.edge.get(id);
		if (!e || !cy.$id(e.source).length || !cy.$id(e.target).length) return;
		const el = edgeElement(e); el.classes = (el.classes + " tmp").trim(); add.push(el);
	});
	if (add.length) { cy.add(add); spreadLoops(); }
}
// Dessin d'un cercle : moitié haute pleine = tu es dessus, moitié basse = dessous ; pastille = soumissions possibles
const ART = new Map();
function svgUri(svg) { return "data:image/svg+xml;utf8," + encodeURIComponent(svg); }
function nodeArt(color, role, subs) {
	const dark = isDark(), key = color + role + subs + (dark ? "d" : "l");
	if (ART.has(key)) return ART.get(key);
	// cercle du nœud : de 0 à 100 ; la vue déborde de 20 pour laisser sortir la pastille
	const half = role === "top" ? `<path d="M2 50A48 48 0 0 1 98 50Z" fill="${color}" fill-opacity=".9"/>` : role === "bottom" ? `<path d="M2 50A48 48 0 0 0 98 50Z" fill="${color}" fill-opacity=".9"/>` : `<circle cx="50" cy="50" r="16" fill="${color}" fill-opacity=".9"/>`;
	const red = dark ? "#eb6263" : "#dc3c3d", ring = dark ? "#171b20" : "#ffffff";
	const badge = subs ? `<circle cx="94" cy="6" r="21" fill="${red}" stroke="${ring}" stroke-width="5"/><text x="94" y="15" text-anchor="middle" font-family="IBM Plex Sans, Arial, sans-serif" font-size="26" font-weight="600" fill="#fff">${subs > 9 ? "9+" : subs}</text>` : "";
	const out = { art: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-20 -20 140 140" width="140" height="140">${half}${badge}</svg>`) };
	ART.set(key, out);
	return out;
}
// Vue d'ensemble : les transitions entre deux mêmes positions sont réunies en un seul trait (plus épais).
// Survoler ou choisir une position, toucher un faisceau ou afficher un chemin les détaille.
let BUNDLES = new Map(), BUNDLE_OF = new Map();
function buildBundles(els, M, T) {
	BUNDLES = new Map(); BUNDLE_OF = new Map();
	if (!UI.bundle || activeLayout() === "flux") return;
	const groups = new Map();
	els.forEach(el => { if (el.group !== "edges" || el.data.source === el.data.target) return; const k = [el.data.source, el.data.target].sort().join("|"); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(el); });
	groups.forEach((list, k) => {
		if (list.length < 2) return;
		const id = "b:" + k;
		BUNDLES.set(id, list.map(el => el.data.id));
		list.forEach(el => { BUNDLE_OF.set(el.data.id, id); el.classes = (el.classes + " member").trim(); });
		const a = list[0].data.source, b = list[0].data.target;
		const both = list.some(el => el.data.source !== a);
		els.push({ group: "edges", data: { id, source: a, target: b, n: list.length, label: "", color: list[0].data.color, w: list[0].data.w }, classes: "bundle" + (both ? " both" : "") });
	});
	refreshBundleData();
}
// Épaisseur et couleur d'un faisceau d'après ses transitions visibles
function refreshBundleData() {
	if (!cy || !BUNDLES.size) return;
	const M = metrics(), T = theme();
	cy.batch(() => BUNDLES.forEach((ids, bid) => {
		const b = cy.$id(bid); if (!b.length) return;
		const vis = ids.map(i => cy.$id(i)).filter(e => e.length && !e.hasClass("hidden"));
		b.removeClass("hidden"); vis.forEach(e => e.removeClass("solo"));
		if (vis.length <= 1) { b.addClass("hidden"); vis.forEach(e => e.addClass("solo")); return; }
		const cols = new Set(vis.map(e => e.data("color")));
		const att = vis.reduce((acc, e) => { const x = IDX.edge.get(e.id()); return acc + (x && x.stats && x.stats.attempt != null ? x.stats.attempt : 0); }, 0);
		b.data({ n: vis.length, color: cols.size === 1 ? [...cols][0] : T.soft, w: M.edge * (1 + .45 * (vis.length - 1)) + Math.min(att, 40) / 40 * M.edge,
			label: "" });
	}));
}

function buildStyle() {
	const M = metrics(), T = theme(), dark = isDark();
	const font = "IBM Plex Sans, system-ui, sans-serif", cond = "IBM Plex Sans Condensed, IBM Plex Sans, system-ui, sans-serif";
	return [
		{ selector: "node.ent", style: {
			width: "data(size)", height: "data(size)", "background-color": "data(fill)", "border-color": "data(stroke)", "border-width": 2,
			label: "data(label)", color: T.ink, "font-family": cond, "font-size": M.label, "font-weight": 600,
			"text-valign": "bottom", "text-halign": "center", "text-margin-y": 5, "text-wrap": "wrap", "text-max-width": M.labelWrap,
			"text-outline-color": T.plane, "text-outline-width": 2.5, "text-outline-opacity": .95, "line-height": 1.15,
			"text-events": "yes", "overlay-opacity": 0, "underlay-opacity": 0, "transition-property": "opacity", "transition-duration": "0.15s",
			"background-image": "data(art)", "background-width": "140%", "background-height": "140%", "background-position-x": "50%", "background-position-y": "50%",
			"background-clip": "none", "background-image-containment": "over", "bounds-expansion": 10, "background-image-crossorigin": "null" } },
		{ selector: "node.zone", style: {
			shape: "round-rectangle", "corner-radius": 14, "background-color": "data(fill)", "background-opacity": 1,
			"border-width": 1, "border-color": "data(stroke)", "border-opacity": .8, padding: 20,
			label: "data(label)", color: "data(ink)", "font-family": font, "font-size": M.zone, "font-weight": 600,
			"text-valign": "top", "text-halign": "center", "text-margin-y": -4, "min-zoomed-font-size": 0, events: "no", "overlay-opacity": 0,
			"text-background-color": T.plane, "text-background-opacity": 1, "text-background-padding": 3, "text-background-shape": "roundrectangle" } },
		{ selector: "node.lvl", style: {
			width: 1, height: 1, "background-opacity": 0, "border-width": 0, label: "data(label)", color: T.soft,
			"font-family": font, "font-size": M.zone, "font-weight": 600, events: "no" } },
		{ selector: "edge", style: {
			width: "data(w)", "line-color": "data(color)", "target-arrow-color": "data(color)", "target-arrow-shape": "triangle",
			"arrow-scale": .8, "curve-style": "bezier", "control-point-step-size": 22,
			"target-distance-from-node": 2, "source-distance-from-node": 1, opacity: dark ? .44 : .36,
			label: "data(label)", color: T.ink, "font-family": font, "font-size": M.edgeLabel, "font-weight": 500,
			"text-wrap": "wrap", "text-max-width": M.wrap, "text-background-color": T.surface, "text-background-opacity": .94,
			"text-background-padding": 2, "text-background-shape": "roundrectangle", "text-events": "yes", "overlay-opacity": 0, "min-zoomed-font-size": 24 } },
		{ selector: "edge:loop", style: { "curve-style": "bezier", "control-point-step-size": 30, "loop-sweep": "-32deg", "text-rotation": "none" } },
		{ selector: "edge.back", style: { opacity: .22, "line-style": "dashed", "line-dash-pattern": [5, 4] } },
		{ selector: "edge.opp", style: { "line-style": "dashed", "line-dash-pattern": [2, 4], "line-cap": "round", "target-arrow-shape": "vee" } },
		{ selector: "edge.member", style: { display: "none" } },
		{ selector: "edge.member.solo, edge.member.show", style: { display: "element" } },
		{ selector: "edge.bundle", style: { "curve-style": "straight", "line-cap": "round", opacity: dark ? .6 : .52, "text-rotation": "autorotate" } },
		{ selector: "edge.bundle.both", style: { "source-arrow-shape": "triangle", "source-arrow-color": "data(color)" } },
		{ selector: "edge.bundle.covered", style: { display: "none" } },
		{ selector: ".unreach", style: { opacity: .3 } },
		{ selector: ".hidden", style: { display: "none" } },
		{ selector: ".faded", style: { opacity: .16 } },
		// voisinage mis en avant
		{ selector: "edge.dim", style: { opacity: .05, "text-opacity": 0 } },
		{ selector: "node.ent.dim", style: { opacity: .22, "text-opacity": .4 } },
		{ selector: "edge.out", style: { opacity: 1, width: "mapData(w, 0, 6, 2, 6)", "min-zoomed-font-size": 0, "z-index": 800 } },
		{ selector: "edge.in", style: { opacity: .9, "line-style": "dashed", "line-dash-pattern": [6, 4], "min-zoomed-font-size": 0, "z-index": 700 } },
		{ selector: "node.focus", style: { "border-width": 3, "border-color": T.ink, "underlay-color": T.ink, "underlay-opacity": .1, "underlay-padding": 7, "underlay-shape": "ellipse", "z-index": 900 } },
		{ selector: "edge.onpath", style: { opacity: 1, width: 3.6, "min-zoomed-font-size": 0, "z-index": 900, "line-style": "solid" } },
		{ selector: "node.onpath", style: { "border-width": 3, "border-color": T.ink } },
		{ selector: "node.ent.hover", style: { "underlay-color": T.ink, "underlay-opacity": .08, "underlay-padding": 6, "underlay-shape": "ellipse" } },
		{ selector: "edge.hover", style: { "min-zoomed-font-size": 0, opacity: 1, width: 3, "z-index": 950 } },
		{ selector: "node.ent:selected", style: { "border-width": 3, "border-color": T.ink, "underlay-color": T.ink, "underlay-opacity": .14, "underlay-padding": 8, "underlay-shape": "ellipse" } },
		{ selector: "edge:selected", style: { "min-zoomed-font-size": 0, opacity: 1, width: 3.4, "line-color": T.ink, "target-arrow-color": T.ink, "z-index": 999,
			color: T.surface, "text-background-color": T.ink, "text-background-opacity": 1 } },
		{ selector: "node.grab", style: { "border-style": "dashed" } }
	];
}

let physics = null;
function stopPhysics() { if (physics) { try { physics.stop(); } catch {} physics = null; } }
function renderGraph({ keepView = false } = {}) {
	if (typeof window.cytoscape !== "function") { cy = null; applyFilters(); return; }
	let view = null;
	const mode = activeLayout();
	if (cy && keepView && (mode === "fixe" || mode === "flux")) view = { pan: { ...cy.pan() }, zoom: cy.zoom() };
	stopPhysics();
	if (cy) cy.destroy();
	UI.hover = null;
	cy = cytoscape({
		container: $("#graph"), elements: elementData(), style: buildStyle(),
		layout: { name: "preset", fit: false }, minZoom: .1, maxZoom: 3,
		autoungrabify: false, boxSelectionEnabled: false, selectionType: "single"
	});
	if (mode === "carte" || mode === "physique") runFcose();
	if (mode === "physique") startPhysics();
	refreshGeometry();
	cy.on("tap", "node.ent, edge", ev => {
		if (UI.layoutEditing) return;
		const id = ev.target.id();
		if (BUNDLES.has(id)) { UI.openBundle = UI.openBundle === id ? null : id; hideTip(); applyFocus(); return; }
		UI.openBundle = null; openDetails(id);
	});
	cy.on("tap", ev => { if (ev.target === cy && !UI.layoutEditing) { UI.openBundle = null; closeDetails(); } });
	cy.on("tapstart", () => closeDisplay());
	cy.on("dbltap", "node.ent", ev => { if (!UI.layoutEditing) fitTo(ev.target.closedNeighborhood()); });
	cy.on("mouseover", "node.ent", ev => {
		ev.target.addClass("hover");
		$("#graph").style.cursor = "grab";
		if (HOVER.matches && !UI.layoutEditing && !dragging) { UI.hover = ev.target.id(); applyFocus(); }
	});
	cy.on("mouseout", "node.ent", ev => { ev.target.removeClass("hover"); $("#graph").style.cursor = ""; if (UI.hover) { UI.hover = null; applyFocus(); } });
	cy.on("mouseover", "edge", ev => {
		ev.target.addClass("hover"); $("#graph").style.cursor = "pointer";
		const ids = BUNDLES.get(ev.target.id());
		if (ids && HOVER.matches) {
			const p = ev.target.renderedMidpoint(), r = $("#graph").getBoundingClientRect(), x = r.left + p.x, y = r.top + p.y;
			const list = ids.map(i => IDX.edge.get(i)).filter(e => e && !cy.$id(e.id).hasClass("hidden"));
			showTip(`<b>${list.length} techniques · toucher pour détailler</b>${list.map(e => `${esc(nm(e))} <span style="opacity:.7">→ ${esc(nm(IDX.node.get(e.target)))}</span>`).join("<br>")}`,
				{ getBoundingClientRect: () => ({ left: x, top: y, width: 0, height: 0, bottom: y }) });
		}
	});
	cy.on("mouseout", "edge", ev => { ev.target.removeClass("hover"); $("#graph").style.cursor = ""; if (BUNDLES.has(ev.target.id()) && !tipPinned) hideTip(); });
	cy.on("grab", "node.ent", () => { dragging = true; });
	cy.on("drag", "node.ent", ev => { orientLabels(ev.target.connectedEdges()); });
	cy.on("free", "node.ent", ev => { dragging = false; if (activeLayout() === "carte") relaxAround(ev.target); else refreshGeometry(); });
	applyFilters();
	if (UI.current && cy.$id(UI.current).length) cy.$id(UI.current).select();
	applyFocus();
	if (view) { cy.zoom(view.zoom); cy.pan(view.pan); } else fit();
}
let dragging = false;
const loopless = () => cy.elements().not("edge:loop").not(".lvl");
function zoneOf(n) { const p = n.parent(); return p && p.length ? p.id() : null; }
function sameZone(e) { const a = zoneOf(e.source()), b = zoneOf(e.target()); return a && a === b; }
// Carte : fCoSE part de la disposition dessinée (zones déjà rangées) et équilibre les forces
function fcoseOpts() {
	const M = metrics();
	return {
		name: "fcose", quality: "proof", randomize: false, animate: false, fit: false, packComponents: true,
		nodeDimensionsIncludeLabels: true, uniformNodeDimensions: false,
		nodeRepulsion: () => 8000, idealEdgeLength: e => sameZone(e) ? 80 : 120, edgeElasticity: e => sameZone(e) ? .5 : .25,
		nestingFactor: .12, gravity: .6, gravityRangeCompound: 1.4, gravityCompound: 1.6, gravityRange: 3.2,
		numIter: 2500, tile: true, tilingPaddingVertical: 20, tilingPaddingHorizontal: 20, nodeSeparation: M.nodeMax
	};
}
function runFcose() {
	if (!LAYOUTS.fcose) return;
	try { loopless().layout(fcoseOpts()).run(); } catch (err) { console.warn("fCoSE", err); return; }
	matchAspect();
}
// Étire la carte à la forme de l'écran (surface constante) : on zoome moins loin, les titres restent lisibles
function matchAspect() {
	const g = $("#graph"), ins = viewportInsets();
	const W = g.clientWidth - ins.left, H = g.clientHeight;
	const ns = realNodes();
	if (W < 100 || H < 100 || ns.length < 3) return;
	const bb = ns.boundingBox({ includeLabels: false });
	if (!bb.w || !bb.h) return;
	const target = W / H;
	let aspect = bb.w / bb.h;
	const cx = (bb.x1 + bb.x2) / 2, cyy = (bb.y1 + bb.y2) / 2;
	if ((target < 1) !== (aspect < 1) && Math.abs(Math.log(target / aspect)) > Math.log(1.6)) {
		cy.batch(() => ns.forEach(n => { const q = n.position(); n.position({ x: cx - (q.y - cyy), y: cyy + (q.x - cx) }); }));
		aspect = 1 / aspect;
	}
	let k = Math.sqrt(target / aspect);
	if (Math.abs(k - 1) < .06) return;
	k = k > 1 ? Math.min(1.35, k) : Math.max(1 / 1.15, k);
	cy.batch(() => ns.forEach(n => { const p = n.position(); n.position({ x: cx + (p.x - cx) * k, y: cyy + (p.y - cyy) / k }); }));
}
// Physique en direct : ressorts sur les transitions, répulsion entre positions, zones gardées ensemble
const sameFamily = e => { const a = IDX.node.get(e.source().id()), b = IDX.node.get(e.target().id()); return a && b && nodeColorValue(a) === nodeColorValue(b); };
let colaBase = 200;
function colaOpts(extra) {
	const L = colaBase;
	return { name: "cola", animate: true, randomize: false, fit: false, avoidOverlap: true, handleDisconnected: true, centerGraph: false,
		nodeDimensionsIncludeLabels: true, nodeSpacing: () => 14, edgeLength: e => sameFamily(e) ? L * .7 : L, convergenceThreshold: .002, refresh: 2, ...extra };
}
function startPhysics() {
	if (!LAYOUTS.cola) return;
	let t = null;
	// longueur de ressort = longueur typique laissée par fCoSE : la simulation part d'un état déjà proche de l'équilibre
	const lens = cy.edges().filter(e => !e.isLoop()).map(e => { const a = e.source().position(), b = e.target().position(); return Math.hypot(a.x - b.x, a.y - b.y); }).sort((a, b) => a - b);
	colaBase = Math.max(140, Math.min(320, lens[lens.length >> 1] || 200));
	physics = loopless().layout(colaOpts({ infinite: true }));
	setTimeout(() => { if (cy && activeLayout() === "physique" && !dragging) fit({ animate: true }); }, 900);
	physics.on("layoutready", () => refreshGeometry());
	cy.on("position", "node.ent", () => { if (t) return; t = setTimeout(() => { t = null; refreshGeometry(); }, 120); });
	physics.run();
}
// Mode carte : relâcher une position la laisse où elle est, les autres se réarrangent doucement autour
function relaxAround(node) {
	if (!LAYOUTS.fcose || UI.layoutEditing) { refreshGeometry(); return; }
	const p = node.position();
	const run = loopless().layout({ ...fcoseOpts(), numIter: 900, animate: "end", animationDuration: 420, animationEasing: "ease-out-cubic",
		fixedNodeConstraint: [{ nodeId: node.id(), position: { x: p.x, y: p.y } }] });
	run.one("layoutstop", () => refreshGeometry());
	try { run.run(); } catch (err) { refreshGeometry(); }
}
const realNodes = () => cy.nodes(".ent");
function refreshGeometry() { spreadLoops(); orientLabels(); }

// Changement de langue : titres seulement (la disposition ne bouge pas)
function relabel() {
	if (cy) cy.batch(() => cy.elements().forEach(el => { const x = ent(el.id()); if (x) el.data("label", nm(x)); }));
	renderDisplayMenu(); renderLegend();
	applyFilters();
	if (UI.current) renderDetails();
	if (PATH.open) renderPath();
}
// Couleurs seules (catégorie, thème, étiquette) : pas de redessin complet
function recolor() {
	ART.clear();
	if (gmPlayer) gmPlayer.redraw();
	if (!cy) return;
	THEME = null;
	const T = theme(), shownE = displayedEdges();
	cy.batch(() => {
		realNodes().forEach(nd => { const n = IDX.node.get(nd.id()); if (!n) return; const v = nodeColorValue(n), c = v ? valColors(v) : { fill: T.surface, stroke: T.soft }; nd.data({ fill: c.fill, stroke: c.stroke, ...nodeArt(c.stroke, roleOf(n), shownE.filter(e => e.source === n.id && e.target === n.id).length) }); });
		cy.nodes(".zone").forEach(z => { const m = IDX.val.get(z.id().slice(5)); if (!m) return; const c = valColors(m.value); z.data({ fill: c.zone, stroke: c.zoneLine, ink: c.zoneInk }); });
		cy.edges().forEach(ed => { const e = IDX.edge.get(ed.id()); if (!e) return; const v = edgeColorValue(e); ed.data("color", v ? valColors(v).line : T.soft); });
	});
	refreshBundleData();
	cy.style(buildStyle());
	renderLegend();
}

// Les boucles (soumissions) s'ouvrent en éventail, à l'opposé des voisines
function spreadLoops() {
	if (!cy) return;
	realNodes().forEach(nd => {
		const all = nd.connectedEdges().filter(e => e.source().id() === e.target().id());
		if (!all.length) return;
		const vis = all.filter(e => e.visible()), list = vis.length ? vis : all;
		const p = nd.position();
		let dx = 0, dy = 0;
		nd.neighborhood("node.ent").forEach(o => { if (o.id() === nd.id()) return; const q = o.position(), d = Math.hypot(q.x - p.x, q.y - p.y) || 1; dx += (q.x - p.x) / d; dy += (q.y - p.y) / d; });
		dy += .6; // les titres des positions sont dessous : les boucles partent plutôt vers le haut
		const base = (dx || dy) ? Math.atan2(-dx, dy) * 180 / Math.PI : 0;
		const k = list.length, spread = Math.min(40, 160 / Math.max(k, 1));
		list.forEach((e, i) => e.style("loop-direction", (base + (i - (k - 1) / 2) * spread) + "deg"));
	});
}
// Titres des flèches : jamais la tête en bas
function orientLabels(coll) {
	if (!cy) return;
	(coll || cy.edges()).forEach(e => {
		if (e.source().id() === e.target().id()) return;
		const a = e.source().position(), b = e.target().position();
		let ang = Math.atan2(b.y - a.y, b.x - a.x);
		if (ang > Math.PI / 2) ang -= Math.PI;
		if (ang < -Math.PI / 2) ang += Math.PI;
		e.style("text-rotation", ang + "rad");
	});
}

// Cadrer dans la zone que légende, filtres et fiche laissent libre
function viewportInsets() {
	let left = 0, right = 0, bottom = 0, top = 0;
	const lg = $("#legend");
	if (!SMALL.matches) {
		if (lg.offsetParent && lg.innerHTML) left = lg.offsetWidth + 16;
		if ($("#filters").classList.contains("open")) left = Math.max(left, $("#filters").offsetWidth + 8);
		if (!$("#path-panel").classList.contains("hidden")) left = Math.max(left, $("#path-panel").offsetWidth + 20);
		if (!$("#details").classList.contains("hidden")) right = $("#details").offsetWidth + 16;
		if (UI.editing && !UI.layoutEditing) top = 56;
	} else {
		if (!$("#details").classList.contains("hidden")) bottom = $("#details").offsetHeight;
		if (!$("#path-panel").classList.contains("hidden")) top = $("#path-panel").offsetHeight + 12;
	}
	return { left, right, bottom, top };
}
function fitTo(els, { animate = true } = {}) {
	if (!cy || !els || !els.length) return;
	const W = cy.width(), H = cy.height(), pad = SMALL.matches ? 16 : 36;
	let { left, right, bottom, top } = viewportInsets();
	if (W - left - right < 320) left = right = 0;
	if (H - top - bottom < 200) top = bottom = 0;
	const bb = els.boundingBox({ includeLabels: false, includeOverlays: false });
	const aw = Math.max(80, W - left - right - 2 * pad), ah = Math.max(80, H - top - bottom - 2 * pad - 20);
	const zoom = Math.max(cy.minZoom(), Math.min(cy.maxZoom(), 1.15, aw / (bb.w || 1), ah / (bb.h || 1)));
	const pan = { x: left + pad + aw / 2 - zoom * (bb.x1 + bb.w / 2), y: top + pad + 20 + ah / 2 - zoom * (bb.y1 + bb.h / 2) };
	if (animate) cy.animate({ zoom, pan, duration: 240 }); else { cy.zoom(zoom); cy.pan(pan); }
}
function fit({ animate = false } = {}) {
	if (!cy) return;
	const vis = cy.elements().filter(el => el.visible());
	fitTo(vis.length ? vis : cy.elements(), { animate });
}

// Mise en avant : survol > enchaînement > fiche ouverte
function applyFocus() {
	if (!cy) return;
	cy.batch(() => {
		syncTempEdges();
		cy.elements().removeClass("dim out in focus onpath show covered");
		let keep = null;
		const hov = UI.hover ? cy.$id(UI.hover) : null;
		const expand = ids => ids.forEach(id => { const bid = BUNDLE_OF.get(id); if (!bid) return; cy.$id(id).addClass("show"); cy.$id(bid).addClass("covered"); });
		if (hov && hov.length && hov.isNode()) expand(hov.connectedEdges(".member").map(e => e.id()));
		else if (UI.openBundle && BUNDLES.has(UI.openBundle)) expand(BUNDLES.get(UI.openBundle));
		else if (PATH.open && PATH.result) expand(PATH.result.edges);
		else if (UI.trace) expand(UI.trace.edges);
		else if (UI.current) { const el = cy.$id(UI.current); if (el.length) expand(el.isNode() ? el.connectedEdges(".member").map(e => e.id()) : [el.id()]); }
		if (hov && hov.length) keep = markNeighborhood(hov);
		else if (UI.openBundle && BUNDLES.has(UI.openBundle)) {
			keep = cy.collection();
			BUNDLES.get(UI.openBundle).forEach(id => { const e = cy.$id(id); keep = keep.union(e).union(e.connectedNodes()); });
			keep.edges().addClass("out");
		}
		else if (PATH.open && PATH.result && PATH.result.nodes.length) {
			keep = cy.collection();
			PATH.result.nodes.forEach(id => { keep = keep.union(cy.$id(id)); });
			PATH.result.edges.forEach(id => { keep = keep.union(cy.$id(id)); });
			keep.addClass("onpath");
		} else if (UI.trace) {
			keep = cy.collection();
			UI.trace.nodes.concat(UI.trace.edges).forEach(id => { keep = keep.union(cy.$id(id)); });
			keep.addClass("onpath");
		} else if (UI.current) {
			const el = cy.$id(UI.current);
			if (el.length) keep = markNeighborhood(el);
		}
		if (keep) cy.elements("node.ent, edge").not(keep).addClass("dim");
	});
}
function markNeighborhood(el) {
	if (el.isNode()) {
		const outs = el.outgoers("edge").not(".covered"), ins = el.incomers("edge").not(".covered").not(outs);
		outs.addClass("out"); ins.addClass("in"); el.addClass("focus");
		return el.union(outs).union(ins).union(outs.targets()).union(ins.sources());
	}
	el.addClass("out");
	return el.union(el.connectedNodes());
}

// ============================================================
// FILTRES
// ============================================================
function entityMatches(x, type) {
	if (F.type !== "all" && F.type !== type) return false;
	const q = norm(F.text.trim());
	if (q) {
		const t = norm(x.title + " " + (x.en || "")), d = norm(x.description);
		if (F.scope === "title" ? !t.includes(q) : F.scope === "description" ? !d.includes(q) : !(t.includes(q) || d.includes(q))) return false;
	}
	if (type === "edge") {
		if (F.diffs.length && !F.diffs.includes(x.difficulty ? String(x.difficulty) : "none")) return false;
		if (F.sources.length && !F.sources.includes(x.source)) return false;
		if (F.targets.length && !F.targets.includes(x.target)) return false;
	}
	const have = new Set(attrsOf(x));
	for (const v of F.exclude) if (have.has(v)) return false;
	const groups = new Map();
	for (const v of F.include) { const m = IDX.val.get(v); if (!m) continue; if (!groups.has(m.attr.id)) groups.set(m.attr.id, { scope: m.attr.scope, vals: [] }); groups.get(m.attr.id).vals.push(v); }
	for (const g of groups.values()) {
		if (!applies(g.scope, type)) continue;
		if (!g.vals.some(v => have.has(v))) return false;
	}
	return true;
}
// Ce qui est montré : même règle pour la carte, la liste et l'enchaînement
function visibility() {
	const edges = mapEdges(), nodes = displayedNodes(edges);
	const mEdges = new Set(edges.filter(e => entityMatches(e, "edge")).map(e => e.id));
	const mNodes = new Set(nodes.filter(n => entityMatches(n, "node")).map(n => n.id));
	const shownE = new Set(), shownN = new Set(), faded = new Set();
	if (F.type === "node") {
		edges.forEach(e => shownE.add(e.id));
		nodes.forEach(n => { shownN.add(n.id); if (!mNodes.has(n.id)) faded.add(n.id); });
	} else {
		edges.forEach(e => { if (mEdges.has(e.id)) { shownE.add(e.id); shownN.add(e.source); shownN.add(e.target); } });
		if (F.type === "all") nodes.forEach(n => { if (mNodes.has(n.id)) shownN.add(n.id); else if (shownN.has(n.id)) faded.add(n.id); });
		if (UI.editing && F.type === "edge" && !filterCount()) nodes.forEach(n => shownN.add(n.id));
	}
	return { edges, nodes, shownE, shownN, faded, mEdges, mNodes };
}
function filterCount() {
	return (F.type !== "edge" ? 1 : 0) + (F.text.trim() ? 1 : 0) + F.sources.length + F.targets.length + F.diffs.length + F.include.size + F.exclude.size;
}
function applyFilters() {
	const vis = visibility();
	if (cy) {
		cy.batch(() => {
			cy.elements().removeClass("hidden faded");
			cy.edges().forEach(e => { if (!vis.shownE.has(e.id())) e.addClass("hidden"); });
			realNodes().forEach(n => { if (!vis.shownN.has(n.id())) n.addClass("hidden"); else if (vis.faded.has(n.id())) n.addClass("faded"); });
			cy.nodes(".zone").forEach(z => { if (!z.children().some(c => !c.hasClass("hidden"))) z.addClass("hidden"); });
			refreshBundleData();
		});
		spreadLoops();
	}
	renderList(vis);
	renderLegend();
	syncEmpty(vis);
	const n = filterCount(), b = $("#filter-badge");
	b.textContent = n; b.classList.toggle("hidden", !n);
	const ne = vis.shownE.size, nn = [...vis.shownN].filter(id => !vis.faded.has(id)).length;
	$("#filter-summary").textContent = F.type === "node" ? `${vis.mNodes.size} position${vis.mNodes.size > 1 ? "s" : ""}` : `${ne} transition${ne > 1 ? "s" : ""}, ${nn} position${nn > 1 ? "s" : ""}`;
	syncFilterUI();
	if (PATH.open) computePath({ refit: false });
}
let refitTimer = null;
function scheduleRefit() {
	if (UI.view !== "graph" || UI.layoutEditing) return;
	clearTimeout(refitTimer);
	refitTimer = setTimeout(() => fit({ animate: true }), 280);
}
function filtersChanged() { applyFilters(); scheduleRefit(); }
function syncEmpty(vis) {
	const box = $("#empty");
	let html = "";
	if (UI.mode === "mine" && !USER.mine.length) html = `<strong>Ton graphe est vide</strong><p>Choisis une transition parmi celles à ajouter, ouvre-la et clique sur « Ajouter à mon graphe ».</p><button class="btn primary" type="button" data-act="go-todo">Choisir mes transitions</button>`;
	else if (UI.mode === "todo" && !vis.edges.length) html = `<strong>Tout y est</strong><p>Toutes les transitions sont déjà dans ton graphe.</p>`;
	else if (!vis.shownN.size) html = `<strong>Rien à montrer</strong><p>Aucune position ou transition ne correspond à tes filtres.</p><button class="btn" type="button" data-act="reset">Réinitialiser les filtres</button>`;
	box.innerHTML = html;
	box.classList.toggle("hidden", !html);
}
function renderFilterPanel() {
	$("#fdiff").innerHTML = [1, 2, 3, 4, 5].map(d => `<button type="button" class="chip" data-diff="${d}">${stars(d)}<span>${BELTS[d - 1]}</span></button>`).join("") + `<button type="button" class="chip" data-diff="none">Non notée</button>`;
	$("#fattrs").innerHTML = IDX.attrs.map(a => `<div class="attr-group"><h5>${esc(a.name)} <small>· ${a.scope === "node" ? "positions" : a.scope === "edge" ? "transitions" : "les deux"}</small></h5><div class="chips">${a.values.map(v => `<button type="button" class="chip" data-val="${esc(v.id)}" title="${esc(v.description)}"><span class="sw" style="--sw:${valColors(v).line}"></span>${esc(v.title)}</button>`).join("")}</div></div>`).join("");
	syncFilterUI();
}
function syncFilterUI() {
	$$("#ftype button").forEach(b => b.setAttribute("aria-checked", b.dataset.v === F.type));
	$("#sec-endpoints").classList.toggle("hidden", F.type === "node");
	$("#sec-diff").classList.toggle("hidden", F.type === "node");
	$$("#fdiff .chip").forEach(c => c.dataset.state = F.diffs.includes(c.dataset.diff) ? "in" : "");
	$$("#fattrs .chip").forEach(c => c.dataset.state = F.include.has(c.dataset.val) ? "in" : F.exclude.has(c.dataset.val) ? "out" : "");
	for (const side of ["source", "target"]) {
		const list = side === "source" ? F.sources : F.targets;
		$(`#ep-${side} .chips`).innerHTML = list.map(id => `<button type="button" class="chip" data-state="in" data-rm="${esc(id)}">${esc(nm(IDX.node.get(id)) || id)} <svg class="i" style="width:14px;height:14px"><use href="#i-x"/></svg></button>`).join("");
	}
	if ($("#ftext").value !== F.text) $("#ftext").value = F.text;
	$("#filter-scope").value = F.scope;
}
function toggleValue(id, how) {
	if (how === "exclude") { F.include.delete(id); F.exclude.has(id) ? F.exclude.delete(id) : F.exclude.add(id); }
	else if (F.exclude.has(id)) F.exclude.delete(id);
	else F.include.has(id) ? F.include.delete(id) : F.include.add(id);
	filtersChanged();
}
function resetFilters() {
	Object.assign(F, { type: "edge", text: "", scope: "both", sources: [], targets: [], diffs: [] });
	F.include.clear(); F.exclude.clear();
	filtersChanged();
}
function openFilters(open) {
	$("#filters").classList.toggle("open", open);
	$("#filters").setAttribute("aria-hidden", !open);
	$("#filter-toggle").setAttribute("aria-expanded", open);
	$("#scrim").classList.toggle("hidden", !open || !SMALL.matches);
	if (open) closeDisplay();
	if (!SMALL.matches) scheduleRefit();
}

// Sélecteur de position (recherche + liste) : plusieurs valeurs (filtres) ou une seule (enchaînement)
function makePicker(box, { multi, get, set }) {
	const input = $("input", box), dd = $(".dropdown", box);
	let act = 0, items = [];
	const title = id => nm(IDX.node.get(id));
	const draw = () => {
		const q = norm(input.value), cur = get();
		items = DATA.nodes.filter(n => (!multi || !cur.includes(n.id)) && (!q || norm(n.title + " " + (n.en || "")).includes(q))).sort((a, b) => collator.compare(nm(a), nm(b))).slice(0, 40);
		act = Math.min(act, Math.max(0, items.length - 1));
		dd.innerHTML = items.map((n, i) => `<li role="option" data-id="${esc(n.id)}" class="${i === act ? "act" : ""}">${esc(nm(n))}</li>`).join("") || `<li style="cursor:default;color:var(--ink-soft)">Aucune position</li>`;
		dd.classList.remove("hidden");
	};
	const pick = id => {
		if (!id) return;
		if (multi) { set([...get(), id]); input.value = ""; input.focus(); }
		else { set(id); input.value = title(id); input.blur(); }
		dd.classList.add("hidden");
	};
	input.addEventListener("focus", () => { if (!multi) input.select(); act = 0; draw(); });
	input.addEventListener("input", () => { act = 0; draw(); });
	input.addEventListener("keydown", ev => {
		if (ev.key === "ArrowDown") { act = Math.min(act + 1, items.length - 1); draw(); ev.preventDefault(); }
		else if (ev.key === "ArrowUp") { act = Math.max(act - 1, 0); draw(); ev.preventDefault(); }
		else if (ev.key === "Enter") { pick(items[act]?.id); ev.preventDefault(); }
		else if (ev.key === "Escape") dd.classList.add("hidden");
	});
	input.addEventListener("blur", () => setTimeout(() => { dd.classList.add("hidden"); if (!multi) input.value = title(get()); }, 160));
	dd.addEventListener("mousedown", ev => { const li = ev.target.closest("li[data-id]"); if (li) { ev.preventDefault(); pick(li.dataset.id); } });
	if (multi) box.addEventListener("click", ev => { const c = ev.target.closest("[data-rm]"); if (c) set(get().filter(x => x !== c.dataset.rm)); });
	return { sync() { if (!multi && document.activeElement !== input) input.value = title(get()); } };
}

// ============================================================
// ENCHAÎNEMENT (plus court chemin)
// ============================================================
let pkFrom = null, pkTo = null;
function openPath(open) {
	PATH.open = open;
	$("#path-panel").classList.toggle("hidden", !open);
	$("#path-btn").setAttribute("aria-expanded", open);
	document.body.classList.toggle("path-on", open);
	if (open) {
		if (!PATH.from && UI.current && IDX.node.has(UI.current)) PATH.from = UI.current;
		if (!PATH.from && IDX.node.has("debout")) PATH.from = "debout";
		pkFrom.sync(); pkTo.sync();
		computePath({ refit: true });
		if (!PATH.to) setTimeout(() => $("#pk-to-in").focus(), 50);
	} else { PATH.result = null; applyFocus(); }
}
function computePath({ refit = true } = {}) {
	const { from, to } = PATH;
	PATH.result = null;
	if (from && to) {
		const vis = visibility(), adj = new Map();
		vis.edges.forEach(e => { if (vis.shownE.has(e.id) && e.source !== e.target && (PATH.opp || !isOpp(e))) push(adj, e.source, e); });
		if (PATH.opp && !UI.opp) displayedEdges().forEach(e => { if (isOpp(e) && e.source !== e.target) push(adj, e.source, e); });
		const ok = e => { const r = e.stats && e.stats.success; return r === null || r === undefined ? .4 : Math.min(.95, Math.max(.05, r / 100)); };
		// à longueur égale, on préfère tes propres actions à celles de l'adversaire
		const w0 = e => PATH.by === "easy" ? (e.difficulty || 3) + .01 : PATH.by === "likely" ? -Math.log(ok(e)) + .001 : 1 + (e.difficulty || 3) * .001;
		const w = e => isOpp(e) ? w0(e) * (PATH.by === "steps" ? 1 : 2) + .01 : w0(e);
		const dist = new Map([[from, 0]]), prev = new Map(), done = new Set(), q = [from];
		while (q.length) {
			q.sort((a, b) => dist.get(a) - dist.get(b));
			const u = q.shift();
			if (done.has(u)) continue;
			done.add(u);
			if (u === to) break;
			for (const e of adj.get(u) || []) {
				const nd = dist.get(u) + w(e);
				if (!dist.has(e.target) || nd < dist.get(e.target)) { dist.set(e.target, nd); prev.set(e.target, e); q.push(e.target); }
			}
		}
		if (from === to) PATH.result = { nodes: [from], edges: [], same: true };
		else if (prev.has(to)) {
			const edges = [];
			for (let cur = to; cur !== from; cur = prev.get(cur).source) edges.unshift(prev.get(cur));
			PATH.result = { nodes: [from, ...edges.map(e => e.target)], edges: edges.map(e => e.id) };
		} else PATH.result = { nodes: [], edges: [], none: true };
	}
	renderPath();
	$("#path-panel").classList.toggle("compact", SMALL.matches && !!(PATH.result && PATH.result.edges && PATH.result.edges.length));
	applyFocus();
	if (refit && cy && UI.view === "graph" && PATH.result && PATH.result.nodes.length) {
		let c = cy.collection();
		PATH.result.nodes.concat(PATH.result.edges).forEach(id => { c = c.union(cy.$id(id)); });
		if (c.length) setTimeout(() => fitTo(c), 30);
	}
}
function renderPath() {
	const box = $("#path-result"), r = PATH.result;
	if (!PATH.from || !PATH.to) { box.innerHTML = `<p class="path-msg">Choisis une position de départ et une position visée.</p>`; return; }
	if (r.same) { box.innerHTML = `<p class="path-msg">Tu y es déjà.</p>`; return; }
	if (r.none) { box.innerHTML = `<p class="path-msg">Aucun enchaînement avec les transitions affichées. ${PATH.opp ? "Essaie « Graphe complet » ou retire des filtres." : "Coche « Compter ce que fait l'adversaire » : sans lui, les positions subies sont hors d'atteinte."}</p>`; return; }
	const edges = r.edges.map(id => IDX.edge.get(id));
	const total = edges.reduce((s, e) => s + (e.difficulty || 0), 0), unrated = edges.some(e => !e.difficulty);
	box.innerHTML = `<ol class="steps"><li class="start">${posLink(IDX.node.get(PATH.from))}</li>${edges.map(e => {
		const cv = edgeColorValue(e);
		return `<li class="${isOpp(e) ? "opp" : ""}"><button type="button" class="move" data-open="${esc(e.id)}"><span class="sw line" style="--sw:${cv ? valColors(cv).line : "var(--ink-soft)"}"></span><span class="t">${esc(nm(e))}${isOpp(e) ? `<small>son action</small>` : ""}</span><span class="to">→ ${esc(nm(IDX.node.get(e.target)))}</span></button></li>`;
	}).join("")}</ol><p class="path-msg">${edges.length} étape${edges.length > 1 ? "s" : ""}, ${total ? `difficulté cumulée ${total}${unrated ? " (certaines non notées)" : ""}` : "difficulté non notée"}${pathOdds(edges)}.</p>`;
}

// ============================================================
// LÉGENDE ET MENU AFFICHAGE
// ============================================================
// Chance estimée d'enchaîner toutes les étapes (taux de réussite BJJGraph, 40 % quand il manque)
function pathOdds(edges) {
	const rated = edges.filter(e => e.stats && e.stats.success !== null && e.stats.success !== undefined);
	if (!rated.length) return "";
	const p = edges.reduce((acc, e) => acc * (e.stats && e.stats.success != null ? e.stats.success / 100 : .4), 1);
	return `, réussite estimée ${p >= .1 ? Math.round(p * 100) : (p * 100).toFixed(1)} %${rated.length < edges.length ? " (en partie supposée)" : ""}`;
}
function renderDisplayMenu() {
	const root = nm(IDX.node.get(UI.fluxRoot)) || "Debout";
	const radio = (name, v, label, cur, extra = "") => `<label><input type="radio" name="${name}" value="${esc(v)}" ${v === cur ? "checked" : ""}>${label}${extra}</label>`;
	const check = (name, label, on, disabled = false) => `<label${disabled ? ' style="opacity:.5"' : ""}><input type="checkbox" name="${name}" ${on ? "checked" : ""} ${disabled ? "disabled" : ""}>${label}</label>`;
	$("#display-menu").innerHTML =
		`<h4>Disposition</h4>` +
		radio("layout", "carte", "Carte", UI.layout, `<small>zones et forces</small>`) +
		radio("layout", "domination", "Domination", UI.layout, `<small>de « tu subis » à « tu domines »</small>`) +
		radio("layout", "physique", "Physique", UI.layout, `<small>en direct, à manipuler</small>`) +
		radio("layout", "flux", "Flux", UI.layout, `<small>depuis ${esc(root)}</small>`) +
		radio("layout", "fixe", "Plan enregistré", UI.layout, `<small>positions posées à la main</small>`) +
		`<h4>Noms des techniques</h4>` + radio("lang", "en", "Anglais", UI.lang, `<small>Knee Cut, Kimura…</small>`) + radio("lang", "fr", "Français", UI.lang) +
		`<h4>Colorer les transitions par</h4>` + colorOptions().map(o => radio("colorby", o.id, esc(o.name), UI.colorBy)).join("") +
		`<h4>Options</h4>` +
		check("zones", "Regrouper par famille", UI.zones, UI.layout === "flux" || UI.layout === "physique") +
		check("bundle", "Réunir les transitions parallèles", UI.bundle, UI.layout === "flux") +
		check("loops", "Soumissions (boucles)", UI.loops) +
		check("opp", "Actions de l'adversaire", UI.opp) +
		check("sizeByDeg", "Taille selon le nombre de liens", UI.sizeByDeg) +
		`<h4>Aide</h4><label><input type="checkbox" style="visibility:hidden" disabled><button type="button" class="linkish" data-act="help">Lire la carte, crédits</button></label>`;
}
function closeDisplay() { $("#display-menu").classList.add("hidden"); $("#display-toggle").setAttribute("aria-expanded", false); }
function renderLegend() {
	const box = $("#legend");
	let html = "";
	const fam = IDX.famAttr;
	if (fam) html += `<div class="legend"><h4>Positions, par ${esc(fam.name.toLowerCase())}</h4>${fam.values.map(v => { const c = valColors(v); return `<button type="button" data-val="${esc(v.id)}" class="${F.include.has(v.id) ? "on" : ""}"><span class="sw" style="--sw:${c.fill};--sw-b:${c.stroke}"></span>${esc(v.title)}</button>`; }).join("")}</div>`;
	let more = "";
	if (UI.colorBy !== "none") {
		let vals = [];
		if (UI.colorBy === "difficulty") vals = [1, 2, 3, 4, 5].map(diffValue);
		else { const a = UI.colorBy === "learn" ? LEARN : DATA.attributes.find(x => x.id === UI.colorBy); if (a) vals = a.values; }
		const name = colorOptions().find(o => o.id === UI.colorBy)?.name || "";
		more += `<div class="legend"><h4>Transitions, par ${esc(name.toLowerCase())}</h4>${vals.map(v => v.d
			? `<button type="button" data-diff="${v.d}" class="${F.diffs.includes(String(v.d)) ? "on" : ""}"><span class="sw line" style="--sw:${valColors(v).line}"></span>${stars(v.d)}<span>ceinture ${BELTS[v.d - 1]}</span></button>`
			: `<button type="button" data-val="${esc(v.id)}" class="${F.include.has(v.id) ? "on" : ""}"><span class="sw line" style="--sw:${valColors(v).line}"></span>${esc(v.title)}</button>`).join("")}</div>`;
	}
	more += `<div class="legend"><div class="key"><span class="sw line" style="--sw:var(--ink-soft)"></span>sortie (action depuis la position)</div><div class="key"><span class="sw dash"></span>${activeLayout() === "flux" ? "retour en arrière / entrée" : "entrée (au survol)"}</div><div class="key"><span class="sw thick"></span>épaisseur : souvent tentée</div></div>` +
		`<div class="legend"><div class="key"><span class="role-key top"></span>moitié haute pleine : tu es dessus</div><div class="key"><span class="role-key bottom"></span>moitié basse : tu es dessous</div><div class="key"><span class="role-key sub">2</span>soumissions possibles${UI.loops ? "" : " (boucles masquées)"}</div>${UI.opp ? `<div class="key"><span class="sw dot"></span>pointillés fins : action de l'adversaire</div>` : ""}</div>`;
	box.innerHTML = html + `<details class="legend-more"${UI.legendMore ? " open" : ""}><summary>Flèches et cercles</summary>${more}</details>`;
	box.querySelector(".legend-more").addEventListener("toggle", ev => { UI.legendMore = ev.target.open; });
}

// ============================================================
// LISTE
// ============================================================
function renderList(vis) {
	const box = $("#list-view");
	if (UI.view !== "list") return;
	const byFam = (a, b) => famOrder(a) - famOrder(b) || collator.compare(nm(a), nm(b));
	const swatch = (v, big) => `<span class="sw" style="--sw:${v ? valColors(v).fill : "transparent"};--sw-b:${v ? valColors(v).stroke : "var(--ink-soft)"}${big ? ";width:16px;height:16px" : ""}"></span>`;
	let html = "";
	if (F.type === "node") {
		const groups = new Map();
		vis.nodes.filter(n => vis.shownN.has(n.id)).sort(byFam).forEach(n => { const v = nodeColorValue(n); const k = v ? v.id : "_"; if (!groups.has(k)) groups.set(k, { v, items: [] }); groups.get(k).items.push(n); });
		for (const { v, items } of groups.values()) {
			html += `<section class="lgroup"><h3>${swatch(v, true)}${v ? esc(v.title) : "Sans famille"} <small>${items.length}</small></h3><div class="lrows">` +
				items.map(n => { const o = (IDX.out.get(n.id) || []).length, i = (IDX.inc.get(n.id) || []).length; return `<button type="button" class="lrow ${vis.faded.has(n.id) ? "faded" : ""}" data-open="${esc(n.id)}">${swatch(v)}<span><span class="t">${esc(nm(n))}</span></span><span class="meta">${o} sortie${o > 1 ? "s" : ""}, ${i} entrée${i > 1 ? "s" : ""}</span></button>`; }).join("") + `</div></section>`;
		}
	} else {
		const groups = new Map();
		vis.edges.filter(e => vis.shownE.has(e.id)).forEach(e => push(groups, e.source, e));
		const srcs = [...groups.keys()].map(id => IDX.node.get(id)).sort(byFam);
		if (F.type === "all") vis.nodes.filter(n => vis.mNodes.has(n.id) && !groups.has(n.id)).forEach(n => srcs.push(n));
		const tOrder = e => { const t = typeOf(e); return t ? IDX.typeAttr.values.indexOf(t) : 99; };
		for (const n of srcs) {
			const items = (groups.get(n.id) || []).sort((a, b) => tOrder(a) - tOrder(b) || collator.compare(nm(a), nm(b)));
			const v = nodeColorValue(n);
			html += `<section class="lgroup ${F.type === "all" && !vis.mNodes.has(n.id) ? "faded" : ""}"><h3>${swatch(v, true)}<button type="button" data-open="${esc(n.id)}">${esc(nm(n))}</button> <small>${items.length ? items.length + " transition" + (items.length > 1 ? "s" : "") : "position"}</small></h3>` +
				(items.length ? `<div class="lrows">${items.map(e => {
					const cv = edgeColorValue(e), t = typeOf(e), loop = e.source === e.target;
					return `<button type="button" class="lrow" data-open="${esc(e.id)}"><span class="sw line" style="--sw:${cv ? valColors(cv).line : "var(--ink-soft)"}"></span><span><span class="t">${esc(nm(e))}</span><span class="sub">${loop ? "Soumission depuis cette position" : "→ " + esc(nm(IDX.node.get(e.target)))}</span></span><span class="meta">${t ? `<span class="pill" style="${pillStyle(t)}">${esc(nm(t))}</span>` : ""}${stars(e.difficulty)}</span></button>`;
				}).join("")}</div>` : "") + `</section>`;
		}
	}
	box.innerHTML = `<div class="list-wrap">${html}</div>`;
}

// ============================================================
// FICHE
// ============================================================
function richHTML(text) {
	const inline = s => esc(s)
		.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
		.replace(/@([A-Za-z0-9_\-]+)/g, (m, id) => { const x = ent(id); return x ? `<button type="button" class="elink" data-open="${esc(id)}">${esc(nm(x))}</button>` : m; });
	return String(text || "").replace(/\r/g, "").split(/\n{2,}/).map(block => {
		let html = "", list = [], para = [];
		const flushP = () => { if (para.length) html += `<p>${para.map(inline).join("<br>")}</p>`; para = []; };
		const flushL = () => { if (list.length) html += `<ul>${list.map(l => `<li>${inline(l)}</li>`).join("")}</ul>`; list = []; };
		block.split("\n").forEach(line => {
			const m = line.match(/^\s*[-•]\s+(.*)$/);
			if (m) { flushP(); list.push(m[1]); } else if (line.trim()) { flushL(); para.push(line.trim()); }
		});
		flushP(); flushL();
		return html;
	}).join("");
}
function glossarize(root) {
	if (!IDX.glossRe || !root) return;
	const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: t => t.parentElement.closest(".elink, .gloss") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
	const texts = [];
	while (walker.nextNode()) texts.push(walker.currentNode);
	texts.forEach(t => {
		const s = t.nodeValue;
		IDX.glossRe.lastIndex = 0;
		if (!IDX.glossRe.test(s)) return;
		IDX.glossRe.lastIndex = 0;
		const frag = document.createDocumentFragment();
		let last = 0;
		s.replace(IDX.glossRe, (m, _g, off) => {
			frag.append(s.slice(last, off));
			const sp = document.createElement("span");
			sp.className = "gloss"; sp.tabIndex = 0; sp.dataset.def = IDX.termMap.get(m.toLowerCase()) ?? "";
			sp.textContent = m;
			frag.append(sp);
			last = off + m.length;
			return m;
		});
		frag.append(s.slice(last));
		t.replaceWith(frag);
	});
}
function posLink(n) {
	if (!n) return "";
	const v = nodeColorValue(n), c = v ? valColors(v) : null;
	return `<button type="button" class="poslink" data-open="${esc(n.id)}"><span class="sw" style="--sw:${c ? c.fill : "transparent"};--sw-b:${c ? c.stroke : "var(--ink-soft)"}"></span>${esc(nm(n))}</button>`;
}
function openDetails(id, { push: pushHist = true } = {}) {
	if (!ent(id)) return;
	if (pushHist) { UI.hist = UI.hist.slice(0, UI.histIdx + 1); if (UI.hist[UI.hist.length - 1] !== id) UI.hist.push(id); UI.histIdx = UI.hist.length - 1; }
	UI.current = id;
	renderDetails();
	$("#details").classList.remove("hidden");
	document.body.classList.add("details-open");
	if (cy) {
		cy.elements().unselect();
		const el = cy.$id(id);
		if (el.length && el.visible()) {
			el.select();
			const bb = el.renderedBoundingBox(), w = cy.width(), h = cy.height(), ins = viewportInsets();
			if (bb.x1 < ins.left || bb.y1 < ins.top || bb.x2 > w - ins.right || bb.y2 > h - ins.bottom) {
				const c = el.isNode() ? el.position() : el.midpoint(), z = cy.zoom();
				cy.animate({ pan: { x: ins.left + (w - ins.left - ins.right) / 2 - c.x * z, y: ins.top + (h - ins.top - ins.bottom) / 2 - c.y * z }, duration: 250 });
			}
		}
	}
	applyFocus();
}
function closeDetails() {
	if (gmPlayer) { gmPlayer.destroy(); gmPlayer = null; }
	$("#details").classList.add("hidden");
	$("#details").classList.remove("expanded");
	document.body.classList.remove("details-open");
	UI.current = null;
	if (cy) cy.elements().unselect();
	hideTip();
	applyFocus();
}
// Photos (dataset ViCoS) : par position ; pour une transition, départ et arrivée
function photoOf(id) {
	const P = window.ROLLDEX_PHOTOS;
	if (!P || !P.nodes || !P.nodes[id]) return null;
	const [key, role] = P.nodes[id], ph = P.photos && P.photos[key];
	if (!ph || !/^img\/positions\/[a-z0-9-]+\.jpg$/.test(ph.src)) return null;
	return { src: ph.src, role: role || "" };
}
function photoCredit() {
	const src = (window.ROLLDEX_PHOTOS && window.ROLLDEX_PHOTOS.source) || {};
	return `Photo <a href="${esc(src.url || "https://vicos.si/resources/jiujitsu/")}" target="_blank" rel="noopener noreferrer">ViCoS</a>, <a href="${esc(src.licenseUrl || "https://creativecommons.org/licenses/by-nc-sa/4.0/")}" target="_blank" rel="noopener noreferrer">${esc(src.license || "CC BY-NC-SA 4.0")}</a>`;
}
function photoHTML(x, edge) {
	if (!edge) {
		const p = photoOf(x.id);
		return p ? `<figure class="photo"><img src="${esc(p.src)}" alt="Photo : ${esc(nm(x))}" width="372" height="248" loading="lazy"><figcaption>${p.role ? esc(p.role) + " " : ""}<span>${photoCredit()}</span></figcaption></figure>` : "";
	}
	const a = photoOf(x.source), b = x.source === x.target ? null : photoOf(x.target);
	if (!a && !b) return "";
	const cell = (p, id, lbl) => p ? `<div><img src="${esc(p.src)}" alt="Photo : ${esc(nm(IDX.node.get(id)))}" width="186" height="124" loading="lazy"><small>${lbl}</small></div>` : `<div class="none"><small>${lbl}</small></div>`;
	return `<figure class="photo pair">${x.source === x.target ? cell(a, x.source, "Position") : cell(a, x.source, "Départ") + cell(b, x.target, "Arrivée")}<figcaption><span>${photoCredit()}</span></figcaption></figure>`;
}
// Animations 3D (GrappleMap, domaine public) et vidéos de référence
let gmPlayer = null;
const MEDIA = { node: "photo", edge: "3d" };
function gmOf(id, edge) {
	const G = window.ROLLDEX_GM;
	if (!G || !window.RolldexGM) return null;
	const it = (edge ? G.edges : G.nodes)[id];
	return it && (it.frames || it.f) ? it : null;
}
const YT = /^https:\/\/www\.youtube\.com\/watch\?v=[A-Za-z0-9_-]{11}(&t=\d+s)?$/;
function gmColors(toi) {
	return () => {
		const T = theme(), dark = isDark();
		return { mat: mix(T.surface, T.ink, dark ? .07 : .04), matLine: mix(T.surface, T.ink, dark ? .15 : .1), shadow: dark ? "rgba(0,0,0,.35)" : "rgba(16,24,32,.09)",
			toi: toi === null || toi === undefined ? -1 : toi, me: dark ? "#e76624" : "#f47230", meDark: dark ? "#b94c17" : "#d35a1c",
			other: dark ? "#7d8590" : "#aab2bb", otherDark: dark ? "#59616a" : "#8a939d", edge: T.surface };
	};
}
function mediaHTML(x, edge) {
	const photo = photoHTML(x, edge), gm = gmOf(x.id, edge), key = edge ? "edge" : "node";
	let h = "";
	if (gm && photo) h += `<div class="seg media-tabs"><button type="button" data-media="3d" aria-pressed="${MEDIA[key] === "3d"}">${edge ? "Animation 3D" : "Vue 3D"}</button><button type="button" data-media="photo" aria-pressed="${MEDIA[key] !== "3d"}">${edge ? "Photos" : "Photo"}</button></div>`;
	if (gm && (!photo || MEDIA[key] === "3d")) {
		const src = (window.ROLLDEX_GM && window.ROLLDEX_GM.source) || {};
		const who = gm.toi === null || gm.toi === undefined ? "Rôles symétriques." : edge ? "En orange : toi, qui fais l'action." : "En orange : toi.";
		const anim = (gm.frames || []).length > 1;
		h += `<figure class="gm"><div class="gm-stage" id="gm-stage"></div><figcaption>${who} Glisse pour tourner.${anim ? ` <button type="button" class="linkish" id="gm-play">Pause</button>` : ""} <span>${anim ? "Animation" : "Pose"} <a href="${esc(src.site || "https://eelis.net/GrappleMap/")}" target="_blank" rel="noopener noreferrer">GrappleMap</a>, domaine public</span></figcaption></figure>`;
	} else h += photo;
	const refs = edge && gm ? (gm.refs || []).filter(r => YT.test(r.url)) : [];
	if (refs.length) h += `<h4>Vidéos de référence</h4><ul class="vids">${refs.map(r => `<li><a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer"><span aria-hidden="true">▶</span> ${esc(r.label)}</a></li>`).join("")}</ul><p class="src">Citées par GrappleMap ; elles s'ouvrent sur YouTube.</p>`;
	return h;
}
function mountMedia() {
	if (gmPlayer) { gmPlayer.destroy(); gmPlayer = null; }
	const st = $("#gm-stage");
	if (!st || !UI.current) return;
	const edge = isEdge(UI.current), gm = gmOf(UI.current, edge);
	if (!gm) return;
	gmPlayer = window.RolldexGM.mount(st, { frames: gm.frames || gm.f, label: (edge ? "Animation 3D : " : "Pose 3D : ") + nm(ent(UI.current)) }, gmColors(gm.toi));
	const b = $("#gm-play");
	if (b && gmPlayer) b.textContent = gmPlayer.playing() ? "Pause" : "Lire";
}
// Soumissions : victoires à l'UFC (MMA), par année et par position
function ufcHTML(x) {
	const U = window.ROLLDEX_UFC, m = U && U.map && U.map[x.id], t = m && U.tech[m.t];
	if (!t) return "";
	const share = Math.round(t.n / U.counted * 1000) / 10;
	const bins = [];
	for (let y = U.y0; y <= U.y1; y += 5) { const a = y - U.y0, n = t.years.slice(a, a + 5).reduce((s, v) => s + v, 0); bins.push({ lbl: y + (y < U.y1 ? "–" + String(Math.min(y + 4, U.y1)).slice(2) : ""), n }); }
	const max = Math.max(1, ...bins.map(b => b.n));
	const pos = m.p && t.pos[m.p] ? ` · dont <b>${t.pos[m.p]}</b> depuis ${esc(m.p)}` : "";
	return `<h4>En compétition (MMA)</h4><div class="stats ufc"><p class="ufc-head"><b class="big">${t.n}</b> victoires par ${esc(m.t)} à l'UFC (${U.y0}–${U.y1})${pos}.<br><span>${t.rank === 1 ? "1re" : t.rank + "e"} soumission la plus fréquente · ${share.toLocaleString("fr-FR")} % des victoires par soumission.</span></p>` +
		`<div class="ufc-bars" role="img" aria-label="Victoires par période de cinq ans">${bins.map(b => `<div class="ub" title="${b.lbl} : ${b.n} victoire${b.n > 1 ? "s" : ""}"><span class="ub-v">${b.n || ""}</span><span class="ub-bar" style="height:${Math.round(b.n / max * 100)}%"></span><span class="ub-l">${b.lbl}</span></div>`).join("")}</div>` +
		`<p class="src">Résultats <a href="http://ufcstats.com/" target="_blank" rel="noopener noreferrer">UFC Stats</a> (rassemblés par <a href="https://github.com/Greco1899/scrape_ufc_stats" target="_blank" rel="noopener noreferrer">scrape_ufc_stats</a>), comptés par Rolldex. Frappes autorisées en MMA : un repère pour le no-gi, pas une mesure du grappling pur.</p></div>`;
}
// Estimations BJJGraph : barres de proportion, avec la source
function statsHTML(st) {
	const src = (window.ROLLDEX_EXTRA && window.ROLLDEX_EXTRA.source) || {};
	const bar = (label, v, hint) => v === null || v === undefined ? "" :
		`<div class="meter" title="${esc(hint)}"><span class="m-l">${label}</span><span class="m-track"><span class="m-fill" style="width:${Math.max(2, Math.min(100, v))}%"></span></span><span class="m-v">${Math.round(v)} %</span></div>`;
	const rows = bar("Tentée", st.attempt, "Part des situations dans cette position où l'action est tentée") + bar("Réussie", st.success, "Part des tentatives qui aboutissent");
	if (!rows) return "";
	return `<h4>Estimations no-gi</h4><div class="stats">${rows}<p class="src">Estimations de <a href="${esc(st.url || src.url || "https://bjjgraph.org")}" target="_blank" rel="noopener noreferrer">${esc(src.name || "BJJGraph")} ↗</a>${st.name ? ` (« ${esc(st.name)} »)` : ""}, pas des mesures. Licence ${esc(src.license || "PolyForm Noncommercial")}.</p></div>`;
}
function renderDetails() {
	const id = UI.current, x = ent(id);
	if (!x) { closeDetails(); return; }
	const edge = isEdge(id);
	$("#d-back").disabled = UI.histIdx <= 0;
	$("#d-fwd").disabled = UI.histIdx >= UI.hist.length - 1;
	const kind = edge ? (x.source === x.target ? "Soumission" : "Transition") : "Position";
	const alt = altName(x);
	$("#d-title").innerHTML = `<span class="kind">${kind}</span>${esc(nm(x))}${alt ? `<span class="alt-name">${esc(alt)}</span>` : ""}`;
	let h = "";
	if (edge) {
		const s = IDX.node.get(x.source), t = IDX.node.get(x.target);
		h += `<div class="route">${posLink(s)}${x.source === x.target ? `<span class="arrow">↻ finit l'échange</span>` : `<span class="arrow">→</span>${posLink(t)}`}</div>`;
	}
	h += mediaHTML(x, edge);
	if (UI.editing) h += `<div><span class="code-chip" title="À écrire dans une description pour créer un lien">@${esc(id)}</span></div>`;
	const acts = [];
	if (edge) { const mine = USER.mine.includes(id); acts.push(`<button type="button" class="btn ${mine ? "" : "primary"}" data-act="toggle-mine"><svg class="i"><use href="#i-${mine ? "x" : "star"}"/></svg>${mine ? "Retirer de mon graphe" : "Ajouter à mon graphe"}</button>`); }
	if (UI.editing) acts.push(`<button type="button" class="btn" data-act="edit"><svg class="i"><use href="#i-edit"/></svg>Modifier</button><button type="button" class="btn ghost" data-act="delete">Supprimer</button>`);
	if (acts.length) h += `<div class="actions">${acts.join("")}</div>`;
	if (!edge) h += `<div class="tools"><button type="button" class="linkish" data-act="hood">Cadrer son voisinage</button><button type="button" class="linkish" data-act="flux-here">Flux depuis ici</button><button type="button" class="linkish" data-act="path-from">Enchaîner depuis ici</button><button type="button" class="linkish" data-act="path-to">Enchaîner jusqu'ici</button></div>`;
	if (edge) {
		const mine = USER.labels[id] || [];
		h += `<h4>Mes étiquettes</h4><div class="chips mylabels">${LEARN.values.map(v => `<button type="button" class="chip" data-label="${v.id}" aria-pressed="${mine.includes(v.id)}" style="${pillStyle(v)}"><span class="sw" style="--sw:${valColors(v).line}"></span>${esc(v.title)}</button>`).join("")}</div>`;
	}
	const vals = x.attrs.map(v => IDX.val.get(v)).filter(Boolean).sort((a, b) => a.attr.position - b.attr.position || a.order - b.order);
	h += `<h4>Attributs ${edge ? "de la transition" : "de la position"}</h4><div class="pills">${vals.map(m => `<span class="pill" style="${pillStyle(m.value)}" title="${esc(m.attr.name)}">${esc(m.value.title)}</span>`).join("")}${edge && x.difficulty ? stars(x.difficulty) : ""}${vals.length ? `<button type="button" class="linkish" data-act="filter-attrs">Filtrer par ces attributs</button>` : `<span class="hint" style="margin:0">Aucun attribut.</span>`}</div>`;
	h += `<h4>Description</h4><div class="rich" id="d-rich">${richHTML(x.description) || `<p class="hint">Pas encore de description.</p>`}</div>`;
	if (x.video) h += `<p><a href="${esc(x.video)}" target="_blank" rel="noopener noreferrer">Voir la vidéo ↗</a></p>`;
	if (edge && x.stats) h += statsHTML(x.stats);
	if (edge && x.source === x.target) h += ufcHTML(x);
	if (!edge) {
		const outs = IDX.out.get(id) || [], ins = IDX.inc.get(id) || [];
		const vis = visibility();
		const row = (e, dir) => {
			const t = typeOf(e), cv = edgeColorValue(e), other = IDX.node.get(dir === "out" ? e.target : e.source);
			const dim = !vis.shownE.has(e.id) ? ' style="opacity:.5"' : "";
			const tags = (gmOf(e.id, true) ? `<span class="mtag" title="Animation 3D">3D</span>` : "");
			return `<button type="button" class="move" data-open="${esc(e.id)}"${dim}><span class="sw line" style="--sw:${cv ? valColors(cv).line : "var(--ink-soft)"}"></span><span class="t">${esc(nm(e))}${tags}</span><span class="to">${e.source === e.target ? (t ? esc(nm(t)) : "") : (dir === "out" ? "→ " : "← ") + esc(nm(other))}</span></button>`;
		};
		const subs = outs.filter(e => e.source === e.target), moves = outs.filter(e => e.source !== e.target && !isOpp(e)), his = outs.filter(e => isOpp(e));
		const insMine = ins.filter(e => !isOpp(e)), insHis = ins.filter(e => isOpp(e));
		if (moves.length) h += `<h4>Depuis cette position <small>${moves.length}</small></h4><div class="moves">${moves.map(e => row(e, "out")).join("")}</div>`;
		if (subs.length) h += `<h4>Soumissions <small>${subs.length}</small></h4><div class="moves">${subs.map(e => row(e, "out")).join("")}</div>`;
		if (his.length) h += `<h4>Ce qu'il peut te faire <small>${his.length}</small></h4><div class="moves">${his.map(e => row(e, "out")).join("")}</div>`;
		if (insMine.length) h += `<h4>Pour y arriver <small>${insMine.length}</small></h4><div class="moves">${insMine.map(e => row(e, "in")).join("")}</div>`;
		if (insHis.length) h += `<h4>Comment on la subit <small>${insHis.length}</small></h4><div class="moves">${insHis.map(e => row(e, "in")).join("")}</div>`;
	}
	h += crossLinksHTML(id, edge);
	if (vals.length) h += `<h4>Détail des attributs</h4>${vals.map(m => `<div class="vcard" style="--vc:${valColors(m.value).stroke}"><b>${esc(m.value.title)}</b><small>${esc(m.attr.name)}</small>${m.value.description ? `<div>${esc(m.value.description)}</div>` : ""}</div>`).join("")}`;
	const body = $("#d-body");
	const keepScroll = renderDetails.keep === id ? body.scrollTop : 0;
	body.innerHTML = h;
	glossarize($("#d-rich"));
	mountMedia();
	body.scrollTop = keepScroll;
	renderDetails.keep = null;
}

// ============================================================
// INFOBULLE
// ============================================================
const tip = $("#tip");
let tipPinned = false;
function showTip(html, anchor, interactive = false) {
	tip.innerHTML = html;
	tip.classList.remove("hidden");
	tip.classList.toggle("interactive", interactive);
	const r = anchor.getBoundingClientRect(), tw = tip.offsetWidth, th = tip.offsetHeight;
	const left = Math.min(Math.max(8, r.left + r.width / 2 - tw / 2), innerWidth - tw - 8);
	let top = r.top - th - 8;
	if (top < 8) top = r.bottom + 8;
	tip.style.left = left + "px"; tip.style.top = top + "px";
}
function hideTip() { tip.classList.add("hidden"); tipPinned = false; }
function glossTip(el) { const d = DATA.definitions[+el.dataset.def]; if (d) showTip(`<b>${esc(d.word)}</b>${esc(d.definition)}`, el); }

// ============================================================
// MON GRAPHE, ÉTIQUETTES, VUES
// ============================================================
function toggleMine(id) {
	const i = USER.mine.indexOf(id);
	if (i >= 0) USER.mine.splice(i, 1); else USER.mine.push(id);
	saveUser();
	if (UI.mode !== "full") renderGraph({ keepView: true }); else applyFilters();
	if (PAGES.includes(UI.view)) renderPage();
	renderDetails();
	toast(i >= 0 ? "Retirée de ton graphe." : "Ajoutée à ton graphe.");
}
function toggleLabel(id, vid) {
	const cur = new Set(USER.labels[id] || []);
	if (cur.has(vid)) cur.delete(vid); else { LEARN.values.forEach(v => cur.delete(v.id)); cur.add(vid); }
	if (cur.size) USER.labels[id] = [...cur]; else delete USER.labels[id];
	saveUser();
	if (UI.colorBy === "learn") recolor();
	applyFilters();
	renderDetails();
}
function setMode(mode) {
	UI.mode = mode; saveUI();
	$$("#mode-switch button").forEach(b => b.setAttribute("aria-pressed", b.dataset.mode === mode));
	renderGraph();
	if (PAGES.includes(UI.view)) renderPage();
}
function setView(view) {
	if (!VIEWS.includes(view)) view = "graph";
	UI.view = view; saveUI();
	VIEWS.forEach(v => document.body.classList.toggle("view-" + v, v === view));
	document.body.classList.toggle("view-page", PAGES.includes(view));
	$$("#view-switch button").forEach(b => b.setAttribute("aria-pressed", b.dataset.view === view));
	$("#fit").title = view === "list" ? "Remonter en haut de la liste" : "Voir tout le graphe";
	hideTip();
	if (view === "list") applyFilters();
	else if (PAGES.includes(view)) { renderPage(); $("#page-view").scrollTop = 0; }
	else if (cy) { cy.resize(); fit(); }
}
function setLayout(layout) {
	UI.layout = layout; saveUI();
	renderDisplayMenu();
	renderGraph();
}

// ============================================================
// TOAST / CONFIRMATION
// ============================================================
let toastTimer = null;
function toast(msg, ms = 2600) {
	const t = $("#toast");
	t.textContent = msg; t.classList.remove("hidden");
	clearTimeout(toastTimer);
	toastTimer = setTimeout(() => t.classList.add("hidden"), ms);
}
function confirmBox(title, text, yes = "Confirmer") {
	return new Promise(res => {
		const d = $("#dlg-confirm");
		$("#cf-title").textContent = title; $("#cf-text").textContent = text; $("#cf-yes").textContent = yes;
		const done = v => { d.close(); $("#cf-yes").onclick = $("#cf-no").onclick = null; d.oncancel = null; res(v); };
		$("#cf-yes").onclick = () => done(true);
		$("#cf-no").onclick = () => done(false);
		d.oncancel = () => done(false);
		d.showModal();
	});
}

// ============================================================
// STOCKAGE
// ============================================================
function setStatus(kind, msg) {
	const el = $("#save-status");
	el.classList.toggle("err", kind === "error");
	el.textContent = msg || { saving: "Enregistrement…", saved: "Enregistré", local: "Enregistré dans ce navigateur", error: "Échec de l'enregistrement" }[kind] || "";
}
function storageNote() {
	const t = {
		db: STORE.canEdit ? "Graphe partagé · tu peux le modifier" : "Graphe partagé · lecture seule",
		server: STORE.admin ? "Graphe du serveur · connecté en admin" : STORE.editable ? "Graphe du serveur · lecture (connexion admin pour modifier)" : "Graphe du serveur · lecture seule",
		local: "Graphe local à ce navigateur"
	}[STORE.mode] || "";
	$("#storage-note").textContent = t;
	$("#help-storage").textContent = STORE.mode === "server"
		? "Ici, le graphe est stocké sur le serveur et partagé avec tous les visiteurs ; seul l'admin le modifie. Ton graphe et tes étiquettes restent dans ton navigateur."
		: STORE.mode === "db"
			? "Ici, le graphe est partagé entre les personnes qui ouvrent cette page ; seuls le propriétaire et les éditeurs peuvent le modifier. Ton graphe et tes étiquettes ne sont visibles que par toi."
			: "Ici, les modifications et ton graphe sont gardés dans ce navigateur seulement : pense à exporter tes données (Éditer → Données).";
}
function persistGraph() {
	STORE.lastJSON = JSON.stringify(DATA);
	if (STORE.mode === "server") return serverSave();
	if (STORE.mode === "db" && STORE.sharedRef) return dbSave();
	setStatus(LS.set(K_GRAPH, DATA) ? "local" : "error");
}
function dbSave() {
	if (STORE.writing) { STORE.pending = true; return; }
	const write = async () => {
		STORE.writing = true; STORE.pending = false; setStatus("saving");
		const body = JSON.stringify(DATA);
		if (body.length > 250000) { STORE.writing = false; setStatus("error", "Graphe trop volumineux pour être partagé (250 ko max)"); return; }
		const doSet = () => STORE.sharedRef.set({ graph: JSON.parse(body), updatedAt: new Date().toISOString() });
		try { await doSet(); setStatus("saved"); }
		catch (e) {
			if (e && e.code === "unavailable") { try { await new Promise(r => setTimeout(r, 600 + Math.random() * 600)); await doSet(); setStatus("saved"); } catch { setStatus("error"); } }
			else setStatus("error", e && e.code === "quota_exceeded" ? "Espace de stockage plein" : "Échec : modification refusée");
		}
		STORE.writing = false;
		if (STORE.pending) write();
	};
	write();
}
async function api(path, opts = {}) {
	const r = await fetch(path, { cache: "no-store", credentials: "same-origin", ...opts, headers: { "X-Rolldex": "1", ...(opts.body ? { "Content-Type": "application/json" } : {}), ...(opts.headers || {}) } });
	let body = null;
	try { body = await r.json(); } catch {}
	return { status: r.status, ok: r.ok, body };
}
function serverSave() {
	if (STORE.writing) { STORE.pending = true; return; }
	const write = async () => {
		STORE.writing = true; STORE.pending = false; setStatus("saving");
		try {
			const r = await api("api/graph", { method: "PUT", body: JSON.stringify({ rev: STORE.rev, graph: DATA }) });
			if (r.ok) { STORE.rev = r.body.rev; setStatus("saved"); }
			else if (r.status === 409 && r.body) {
				STORE.pending = false;
				DATA = r.body.graph ? fillEnglish(sanitize(r.body.graph)) : defaultData(); STORE.rev = r.body.rev || 0; STORE.lastJSON = JSON.stringify(DATA);
				commitView();
				setStatus("error", "Conflit : version du serveur rechargée");
				toast("Le graphe a été modifié ailleurs entre-temps : la version du serveur est rechargée, refais ta dernière modification.", 6000);
			} else if (r.status === 401) {
				STORE.admin = false; STORE.pending = false; storageNote(); setEditing(false);
				toast("Session admin expirée : reconnecte-toi, puis refais ta modification.", 5000);
			} else setStatus("error", (r.body && r.body.error) || "Échec de l'enregistrement");
		} catch { setStatus("error", "Serveur injoignable"); }
		STORE.writing = false;
		if (STORE.pending) write();
	};
	write();
}
async function loadServerGraph() {
	try {
		const r = await api("api/graph");
		if (r.ok && r.body && r.body.graph) { DATA = fillEnglish(sanitize(r.body.graph)); STORE.rev = r.body.rev || 0; }
		else { DATA = defaultData(); STORE.rev = 0; }
	} catch { return; }
	STORE.lastJSON = JSON.stringify(DATA);
	commitView();
}
function saveUser() {
	LS.set(K_USER, USER);
	if (!STORE.userRef) return;
	if (STORE.uWriting) { STORE.uPending = true; return; }
	const write = async () => {
		STORE.uWriting = true; STORE.uPending = false;
		try { await STORE.userRef.set({ mine: [...USER.mine], labels: JSON.parse(JSON.stringify(USER.labels)) }); }
		catch (e) { if (e && e.code === "invalid_argument") STORE.userRef = null; }
		STORE.uWriting = false;
		if (STORE.uPending) write();
	};
	write();
}
function commit({ keepView = true } = {}) {
	reindex(); persistGraph(); renderFilterPanel(); renderDisplayMenu();
	renderGraph({ keepView });
	if (UI.current) renderDetails();
}
// Redessine sans rien écrire (données reçues)
function commitView() {
	reindex(); renderFilterPanel(); renderDisplayMenu();
	renderGraph({ keepView: !!cy });
	if (UI.current) { if (ent(UI.current)) renderDetails(); else closeDetails(); }
}

async function initStorage() {
	if (IN_CLAUDE) return initClaudeDb();
	if (location.protocol !== "file:") try {
		const r = await api("api/session");
		if (r.ok && r.body && r.body.rolldex) {
			STORE.mode = "server"; STORE.admin = !!r.body.admin; STORE.editable = !!r.body.editable; STORE.canEdit = STORE.admin;
			$("#edit-toggle").classList.toggle("hidden", !STORE.editable);
			storageNote();
			await loadServerGraph();
			document.addEventListener("visibilitychange", async () => {
				if (document.visibilityState !== "visible" || UI.layoutEditing || $("dialog[open]")) return;
				try { const rv = await api("api/graph/rev"); if (rv.ok && rv.body && rv.body.rev !== STORE.rev) { await loadServerGraph(); toast("Graphe mis à jour depuis le serveur."); } } catch {}
			});
			return;
		}
	} catch {}
	STORE.mode = "local";
	$("#edit-toggle").classList.remove("hidden");
	storageNote();
}
async function initClaudeDb() {
	let db = null, user = null;
	try { db = await window.claude.use("db"); } catch { db = null; }
	if (!db) { STORE.mode = "local"; $("#edit-toggle").classList.remove("hidden"); storageNote(); return; }
	STORE.mode = "db";
	try { user = await window.claude.use("user"); } catch { user = null; }
	STORE.canEdit = user ? !!(await user.canEdit()) : false;
	const uid = user ? await user.id() : null;
	$("#edit-toggle").classList.toggle("hidden", !STORE.canEdit);
	storageNote();
	if (LS.get(K_GRAPH)) { DATA = defaultData(); commitView(); }
	try { STORE.sharedRef = db.doc("shared/graph"); } catch { STORE.sharedRef = null; }
	if (STORE.sharedRef) {
		let first = true;
		const timer = setTimeout(() => { if (first) $("#storage-note").textContent = "Graphe partagé injoignable pour l'instant · données d'origine affichées"; }, 10000);
		STORE.sharedRef.onSnapshot(snap => {
			if (first && !snap.metadata.fromCache) { first = false; clearTimeout(timer); storageNote(); }
			if (!snap.exists) return;
			const body = snap.data();
			const g = fillEnglish(sanitize(body && body.graph));
			const json = JSON.stringify(g);
			if (json === STORE.lastJSON || json === JSON.stringify(DATA)) { STORE.lastJSON = json; return; }
			if (UI.layoutEditing) { STORE.pendingRemote = g; return; }
			STORE.lastJSON = json;
			DATA = g;
			commitView();
		}, () => { clearTimeout(timer); first = false; storageNote(); });
	}
	if (uid) {
		try {
			STORE.userRef = db.doc("data/users/" + uid + "/state");
			const snap = await STORE.userRef.get();
			if (snap.exists) { USER = cleanUser(snap.data()); LS.set(K_USER, USER); commitView(); }
			else if (USER.mine.length || Object.keys(USER.labels).length) saveUser();
		} catch { STORE.userRef = null; }
	}
}
async function login(password) {
	const r = await api("api/login", { method: "POST", body: JSON.stringify({ password }) });
	if (r.ok) { STORE.admin = true; STORE.canEdit = true; storageNote(); return null; }
	if (r.status === 429) return "Trop d'essais : attends une minute.";
	if (r.status === 403) return (r.body && r.body.error) || "Édition désactivée sur ce serveur.";
	return "Mot de passe incorrect.";
}
async function logout() {
	try { await api("api/logout", { method: "POST" }); } catch {}
	STORE.admin = false; STORE.canEdit = false; storageNote(); setEditing(false);
	toast("Déconnecté.");
}

// ============================================================
// ÉDITION
// ============================================================
function setEditing(on) {
	UI.editing = on;
	document.body.classList.toggle("edit-on", on);
	$("#edit-toggle").setAttribute("aria-pressed", on);
	$("#edit-bar").classList.toggle("hidden", !on);
	$("#logout-btn").classList.toggle("hidden", STORE.mode !== "server");
	if (!on && UI.layoutEditing) endLayout(false);
	setStatus("", { db: "Graphe partagé", server: "Graphe du serveur", local: "Local à ce navigateur" }[STORE.mode] || "");
	renderGraph({ keepView: true });
	if (UI.current) renderDetails();
}
function uniqueId(base) {
	let id = slug(base), i = 2;
	while (ent(id) || IDX.val.has(id)) id = slug(base).slice(0, 36) + "_" + i++;
	return id;
}
function attrChipsHTML(type, selected) {
	return DATA.attributes.filter(a => applies(a.scope, type)).map(a => `<div class="frow"><span class="flabel">${esc(a.name)}</span><div class="chips">${a.values.map(v => `<button type="button" class="chip ${selected.includes(v.id) ? "on" : ""}" data-pick="${esc(v.id)}"><span class="sw" style="--sw:${valColors(v).line}"></span>${esc(v.title)}</button>`).join("")}</div></div>`).join("") || `<p class="hint">Aucun attribut pour ce type. Crée-en dans « Attributs ».</p>`;
}
function openEditor(type, id = null) {
	const x = id ? ent(id) : null, isNew = !x, d = $("#dlg-entity");
	d.dataset.type = type; d.dataset.id = id || "";
	$("#ent-title").textContent = (isNew ? "Nouvelle " : "Modifier la ") + (type === "node" ? "position" : "transition");
	const nodesSorted = [...DATA.nodes].sort((a, b) => collator.compare(nm(a), nm(b)));
	const opt = sel => nodesSorted.map(n => `<option value="${esc(n.id)}" ${n.id === sel ? "selected" : ""}>${esc(nm(n))}</option>`).join("");
	const cur = UI.current && IDX.node.has(UI.current) ? UI.current : (UI.current && IDX.edge.has(UI.current) ? IDX.edge.get(UI.current).target : nodesSorted[0]?.id);
	let h = `<div class="grid2"><div class="frow"><label for="ent-name">Titre (français)</label><input id="ent-name" class="field" required maxlength="120" value="${esc(x ? x.title : "")}"></div>` +
		`<div class="frow"><label for="ent-en">Nom anglais</label><input id="ent-en" class="field" maxlength="120" value="${esc(x ? x.en || "" : "")}" placeholder="ex. Knee Cut Pass"></div></div>`;
	if (isNew) h += `<div class="frow"><label for="ent-id">Identifiant (pour les liens @…)</label><input id="ent-id" class="field" maxlength="60" pattern="[A-Za-z0-9_\\-]+" placeholder="calculé depuis le titre"></div>`;
	if (type === "edge") {
		h += `<div class="grid2"><div class="frow"><label for="ent-src">Part de</label><select id="ent-src" class="field">${opt(x ? x.source : cur)}</select></div><div class="frow"><label for="ent-tgt">Arrive à</label><select id="ent-tgt" class="field">${opt(x ? x.target : cur)}</select></div></div>
		<p class="hint" style="margin:-6px 0 12px">Même position au départ et à l'arrivée : une boucle (soumission).</p>
		<div class="frow"><label for="ent-diff">Difficulté</label><select id="ent-diff" class="field"><option value="">Non notée</option>${[1, 2, 3, 4, 5].map(n => `<option value="${n}" ${x && x.difficulty === n ? "selected" : ""}>${"★".repeat(n)} (${n}/5)</option>`).join("")}</select></div>`;
	}
	h += `<div id="ent-attrs">${attrChipsHTML(type, x ? x.attrs : [])}</div>`;
	h += `<div class="frow"><label for="ent-desc">Description</label><textarea id="ent-desc" class="field" maxlength="8000" placeholder="Paragraphes séparés par une ligne vide, « - » pour une liste, **gras**, @identifiant pour un lien.">${esc(x ? x.description : "")}</textarea></div>`;
	h += `<div class="frow"><label for="ent-video">Vidéo (lien https, facultatif)</label><input id="ent-video" class="field" type="url" maxlength="500" placeholder="https://…" value="${esc(x ? x.video : "")}"></div>`;
	$("#ent-body").innerHTML = h;
	d.showModal();
	$("#ent-name").focus();
}
function saveEditor(ev) {
	ev.preventDefault();
	const d = $("#dlg-entity"), type = d.dataset.type, oldId = d.dataset.id;
	const title = $("#ent-name").value.trim();
	if (!title) { $("#ent-name").focus(); return; }
	const attrs = $$("#ent-attrs .chip.on").map(c => c.dataset.pick);
	const video = httpsOnly($("#ent-video").value), description = $("#ent-desc").value, en = $("#ent-en").value.trim();
	let id = oldId;
	if (!oldId) {
		const wanted = ($("#ent-id").value || "").trim();
		if (wanted && (!idOk(wanted) || ent(wanted) || IDX.val.has(wanted))) { toast("Identifiant invalide ou déjà pris."); $("#ent-id").focus(); return; }
		id = wanted || uniqueId(title);
	}
	if (type === "node") {
		const n = IDX.node.get(id);
		if (n) Object.assign(n, { title, en, attrs, video, description });
		else {
			let pos = null;
			if (cy && activeLayout() !== "flux") { const e = cy.extent(); pos = { x: Math.round((e.x1 + e.x2) / 2), y: Math.round((e.y1 + e.y2) / 2) }; }
			DATA.nodes.push({ id, title, en, attrs, video, description, pos });
		}
	} else {
		const source = $("#ent-src").value, target = $("#ent-tgt").value;
		const difficulty = $("#ent-diff").value ? +$("#ent-diff").value : null;
		const e = IDX.edge.get(id);
		if (e) Object.assign(e, { title, en, attrs, video, description, source, target, difficulty });
		else DATA.edges.push({ id, title, en, attrs, video, description, source, target, difficulty });
	}
	DATA = sanitize(DATA);
	d.close();
	commit();
	openDetails(id);
	toast(oldId ? "Modifié." : "Créé.");
}
async function deleteCurrent() {
	const id = UI.current, x = ent(id);
	if (!x) return;
	if (isEdge(id)) {
		if (!await confirmBox("Supprimer la transition", `« ${x.title} » sera supprimée${STORE.mode === "local" ? "" : " pour tout le monde"}.`, "Supprimer")) return;
		DATA.edges = DATA.edges.filter(e => e.id !== id);
	} else {
		const n = DATA.edges.filter(e => e.source === id || e.target === id).length;
		if (!await confirmBox("Supprimer la position", `« ${x.title} »${n ? ` et ses ${n} transition${n > 1 ? "s" : ""}` : ""} seront supprimées.`, "Supprimer")) return;
		DATA.edges = DATA.edges.filter(e => e.source !== id && e.target !== id);
		DATA.nodes = DATA.nodes.filter(nd => nd.id !== id);
	}
	closeDetails();
	commit();
	toast("Supprimé.");
}

// ---- attributs
let attrDraft = null;
const hueToHexDup = (h, s = 70) => { const l = .5, a = s / 100 * Math.min(l, 1 - l), f = n => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, "0"); }; return `#${f(0)}${f(8)}${f(4)}`; };
const hexToHue = hex => { const r = parseInt(hex.slice(1, 3), 16) / 255, g = parseInt(hex.slice(3, 5), 16) / 255, b = parseInt(hex.slice(5, 7), 16) / 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (!d) return { hue: 0, sat: 0 }; let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h = Math.round(h * 60); if (h < 0) h += 360; const l = (mx + mn) / 2; return { hue: h, sat: Math.min(100, Math.round(d / (1 - Math.abs(2 * l - 1)) * 100)) }; };
function openAttrs() { attrDraft = JSON.parse(JSON.stringify(DATA.attributes)); drawAttrs(); $("#dlg-attrs").showModal(); }
function drawAttrs() {
	$("#attrs-body").innerHTML = attrDraft.map((a, ai) => `<div class="attr-edit" data-ai="${ai}">
		<div class="top"><input class="field" data-f="name" value="${esc(a.name)}" maxlength="100" aria-label="Nom de l'attribut">
		<select class="field" data-f="scope" aria-label="Portée"><option value="node" ${a.scope === "node" ? "selected" : ""}>Positions</option><option value="edge" ${a.scope === "edge" ? "selected" : ""}>Transitions</option><option value="global" ${a.scope === "global" ? "selected" : ""}>Les deux</option></select>
		<button type="button" class="icon-btn" data-del-attr title="Supprimer l'attribut"><svg class="i"><use href="#i-x"/></svg></button></div>
		${a.values.map((v, vi) => `<div class="val-edit" data-vi="${vi}"><input type="color" data-f="color" value="${hueToHex(v.hue, v.sat)}" aria-label="Couleur"><input class="field" data-f="title" value="${esc(v.title)}" maxlength="100" aria-label="Étiquette"><input class="field vdesc" data-f="description" value="${esc(v.description)}" maxlength="2000" placeholder="Description" aria-label="Description"><button type="button" class="icon-btn" data-del-val title="Supprimer l'étiquette"><svg class="i"><use href="#i-x"/></svg></button></div>`).join("")}
		<button type="button" class="btn small ghost" data-add-val><svg class="i"><use href="#i-plus"/></svg>Étiquette</button></div>`).join("");
}
function readAttrs() {
	$$("#attrs-body .attr-edit").forEach(box => {
		const a = attrDraft[+box.dataset.ai];
		a.name = $("[data-f=name]", box).value.trim() || a.name;
		a.scope = $("[data-f=scope]", box).value;
		$$(".val-edit", box).forEach(row => {
			const v = a.values[+row.dataset.vi];
			v.title = $("[data-f=title]", row).value.trim() || v.title;
			v.description = $("[data-f=description]", row).value;
			Object.assign(v, hexToHue($("[data-f=color]", row).value));
		});
	});
}
function newValId(base) {
	const taken = new Set([...attrDraft.flatMap(a => [a.id, ...a.values.map(v => v.id)]), ...DATA.nodes.map(n => n.id), ...DATA.edges.map(e => e.id)]);
	let id = "v_" + slug(base).slice(0, 30), i = 2;
	while (taken.has(id)) id = "v_" + slug(base).slice(0, 28) + "_" + i++;
	return id;
}

// ---- disposition (enregistrée pour la vue « Carte »)
let layoutBackup = null;
function startLayout() {
	if (UI.view !== "graph") setView("graph");
	UI.layoutEditing = true;
	closeDetails();
	if (PATH.open) openPath(false);
	layoutBackup = JSON.stringify(DATA.nodes.map(n => [n.id, n.pos]));
	$("#layout-bar").classList.remove("hidden");
	$("#edit-bar").classList.add("hidden");
	renderGraph({ keepView: UI.layout === "fixe" });
	if (cy) realNodes().addClass("grab");
	renderLegend();
}
function endLayout(save) {
	if (save && cy) realNodes().forEach(nd => { const n = IDX.node.get(nd.id()); if (n) { const p = nd.position(); n.pos = { x: Math.round(p.x), y: Math.round(p.y) }; } });
	else if (layoutBackup) { const m = new Map(JSON.parse(layoutBackup)); DATA.nodes.forEach(n => { if (m.has(n.id)) n.pos = m.get(n.id); }); }
	UI.layoutEditing = false;
	$("#layout-bar").classList.add("hidden");
	$("#edit-bar").classList.toggle("hidden", !UI.editing);
	if (save) { UI.layout = "fixe"; saveUI(); renderDisplayMenu(); }
	if (STORE.pendingRemote && !save) { DATA = STORE.pendingRemote; STORE.pendingRemote = null; commitView(); return; }
	STORE.pendingRemote = null;
	if (save) { commit(); toast("Disposition enregistrée."); } else renderGraph({ keepView: UI.layout === "fixe" });
}
function autoLayout() {
	if (!cy) return;
	runFcose();
	refreshGeometry();
	fit({ animate: true });
}

// ============================================================
// ÉVÉNEMENTS
// ============================================================
function bind() {
	$("#filter-toggle").addEventListener("click", () => openFilters(!$("#filters").classList.contains("open")));
	$("#close-filters").addEventListener("click", () => openFilters(false));
	$("#scrim").addEventListener("click", () => openFilters(false));
	$("#apply-filters").addEventListener("click", () => { openFilters(false); if (UI.view === "graph") fit({ animate: true }); });
	$("#reset-filters").addEventListener("click", resetFilters);
	$("#ftype").addEventListener("click", ev => { const b = ev.target.closest("button[data-v]"); if (b) { F.type = b.dataset.v; filtersChanged(); } });
	let tt = null;
	$("#ftext").addEventListener("input", ev => { clearTimeout(tt); tt = setTimeout(() => { F.text = ev.target.value; filtersChanged(); }, 160); });
	$("#filter-scope").addEventListener("change", ev => { F.scope = ev.target.value; filtersChanged(); });
	$("#fdiff").addEventListener("click", ev => { const c = ev.target.closest("[data-diff]"); if (!c) return; const d = c.dataset.diff, i = F.diffs.indexOf(d); i >= 0 ? F.diffs.splice(i, 1) : F.diffs.push(d); filtersChanged(); });
	// attributs : clic = retenir, clic droit / appui long = exclure
	const fa = $("#fattrs");
	let press = null, longFired = false;
	fa.addEventListener("click", ev => { const c = ev.target.closest("[data-val]"); if (!c) return; if (longFired) { longFired = false; return; } toggleValue(c.dataset.val, "include"); });
	fa.addEventListener("contextmenu", ev => { const c = ev.target.closest("[data-val]"); if (!c) return; ev.preventDefault(); if (ev.pointerType === "touch" || longFired) return; toggleValue(c.dataset.val, "exclude"); });
	fa.addEventListener("pointerdown", ev => {
		const c = ev.target.closest("[data-val]");
		if (!c || ev.pointerType === "mouse") return;
		longFired = false;
		press = setTimeout(() => {
			longFired = true;
			const m = IDX.val.get(c.dataset.val);
			if (!m) return;
			showTip(`<b>${esc(m.value.title)}</b>${esc(m.value.description || m.attr.name)}<br><button type="button" class="btn small" data-tip-ex="${esc(m.value.id)}">${F.exclude.has(m.value.id) ? "Ne plus exclure" : "Exclure"}</button>`, c, true);
			tipPinned = true;
		}, 480);
	});
	["pointerup", "pointercancel", "pointerleave"].forEach(t => fa.addEventListener(t, () => clearTimeout(press)));
	tip.addEventListener("click", ev => { const b = ev.target.closest("[data-tip-ex]"); if (b) { toggleValue(b.dataset.tipEx, "exclude"); hideTip(); } });
	makePicker($("#ep-source"), { multi: true, get: () => F.sources, set: v => { F.sources = v; filtersChanged(); } });
	makePicker($("#ep-target"), { multi: true, get: () => F.targets, set: v => { F.targets = v; filtersChanged(); } });
	pkFrom = makePicker($("#pk-from"), { multi: false, get: () => PATH.from, set: v => { PATH.from = v; computePath(); } });
	pkTo = makePicker($("#pk-to"), { multi: false, get: () => PATH.to, set: v => { PATH.to = v; computePath(); } });
	$("#path-btn").addEventListener("click", () => { if (!PATH.open && UI.view !== "graph" && UI.view !== "list") setView("graph"); openPath(!PATH.open); });
	$("#path-close").addEventListener("click", () => openPath(false));
	$("#path-edit").addEventListener("click", () => { $("#path-panel").classList.remove("compact"); });
	$("#path-swap").addEventListener("click", () => { [PATH.from, PATH.to] = [PATH.to, PATH.from]; pkFrom.sync(); pkTo.sync(); computePath(); });
	$("#path-by").addEventListener("change", ev => { PATH.by = ev.target.value; computePath(); });
	$("#path-opp").addEventListener("change", ev => { PATH.opp = ev.target.checked; computePath(); });

	// barre
	$("#mode-switch").addEventListener("click", ev => { const b = ev.target.closest("[data-mode]"); if (b) setMode(b.dataset.mode); });
	$("#view-switch").addEventListener("click", ev => { const b = ev.target.closest("[data-view]"); if (b) setView(b.dataset.view); });
	$("#fit").addEventListener("click", () => UI.view !== "graph" && UI.view !== "list" ? setView("graph") : UI.view === "list" ? $("#list-view").scrollTo({ top: 0, behavior: "smooth" }) : fit({ animate: true }));
	$("#help-btn").addEventListener("click", () => $("#dlg-help").showModal());
	$("#edit-toggle").addEventListener("click", () => {
		if (UI.editing) return setEditing(false);
		if (STORE.mode === "server" && !STORE.admin) { $("#login-err").classList.add("hidden"); $("#login-pw").value = ""; $("#dlg-login").showModal(); return; }
		setEditing(true);
	});
	$("#login-form").addEventListener("submit", async ev => {
		ev.preventDefault();
		const err = await login($("#login-pw").value);
		if (err) { $("#login-err").textContent = err; $("#login-err").classList.remove("hidden"); return; }
		$("#dlg-login").close(); setEditing(true); toast("Connecté en admin.");
	});

	// affichage
	$("#display-toggle").addEventListener("click", ev => { ev.stopPropagation(); const m = $("#display-menu"), open = m.classList.contains("hidden"); m.classList.toggle("hidden", !open); $("#display-toggle").setAttribute("aria-expanded", open); });
	$("#display-menu").addEventListener("change", ev => {
		const t = ev.target;
		if (t.name === "colorby") { UI.colorBy = t.value; saveUI(); recolor(); if (UI.view === "list") applyFilters(); if (PATH.open) renderPath(); }
		else if (t.name === "layout") setLayout(t.value);
		else if (t.name === "lang") { UI.lang = t.value === "fr" ? "fr" : "en"; saveUI(); relabel(); }
		else if (["zones", "loops", "sizeByDeg", "bundle", "opp"].includes(t.name)) { UI[t.name] = t.checked; saveUI(); renderGraph({ keepView: true }); if (t.name === "opp" && UI.view === "list") applyFilters(); }
	});
	$("#legend-toggle").addEventListener("click", () => { const l = $("#legend"), on = !l.classList.contains("show"); l.classList.toggle("show", on); $("#legend-toggle").setAttribute("aria-expanded", on); });
	$("#legend").addEventListener("click", ev => {
		const b = ev.target.closest("button[data-val], button[data-diff]");
		if (!b) return;
		if (b.dataset.val) toggleValue(b.dataset.val, "include");
		else { const d = b.dataset.diff, i = F.diffs.indexOf(d); i >= 0 ? F.diffs.splice(i, 1) : F.diffs.push(d); filtersChanged(); }
	});
	document.addEventListener("click", ev => { if (!ev.target.closest("#display-box")) closeDisplay(); if (!ev.target.closest("#tip, .gloss, #fattrs")) hideTip(); });

	// ouvrir une fiche / actions depuis n'importe où
	document.addEventListener("click", ev => {
		const o = ev.target.closest("[data-open]");
		if (o) { openDetails(o.dataset.open); return; }
		const a = ev.target.closest("[data-act]");
		if (!a) return;
		const act = a.dataset.act, cur = UI.current;
		if (act === "go-todo") { setMode("todo"); toast("Ouvre une transition, puis « Ajouter à mon graphe »."); }
		else if (act === "reset") resetFilters();
		else if (act === "help") { closeDisplay(); $("#dlg-help").showModal(); }
		else if (act === "toggle-mine") toggleMine(cur);
		else if (act === "filter-attrs") { const x = ent(cur); if (!x) return; F.include = new Set(x.attrs); F.exclude.clear(); F.type = isEdge(cur) ? "edge" : "node"; openFilters(true); filtersChanged(); }
		else if (act === "hood") { if (cy && cy.$id(cur).length) fitTo(cy.$id(cur).closedNeighborhood()); }
		else if (act === "flux-here") { UI.fluxRoot = cur; closeDetails(); setLayout("flux"); if (UI.view !== "graph") setView("graph"); toast("Colonnes : nombre d'actions depuis cette position."); }
		else if (act === "path-from" || act === "path-to") { PATH[act === "path-from" ? "from" : "to"] = cur; if (!PATH.open) openPath(true); else { pkFrom.sync(); pkTo.sync(); computePath(); } }
		else if (act === "edit") openEditor(isEdge(cur) ? "edge" : "node", cur);
		else if (act === "delete") deleteCurrent();
		else if (act === "new-node") openEditor("node");
		else if (act === "new-edge") openEditor("edge");
		else if (act === "attrs") openAttrs();
		else if (act === "layout") startLayout();
		else if (act === "logout") logout();
		else if (act === "trace-chain") { const c = CHAINS.find(x => x.id === a.dataset.chain); if (c) showTrace(c.title, c); }
		else if (act === "trace-athlete") { const x = ATHLETES.find(y => y.id === a.dataset.athlete); if (x) showTrace("Plan type de " + x.name, x.plan); }
		else if (act === "go-chain") { if (UI.current && SMALL.matches) closeDetails(); goChain(a.dataset.chain); }
		else if (act === "go-athlete") { if (UI.current && SMALL.matches) closeDetails(); goAthlete(a.dataset.athlete); }
		else if (act === "close-trace") closeTrace();
		else if (act === "data") { $("#export-txt").value = JSON.stringify(DATA, null, 1); $("#import-txt").value = ""; $("#dlg-data").showModal(); }
	});
	$("#d-body").addEventListener("click", ev => { const l = ev.target.closest("[data-label]"); if (l) toggleLabel(UI.current, l.dataset.label); });
	const page = $("#page-view");
	page.addEventListener("click", ev => {
		const l = ev.target.closest("[data-level]");
		if (l) { UI.chainLevel = +l.dataset.level; renderChains(); return; }
		const td = ev.target.closest(".matrix td[data-r]");
		if (td) matrixOpen(td);
	});
	page.addEventListener("change", ev => { if (ev.target.id === "mx-opp") { UI.matrixOpp = ev.target.checked; renderMatrix(); } });
	page.addEventListener("mouseover", ev => { if (!$(".matrix", page)) return; const td = ev.target.closest(".matrix td[data-r]"); if (td !== matrixHover.last) { matrixHover.last = td; matrixHover(td); } });
	page.addEventListener("mouseleave", () => { matrixHover.last = null; matrixHover(null); });
	page.addEventListener("scroll", () => { if (matrixHover.last) { matrixHover.last = null; matrixHover(null); } }, { passive: true });
	$("#d-body").addEventListener("click", ev => {
		const m = ev.target.closest("[data-media]");
		if (m && UI.current) { MEDIA[isEdge(UI.current) ? "edge" : "node"] = m.dataset.media === "3d" ? "3d" : "photo"; renderDetails.keep = UI.current; renderDetails(); return; }
		if (ev.target.closest("#gm-play") && gmPlayer) { const on = gmPlayer.toggle(); ev.target.closest("#gm-play").textContent = on ? "Pause" : "Lire"; }
	});
	$("#d-close").addEventListener("click", closeDetails);
	$("#d-back").addEventListener("click", () => { if (UI.histIdx > 0) { UI.histIdx--; openDetails(UI.hist[UI.histIdx], { push: false }); } });
	$("#d-fwd").addEventListener("click", () => { if (UI.histIdx < UI.hist.length - 1) { UI.histIdx++; openDetails(UI.hist[UI.histIdx], { push: false }); } });
	$("#details-handle").addEventListener("click", () => $("#details").classList.toggle("expanded"));

	// lexique
	const body = $("#d-body");
	body.addEventListener("mouseover", ev => { const g = ev.target.closest(".gloss"); if (g && !tipPinned) glossTip(g); });
	body.addEventListener("mouseout", ev => { if (ev.target.closest(".gloss") && !tipPinned) hideTip(); });
	body.addEventListener("click", ev => { const g = ev.target.closest(".gloss"); if (g) { glossTip(g); tipPinned = true; ev.stopPropagation(); } });
	body.addEventListener("focusin", ev => { const g = ev.target.closest(".gloss"); if (g) glossTip(g); });
	body.addEventListener("focusout", ev => { if (ev.target.closest(".gloss")) hideTip(); });
	body.addEventListener("scroll", hideTip, { passive: true });

	// dialogues
	$$("dialog [data-close]").forEach(b => b.addEventListener("click", () => b.closest("dialog").close()));
	$("#entity-form").addEventListener("submit", saveEditor);
	$("#ent-body").addEventListener("click", ev => { const c = ev.target.closest("[data-pick]"); if (c) c.classList.toggle("on"); });
	$("#attrs-body").addEventListener("click", async ev => {
		const box = ev.target.closest(".attr-edit");
		if (!box) return;
		readAttrs();
		const a = attrDraft[+box.dataset.ai];
		if (ev.target.closest("[data-add-val]")) { a.values.push({ id: newValId(a.name + " valeur"), title: "Nouvelle étiquette", hue: Math.floor(Math.random() * 360), sat: 70, description: "" }); drawAttrs(); }
		else if (ev.target.closest("[data-del-val]")) { a.values.splice(+ev.target.closest(".val-edit").dataset.vi, 1); drawAttrs(); }
		else if (ev.target.closest("[data-del-attr]")) { $("#dlg-attrs").close(); const ok = await confirmBox("Supprimer l'attribut", `« ${a.name} » et ses étiquettes seront retirés de toutes les fiches (après « Enregistrer »).`, "Supprimer"); if (ok) attrDraft.splice(+box.dataset.ai, 1); drawAttrs(); $("#dlg-attrs").showModal(); }
	});
	$("#attr-add").addEventListener("click", () => { readAttrs(); attrDraft.push({ id: newValId("attribut"), name: "Nouvel attribut", scope: "edge", values: [] }); drawAttrs(); });
	$("#attrs-save").addEventListener("click", () => {
		readAttrs();
		DATA.attributes = attrDraft.map((a, i) => ({ ...a, position: i }));
		DATA = sanitize(DATA);
		$("#dlg-attrs").close();
		if (!colorOptions().some(o => o.id === UI.colorBy)) UI.colorBy = "none";
		commit();
		toast("Attributs enregistrés.");
	});
	// données
	if (IN_CLAUDE) $("#export-dl").classList.add("hidden");
	$("#export-copy").addEventListener("click", async () => { try { await navigator.clipboard.writeText($("#export-txt").value); toast("Copié."); } catch { $("#export-txt").select(); toast("Sélectionné : copie avec Ctrl+C."); } });
	$("#export-dl").addEventListener("click", () => {
		const blob = new Blob([JSON.stringify(DATA, null, 1)], { type: "application/json" });
		const a = document.createElement("a");
		a.href = URL.createObjectURL(blob);
		a.download = `rolldex-${new Date().toISOString().slice(0, 10)}.json`;
		document.body.appendChild(a); a.click(); a.remove();
		setTimeout(() => URL.revokeObjectURL(a.href), 2000);
	});
	$("#import-file").addEventListener("change", async ev => { const f = ev.target.files[0]; if (f) $("#import-txt").value = await f.text(); });
	$("#import-go").addEventListener("click", async () => {
		let raw;
		try { raw = JSON.parse($("#import-txt").value); } catch { toast("Ce n'est pas du JSON valide."); return; }
		const g = fillEnglish(sanitize(raw));
		if (!g.nodes.length) { toast("Aucune position trouvée dans ces données."); return; }
		$("#dlg-data").close();
		if (!await confirmBox("Importer", `Remplacer le graphe actuel par ${g.nodes.length} positions et ${g.edges.length} transitions ?`, "Remplacer")) return;
		DATA = g; closeDetails(); commit({ keepView: false }); toast("Données importées.");
	});
	$("#reset-data").addEventListener("click", async () => {
		$("#dlg-data").close();
		if (!await confirmBox("Données d'origine", "Toutes les modifications du graphe seront remplacées par les données de départ. Ton graphe personnel est conservé.", "Remplacer")) return;
		DATA = defaultData(); closeDetails(); commit({ keepView: false }); toast("Données d'origine rétablies.");
	});
	// disposition
	$("#layout-save").addEventListener("click", () => endLayout(true));
	$("#layout-cancel").addEventListener("click", () => endLayout(false));
	$("#layout-auto").addEventListener("click", autoLayout);

	document.addEventListener("keydown", ev => {
		if (ev.key !== "Escape" || $("dialog[open]")) return;
		if (!tip.classList.contains("hidden")) hideTip();
		else if ($("#filters").classList.contains("open")) openFilters(false);
		else if (UI.current) closeDetails();
		else if (PATH.open) openPath(false);
		else if (UI.trace) closeTrace();
	});

	// thème, taille
	const onTheme = () => { recolor(); renderFilterPanel(); if (UI.current) renderDetails(); applyFilters(); if (PAGES.includes(UI.view)) renderPage(); };
	new MutationObserver(onTheme).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
	matchMedia("(prefers-color-scheme: dark)").addEventListener("change", onTheme);
	SMALL.addEventListener("change", () => { openFilters(false); renderGraph(); });
	let rt = null;
	new ResizeObserver(() => { clearTimeout(rt); rt = setTimeout(() => cy && cy.resize(), 80); }).observe($("#graph"));
	// la souris quitte la carte pour un panneau posé dessus : Cytoscape ne le voit pas
	$("#graph").addEventListener("mouseleave", () => { if (cy) cy.elements(".hover").removeClass("hover"); if (UI.hover) { UI.hover = null; applyFocus(); } });
	if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => cy && cy.style(buildStyle()));
}

// ============================================================
// ENCHAÎNEMENTS À CONNAÎTRE, ATHLÈTES, MATRICE
// ============================================================
const CHAINS = window.ROLLDEX_CHAINS || [];
const ATHLETES = (window.ROLLDEX_ATHLETES && window.ROLLDEX_ATHLETES.list) || [];
const LEVELS = [null, { t: "Fondamental", p: "Fondamentaux", belt: 2 }, { t: "Intermédiaire", p: "Intermédiaires", belt: 3 }, { t: "Avancé", p: "Avancés", belt: 4 }];
const sysValue = id => { const a = DATA.attributes.find(x => x.id === "systeme"); return a ? a.values.find(v => v.id === id) || null : null; };
const sysColor = id => { const v = sysValue(id); return v ? valColors(v).line : theme().soft; };
const initials = name => name.split(/\s+/).map(w => w[0]).join("").slice(0, 2).toUpperCase();

// Une ligne de jeu : stations (positions) et segments (technique principale + variantes depuis la même station)
function walkPlan(plan) {
	if (!plan || !IDX.node.has(plan.start)) return null;
	const stations = [plan.start], segs = [];
	let cur = plan.start;
	for (const step of plan.steps) {
		const raw = step && typeof step === "object" && !Array.isArray(step) ? step.e : step;
		const ids = [].concat(raw).filter(id => IDX.edge.has(id) && IDX.edge.get(id).source === cur);
		if (!ids.length) break;
		const main = IDX.edge.get(ids[0]);
		segs.push({ main, alts: ids.slice(1).map(id => IDX.edge.get(id)), note: (step && step.note) || "" });
		if (main.source === main.target) { stations.push(null); break; }
		cur = main.target; stations.push(cur);
	}
	return { stations, segs };
}
function metroHTML(plan, color) {
	const w = walkPlan(plan);
	if (!w) return "";
	const mine = new Set(USER.mine);
	const tech = (e, cls) => `<button type="button" class="tech ${cls}${e.source === e.target ? " sub" : ""}${mine.has(e.id) ? " mine" : ""}" data-open="${esc(e.id)}"${e.source !== e.target && cls === "alt" ? ` title="vers ${esc(nm(IDX.node.get(e.target)))}"` : ""}>${esc(nm(e))}</button>`;
	let h = `<ol class="metro" style="--line:${color}">`;
	w.stations.forEach((st, i) => {
		h += st === null ? `<li class="st end"><span class="stn">Soumission</span></li>` : `<li class="st"><button type="button" class="stn" data-open="${esc(st)}">${esc(nm(IDX.node.get(st)))}</button></li>`;
		const sg = w.segs[i];
		if (sg) h += `<li class="hop">${tech(sg.main, "main")}${sg.note ? `<span class="note">${esc(sg.note)}</span>` : ""}${sg.alts.length ? `<span class="alts"><span>ou</span>${sg.alts.map(e => tech(e, "alt")).join("")}</span>` : ""}</li>`;
	});
	return h + `</ol>`;
}
function planTrace(plan) {
	const w = walkPlan(plan);
	if (!w) return null;
	const nodes = new Set(w.stations.filter(Boolean)), edges = [];
	w.segs.forEach(sg => [sg.main, ...sg.alts].forEach(e => { edges.push(e.id); nodes.add(e.source); nodes.add(e.target); }));
	return { nodes: [...nodes], edges };
}
function showTrace(label, plan) {
	const t = planTrace(plan);
	if (!t) return;
	if (PATH.open) openPath(false);
	if (UI.current) closeDetails();
	UI.trace = { label, ...t };
	$("#trace-label").textContent = label;
	$("#trace-bar").classList.remove("hidden");
	if (UI.view !== "graph") setView("graph");
	applyFocus();
	if (cy) { let c = cy.collection(); t.nodes.concat(t.edges).forEach(id => { c = c.union(cy.$id(id)); }); if (c.length) setTimeout(() => fitTo(c), 60); }
}
function closeTrace() { UI.trace = null; $("#trace-bar").classList.add("hidden"); applyFocus(); }

function chainHTML(c) {
	const L = LEVELS[c.level] || LEVELS[1], sv = sysValue(c.sys), col = sysColor(c.sys);
	const users = ATHLETES.filter(a => a.chains.includes(c.id));
	return `<article class="chain" id="chain-${esc(c.id)}" style="--line:${col}">
		<div class="chain-meta">${stars(L.belt)}<span>${L.t}</span>${sv && c.sys !== "sys_fond" ? `<span class="sys">${esc(sv.title)}</span>` : ""}</div>
		<h2>${esc(c.title)}</h2><p class="idea">${esc(c.idea)}</p>
		${metroHTML(c, col)}
		<div class="chain-foot"><button type="button" class="btn small" data-act="trace-chain" data-chain="${esc(c.id)}"><svg class="i"><use href="#i-graph"/></svg>Voir sur la carte</button>${users.length ? `<span class="users">Dans le jeu de ${users.map(a => `<button type="button" class="linkish" data-act="go-athlete" data-athlete="${esc(a.id)}">${esc(a.name)}</button>`).join(", ")}</span>` : ""}</div>
	</article>`;
}
function renderChains() {
	const lv = UI.chainLevel, list = CHAINS.filter(c => !lv || c.level === lv);
	const chip = (v, t, n) => `<button type="button" class="chip" data-level="${v}" aria-pressed="${lv === v}">${t}<small>${n}</small></button>`;
	$("#page-view").innerHTML = `<div class="page chains-page">
		<header class="page-head"><h1>Enchaînements à connaître</h1>
		<p class="lede">Les lignes de jeu qui reviennent sans cesse, de la garde fermée aux leg locks. Chaque station est une position, chaque segment une technique ; les variantes partent de la même station, selon la réaction de l'adversaire.</p>
		<div class="chips" role="group" aria-label="Niveau">${chip(0, "Tous", CHAINS.length)}${[1, 2, 3].map(l => chip(l, LEVELS[l].p, CHAINS.filter(c => c.level === l).length)).join("")}</div></header>
		<div class="chain-grid">${list.map(chainHTML).join("")}</div></div>`;
}

function athleteHTML(a) {
	const col = sysColor(a.sys), fin = a.finishes || { items: [] };
	const max = Math.max(1, ...fin.items.map(i => i[1]));
	const bars = fin.items.map(([label, n, eid]) => {
		const share = fin.total ? Math.round(n / fin.total * 100) : null;
		const lab = eid && IDX.edge.has(eid) ? `<button type="button" class="linkish" data-open="${esc(eid)}">${esc(label)}</button>` : `<span>${esc(label)}</span>`;
		return `<li>${lab}<span class="bar" aria-hidden="true"><span style="width:${(n / max * 100).toFixed(1)}%"></span></span><span class="v">${n}${share !== null ? `<small>${share} %</small>` : ""}</span></li>`;
	}).join("");
	const sig = a.signature.filter(id => IDX.edge.has(id)).map(id => `<button type="button" class="chip" data-open="${esc(id)}">${esc(nm(IDX.edge.get(id)))}</button>`).join("");
	const chains = a.chains.map(id => CHAINS.find(c => c.id === id)).filter(Boolean);
	return `<div class="ath-head" style="--line:${col}"><span class="mono big" aria-hidden="true">${initials(a.name)}</span><div>
			<h2>${esc(a.name)}</h2>${a.nick ? `<p class="nick">${esc(a.nick)}</p>` : ""}
			<p class="ath-sub"><span>${esc(a.division)}</span><span>${esc(a.team)}</span></p>
			<div class="tags">${a.tags.map(t => `<span class="tag">${esc(t)}</span>`).join("")}</div></div></div>
		<div class="ath-grid">
			<div class="ath-main"><h3>Gameplan</h3><p class="gp">${esc(a.gameplan)}</p>
				${a.facts && a.facts.length ? `<ul class="facts">${a.facts.map(f => `<li>${esc(f)}</li>`).join("")}</ul>` : ""}
				<h3>Plan type</h3>${metroHTML(a.plan, col)}
				<button type="button" class="btn small" data-act="trace-athlete" data-athlete="${esc(a.id)}"><svg class="i"><use href="#i-graph"/></svg>Voir son plan sur la carte</button></div>
			<div class="ath-side">${fin.items.length ? `<h3>Finitions favorites</h3><ol class="fin" style="--line:${col}">${bars}</ol><p class="hint">Source : ${esc(fin.source)}${fin.total ? `, sur ${fin.total} victoires par soumission` : ""}.${fin.note ? " " + esc(fin.note) : ""}</p>` : ""}
				<h3>Techniques signature</h3><div class="chips">${sig}</div>
				${chains.length ? `<h3>Enchaînements liés</h3><div class="chips">${chains.map(c => `<button type="button" class="chip" data-act="go-chain" data-chain="${esc(c.id)}">${esc(c.title)}</button>`).join("")}</div>` : ""}
				<h3>Sources</h3><ul class="srcs">${a.sources.map(([t, u]) => `<li><a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(t)}</a></li>`).join("")}</ul></div>
		</div>`;
}
function renderAthletes() {
	if (!ATHLETES.length) { $("#page-view").innerHTML = ""; return; }
	const cur = ATHLETES.find(a => a.id === UI.athlete) || ATHLETES[0];
	UI.athlete = cur.id;
	$("#page-view").innerHTML = `<div class="page athletes-page">
		<header class="page-head"><h1>Gameplans d'athlètes</h1>
		<p class="lede">Comment jouent les meilleurs en no-gi : leur plan type tracé sur la carte, leurs finitions favorites et les techniques qui reviennent. Chiffres relevés en ${esc(window.ROLLDEX_ATHLETES.checked || "")} ; les palmarès évoluent et certains relevés sont partiels.</p></header>
		<div class="roster-wrap"><nav class="roster" aria-label="Athlètes">${ATHLETES.map(a => `<button type="button" class="ath" data-act="go-athlete" data-athlete="${esc(a.id)}" aria-current="${a.id === cur.id}" style="--line:${sysColor(a.sys)}"><span class="mono" aria-hidden="true">${initials(a.name)}</span><span><b>${esc(a.name)}</b><small>${esc(a.tags.join(", "))}</small></span></button>`).join("")}</nav>
		<section class="ath-detail" aria-label="${esc(cur.name)}">${athleteHTML(cur)}</section></div></div>`;
}

// Matrice : nombre d'étapes minimal d'une position à une autre (parcours en largeur)
function matrixData(withOpp) {
	const edges = displayedEdges().filter(e => e.source !== e.target && (withOpp || !isOpp(e)));
	const used = new Set(); edges.forEach(e => { used.add(e.source); used.add(e.target); });
	const nodes = DATA.nodes.filter(n => used.has(n.id)).sort((a, b) => famOrder(a) - famOrder(b) || domScore(b) - domScore(a) || collator.compare(nm(a), nm(b)));
	const adj = new Map();
	edges.forEach(e => push(adj, e.source, e));
	adj.forEach(l => l.sort((a, b) => isOpp(a) - isOpp(b)));
	const D = new Map(), P = new Map();
	nodes.forEach(s => {
		const dist = new Map([[s.id, 0]]), prev = new Map(), q = [s.id];
		for (let i = 0; i < q.length; i++) for (const e of adj.get(q[i]) || []) if (!dist.has(e.target)) { dist.set(e.target, dist.get(q[i]) + 1); prev.set(e.target, e); q.push(e.target); }
		D.set(s.id, dist); P.set(s.id, prev);
	});
	return { nodes, D, P };
}
function matrixPath(M, from, to) {
	const prev = M.P.get(from), out = [];
	if (!prev) return out;
	for (let cur = to; cur !== from; ) { const e = prev.get(cur); if (!e) return []; out.unshift(e); cur = e.source; }
	return out;
}
let MX = null;
function renderMatrix() {
	const M = MX = matrixData(UI.matrixOpp), ns = M.nodes, N = ns.length;
	let max = 1, sum = 0, pairs = 0, reach = 0;
	const ecc = new Map();
	ns.forEach(a => { let m = 0; ns.forEach(b => { if (a === b) return; pairs++; const d = M.D.get(a.id).get(b.id); if (d !== undefined) { reach++; sum += d; max = Math.max(max, d); m = Math.max(m, d); } else m = Infinity; }); ecc.set(a.id, m); });
	const T = theme(), dark = isDark(), base = dark ? "#9cc8f6" : "#0f4a96";
	const tOf = d => (d - 1) / Math.max(1, max - 1) * .86;
	const bg = d => mix(base, T.surface, tOf(d)), fg = d => tOf(d) < .42 ? (dark ? "#0e1114" : "#ffffff") : T.ink;
	const all = reach === pairs, avg = reach ? (sum / reach).toFixed(1).replace(".", ",") : "0";
	const hubs = all ? ns.slice().sort((a, b) => ecc.get(a.id) - ecc.get(b.id) || collator.compare(nm(a), nm(b))).slice(0, 3) : [];
	const summary = all
		? `Chaque position mène à chacune des ${N - 1} autres, en <b>${max} étapes au plus</b> et ${avg} en moyenne. Les meilleurs carrefours : ${hubs.map(n => `<button type="button" class="linkish" data-open="${esc(n.id)}">${esc(nm(n))}</button> (tout est à ${ecc.get(n.id)} étapes au plus)`).join(", ")}.`
		: `Avec tes seules actions, ${Math.round(reach / pairs * 100)} % des enchaînements entre deux positions existent. Les positions subies (dessous, dos pris…) ne s'atteignent que si l'adversaire agit : coche la case pour l'inclure.`;
	const sw = n => { const v = nodeColorValue(n), c = v ? valColors(v) : null; return `<span class="sw" style="--sw:${c ? c.fill : "transparent"};--sw-b:${c ? c.stroke : "var(--ink-soft)"}"></span>`; };
	const cell = (a, b, i, j) => {
		if (a === b) return `<td class="self"></td>`;
		const d = M.D.get(a.id).get(b.id);
		return d === undefined ? `<td class="none" data-r="${i}" data-c="${j}" aria-label="aucun enchaînement"></td>` : `<td data-r="${i}" data-c="${j}" style="--c:${bg(d)};--k:${fg(d)}">${d}</td>`;
	};
	const ramp = Array.from({ length: max }, (_, k) => k + 1).map(d => `<span style="--c:${bg(d)};--k:${fg(d)}">${d}</span>`).join("");
	$("#page-view").innerHTML = `<div class="page matrix-page">
		<header class="page-head"><h1>Matrice des enchaînements</h1>
		<p class="lede">Pour chaque paire de positions, le nombre minimal de techniques pour aller de la ligne à la colonne. Survole une case pour lire l'enchaînement, clique pour le tracer sur la carte.</p>
		<div class="mx-controls"><label class="check"><input type="checkbox" id="mx-opp" ${UI.matrixOpp ? "checked" : ""}>Compter ce que fait l'adversaire<small>passages, sweeps et prises de dos subis</small></label>
		<div class="mx-ramp" aria-label="Nombre d'étapes"><span class="k">étapes</span>${ramp}<span class="none-key">aucun</span></div></div>
		<p class="mx-sum">${summary}</p></header>
		<div class="mx-wrap"><table class="matrix"><thead><tr><th class="corner" scope="col"><span>de la ligne vers la colonne</span></th>${ns.map((n, j) => `<th scope="col" data-c="${j}"><span>${esc(nm(n))}</span></th>`).join("")}</tr></thead>
		<tbody>${ns.map((a, i) => `<tr><th scope="row" data-r="${i}">${sw(a)}<span>${esc(nm(a))}</span></th>${ns.map((b, j) => cell(a, b, i, j)).join("")}</tr>`).join("")}</tbody></table></div></div>`;
}
function matrixHover(td) {
	const box = $("#page-view");
	box.querySelectorAll(".hl").forEach(x => x.classList.remove("hl"));
	if (!td || !MX) { hideTip(); return; }
	const i = +td.dataset.r, j = +td.dataset.c, a = MX.nodes[i], b = MX.nodes[j];
	box.querySelectorAll(`th[data-r="${i}"], th[data-c="${j}"]`).forEach(x => x.classList.add("hl"));
	const p = matrixPath(MX, a.id, b.id);
	showTip(`<b>${esc(nm(a))} vers ${esc(nm(b))}</b>${p.length ? `<ol class="tip-steps">${p.map(e => `<li${isOpp(e) ? ' class="opp"' : ""}>${esc(nm(e))}${isOpp(e) ? " <small>son action</small>" : ""}</li>`).join("")}</ol>` : "Aucun enchaînement avec ces transitions."}`, td);
}
function matrixOpen(td) {
	if (!MX || !td || td.dataset.r === undefined) return;
	const a = MX.nodes[+td.dataset.r], b = MX.nodes[+td.dataset.c];
	hideTip();
	PATH.from = a.id; PATH.to = b.id; PATH.by = "steps"; PATH.opp = UI.matrixOpp;
	$("#path-by").value = "steps"; $("#path-opp").checked = PATH.opp;
	setView("graph");
	if (!PATH.open) openPath(true); else { pkFrom.sync(); pkTo.sync(); computePath(); }
}
function renderPage() {
	if (UI.view === "chains") renderChains();
	else if (UI.view === "athletes") renderAthletes();
	else if (UI.view === "matrix") renderMatrix();
}
function goChain(id) {
	UI.chainLevel = 0;
	setView("chains");
	const el = document.getElementById("chain-" + id);
	if (el) { el.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); el.classList.add("flash"); setTimeout(() => el.classList.remove("flash"), 1600); }
}
function goAthlete(id) {
	UI.athlete = id;
	if (UI.view !== "athletes") setView("athletes"); else renderAthletes();
	if (SMALL.matches) { const d = $(".ath-detail"); if (d) d.scrollIntoView({ block: "start" }); }
}
// Fiche : enchaînements et athlètes liés
function crossLinksHTML(id, edge) {
	const inChain = CHAINS.filter(c => { const w = walkPlan(c); return w && (edge ? w.segs.some(sg => sg.main.id === id || sg.alts.some(e => e.id === id)) : w.stations.includes(id)); });
	const ath = edge ? ATHLETES.filter(a => a.signature.includes(id)) : [];
	let h = "";
	if (inChain.length) h += `<h4>Dans les enchaînements à connaître</h4><div class="chips">${inChain.map(c => `<button type="button" class="chip" data-act="go-chain" data-chain="${esc(c.id)}">${esc(c.title)}</button>`).join("")}</div>`;
	if (ath.length) h += `<h4>Dans le jeu de</h4><div class="chips">${ath.map(a => `<button type="button" class="chip" data-act="go-athlete" data-athlete="${esc(a.id)}">${esc(a.name)}</button>`).join("")}</div>`;
	return h;
}

// ============================================================
// DÉMARRAGE
// ============================================================
window.rolldex = { get cy() { return cy; }, get data() { return DATA; } };
reindex();
bind();
renderFilterPanel();
renderDisplayMenu();
$$("#mode-switch button").forEach(b => b.setAttribute("aria-pressed", b.dataset.mode === UI.mode));
if (typeof window.cytoscape !== "function") {
	UI.view = "list";
	$("#view-switch").classList.add("hidden"); $("#fit").classList.add("hidden");
	setTimeout(() => toast("La carte n'a pas pu se charger : affichage en liste.", 5000), 300);
}
setView(UI.view);
renderGraph();
storageNote();
initStorage();
})();
