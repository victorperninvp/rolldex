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
const K_GRAPH = "rolldex.graph.v1", K_USER = "rolldex.user.v1", K_UI = "rolldex.ui.v2";
const SMALL = matchMedia("(max-width: 820px)");
const HOVER = matchMedia("(hover: hover) and (pointer: fine)");
const collator = new Intl.Collator("fr", { sensitivity: "base", numeric: true });
const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const slug = s => norm(s).replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40) || "item";
const push = (map, k, v) => { if (!map.has(k)) map.set(k, []); map.get(k).push(v); };
const IN_CLAUDE = !!(window.claude && typeof window.claude.use === "function");
const LEARN = { id: "learn", name: "Mes étiquettes", scope: "edge", user: true, position: 99, values: [
	{ id: "l_todo", title: "À apprendre", hue: 0, sat: 75, description: "Je veux la travailler." },
	{ id: "l_more", title: "À utiliser plus souvent", hue: 30, sat: 85, description: "Je la connais, mais je ne la place pas assez." },
	{ id: "l_done", title: "Appris", hue: 142, sat: 60, description: "Elle fait partie de mon jeu." }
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
			values.push({ id: v.id, title: str(v.title, 100) || v.id, hue: int(v.hue, 0, 359, 210), sat: int(v.sat, 0, 100, 70), description: str(v.description, 2000) });
		});
		out.attributes.push({ id: a.id, name: str(a.name, 100) || a.id, scope, position: out.attributes.length, values });
	});
	const okFor = (type, vid) => { const sc = valScope.get(vid); return sc === "global" || sc === type; };
	const ids = new Set(seen);
	(Array.isArray(raw.nodes) ? raw.nodes : []).forEach(n => {
		if (!n || !idOk(n.id) || ids.has(n.id)) return;
		ids.add(n.id);
		const p = n.pos && Number.isFinite(+n.pos.x) && Number.isFinite(+n.pos.y) ? { x: Math.round(+n.pos.x), y: Math.round(+n.pos.y) } : null;
		out.nodes.push({ id: n.id, title: str(n.title, 120) || n.id, description: str(n.description, 8000), video: httpsOnly(n.video),
			attrs: [...new Set((Array.isArray(n.attrs) ? n.attrs : []).filter(v => okFor("node", v)))], pos: p });
	});
	const nodeIds = new Set(out.nodes.map(n => n.id));
	(Array.isArray(raw.edges) ? raw.edges : []).forEach(e => {
		if (!e || !idOk(e.id) || ids.has(e.id) || !nodeIds.has(e.source) || !nodeIds.has(e.target)) return;
		ids.add(e.id);
		const d = Number.isFinite(+e.difficulty) && +e.difficulty >= 1 ? int(e.difficulty, 1, 5, null) : null;
		out.edges.push({ id: e.id, title: str(e.title, 120) || e.id, source: e.source, target: e.target, difficulty: d,
			description: str(e.description, 8000), video: httpsOnly(e.video),
			attrs: [...new Set((Array.isArray(e.attrs) ? e.attrs : []).filter(v => okFor("edge", v)))] });
	});
	(Array.isArray(raw.definitions) ? raw.definitions : []).forEach(d => {
		const word = str(d && d.word, 60).trim();
		if (!word || !str(d.definition, 1).length) return;
		out.definitions.push({ word, synonyms: (Array.isArray(d.synonyms) ? d.synonyms : []).map(s => str(s, 60).trim()).filter(Boolean).slice(0, 10), definition: str(d.definition, 1000) });
	});
	return out;
}
const defaultData = () => sanitize(window.ROLLDEX_DEFAULT);
function cleanUser(u) {
	u = u && typeof u === "object" ? u : {};
	const labels = {};
	if (u.labels && typeof u.labels === "object") for (const [k, v] of Object.entries(u.labels)) if (idOk(k) && Array.isArray(v)) labels[k] = v.filter(x => LEARN.values.some(l => l.id === x));
	return { mine: Array.isArray(u.mine) ? [...new Set(u.mine.filter(idOk))] : [], labels };
}

// ============================================================
// ÉTAT
// ============================================================
let DATA = sanitize(LS.get(K_GRAPH) || window.ROLLDEX_DEFAULT);
let USER = cleanUser(LS.get(K_USER));
const uiSaved = LS.get(K_UI) || {};
const UI = {
	view: uiSaved.view || (SMALL.matches ? "list" : "graph"),
	mode: ["full", "mine", "todo"].includes(uiSaved.mode) ? uiSaved.mode : "full",
	colorBy: uiSaved.colorBy || "type",
	layout: ["zones", "flux", "force"].includes(uiSaved.layout) ? uiSaved.layout : "zones",
	fluxRoot: idOk(uiSaved.fluxRoot) ? uiSaved.fluxRoot : "debout",
	zones: uiSaved.zones !== false, loops: uiSaved.loops !== false, sizeByDeg: uiSaved.sizeByDeg !== false,
	editing: false, layoutEditing: false, hist: [], histIdx: -1, current: null, hover: null
};
const F = { type: "edge", text: "", scope: "both", sources: [], targets: [], diffs: [], include: new Set(), exclude: new Set() };
const PATH = { open: false, from: null, to: null, by: "steps", result: null };
const STORE = { mode: "pending", canEdit: false, admin: false, editable: true, rev: 0,
	sharedRef: null, userRef: null, lastJSON: "", writing: false, pending: false, uWriting: false, uPending: false, pendingRemote: null };
let cy = null;
let IDX = {};

function saveUI() { LS.set(K_UI, { view: UI.view, mode: UI.mode, colorBy: UI.colorBy, layout: UI.layout, fluxRoot: UI.fluxRoot, zones: UI.zones, loops: UI.loops, sizeByDeg: UI.sizeByDeg }); }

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
const hsl = (h, s, l) => `hsl(${h}, ${s}%, ${l}%)`;
function valColors(v) {
	const dark = isDark(), s = v.sat ?? 70;
	return {
		line: dark ? hsl(v.hue, s, 62) : hsl(v.hue, Math.min(100, s + 5), 40),
		fill: dark ? hsl(v.hue, Math.round(s * .45), 23) : hsl(v.hue, Math.round(s * .7), 89),
		stroke: dark ? hsl(v.hue, s, 58) : hsl(v.hue, s, 42),
		zone: dark ? hsl(v.hue, Math.round(s * .35), 13) : hsl(v.hue, Math.round(s * .55), 93),
		zoneInk: dark ? hsl(v.hue, Math.round(s * .7), 66) : hsl(v.hue, Math.round(s * .8), 36),
		pillBg: dark ? hsl(v.hue, Math.round(s * .5), 20) : hsl(v.hue, Math.round(s * .8), 92),
		pillInk: dark ? hsl(v.hue, Math.min(100, s + 10), 80) : hsl(v.hue, Math.min(100, s + 10), 26)
	};
}
const DIFF_HUES = [142, 95, 48, 25, 0];
const diffValue = d => d ? { hue: DIFF_HUES[d - 1], sat: 75, title: "★".repeat(d), d } : null;
function pillStyle(v) { const c = valColors(v); return `--pill-bg:${c.pillBg};--pill-ink:${c.pillInk};--pill-b:${c.stroke}`; }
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
const stars = d => d ? `<span class="stars" aria-label="Difficulté ${d} sur 5">${"★".repeat(d)}<span class="off">${"★".repeat(5 - d)}</span></span>` : "";

// ============================================================
// GRAPHE : contenu, dispositions
// ============================================================
function metrics() {
	return SMALL.matches ? { node: 86, label: 13, edgeLabel: 12, wrap: 120, edge: 2.4, zone: 22 } : { node: 100, label: 15, edgeLabel: 13, wrap: 140, edge: 2.6, zone: 26 };
}
const activeLayout = () => UI.layoutEditing ? "zones" : UI.layout;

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
	cols.forEach(c => { if (!c) return; c.sort((a, b) => famOrder(IDX.node.get(a)) - famOrder(IDX.node.get(b)) || collator.compare(IDX.node.get(a).title, IDX.node.get(b).title)); setOrder(c); });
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
	const X = 290, Y = 140;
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
	const neutral = cssColor("--ink-soft"), M = metrics();
	const edges = displayedEdges(), nodes = displayedNodes(edges);
	const deg = degreeMap(edges), maxDeg = Math.max(1, ...deg.values());
	const mode = activeLayout();
	let pos, labels = [], back = new Set(), unreach = new Set();
	if (mode === "flux") { const f = fluxLayout(nodes, edges, UI.fluxRoot); pos = f.pos; labels = f.labels; back = f.back; unreach = f.unreach; }
	else pos = presetPositions(nodes);
	const els = [];
	const zonesOn = mode === "zones" && UI.zones && IDX.famAttr;
	if (zonesOn) IDX.famAttr.values.forEach(v => {
		if (!nodes.some(n => nodeColorValue(n) === v)) return;
		const c = valColors(v);
		els.push({ group: "nodes", data: { id: "zone:" + v.id, label: v.title, fill: c.zone, stroke: c.stroke, ink: c.zoneInk }, classes: "zone", selectable: false, grabbable: false });
	});
	nodes.forEach(n => {
		const v = nodeColorValue(n), c = v ? valColors(v) : { fill: cssColor("--surface-3"), stroke: neutral };
		const size = UI.sizeByDeg ? Math.round(M.node * (.8 + .45 * Math.sqrt((deg.get(n.id) || 0) / maxDeg))) : M.node;
		const data = { id: n.id, label: n.title, fill: c.fill, stroke: c.stroke, size, tw: size - 12 };
		if (zonesOn && v) data.parent = "zone:" + v.id;
		els.push({ group: "nodes", data, position: { ...pos.get(n.id) }, classes: unreach.has(n.id) ? "ent unreach" : "ent" });
	});
	labels.forEach(l => els.push({ group: "nodes", data: { id: l.id, label: l.label }, position: l.position, classes: "lvl", selectable: false, grabbable: false }));
	edges.forEach(e => {
		if (!UI.loops && e.source === e.target) return;
		const v = edgeColorValue(e);
		els.push({ group: "edges", data: { id: e.id, source: e.source, target: e.target, label: e.title, color: v ? valColors(v).line : neutral }, classes: [back.has(e.id) ? "back" : "", unreach.has(e.source) ? "unreach" : ""].join(" ").trim() });
	});
	return els;
}

function buildStyle() {
	const M = metrics(), ink = cssColor("--ink"), soft = cssColor("--ink-soft"), bg = cssColor("--surface"), accent = "#e0362c";
	const font = "Barlow, system-ui, sans-serif";
	return [
		{ selector: "node.ent", style: {
			width: "data(size)", height: "data(size)", "background-color": "data(fill)", "border-color": "data(stroke)", "border-width": 2.5,
			label: "data(label)", color: ink, "font-family": font, "font-size": M.label, "font-weight": 700,
			"text-valign": "center", "text-halign": "center", "text-wrap": "wrap", "text-max-width": "data(tw)",
			"text-events": "yes", "overlay-opacity": 0, "transition-property": "opacity", "transition-duration": "0.15s" } },
		{ selector: "node.zone", style: {
			shape: "round-rectangle", "background-color": "data(fill)", "background-opacity": isDark() ? .75 : .8,
			"border-width": 1.5, "border-style": "dashed", "border-color": "data(stroke)", "border-opacity": .45,
			padding: 26, "corner-radius": 18,
			label: "data(label)", color: "data(ink)", "font-family": "Barlow Condensed, Barlow, system-ui, sans-serif", "font-size": M.zone, "font-weight": 700,
			"text-valign": "top", "text-halign": "center", "text-margin-y": -4, "min-zoomed-font-size": 0,
			events: "no", "overlay-opacity": 0 } },
		{ selector: "node.lvl", style: {
			width: 1, height: 1, "background-opacity": 0, "border-width": 0, label: "data(label)", color: soft,
			"font-family": "Barlow Condensed, Barlow, system-ui, sans-serif", "font-size": M.zone - 4, "font-weight": 700, events: "no" } },
		{ selector: "edge", style: {
			width: M.edge, "line-color": "data(color)", "target-arrow-color": "data(color)", "target-arrow-shape": "triangle",
			"arrow-scale": 1.15, "curve-style": "bezier", "control-point-step-size": 44, opacity: .85,
			label: "data(label)", color: ink, "font-family": font, "font-size": M.edgeLabel, "font-weight": 600,
			"text-wrap": "wrap", "text-max-width": M.wrap, "text-background-color": bg, "text-background-opacity": .92,
			"text-background-padding": 3, "text-background-shape": "roundrectangle", "text-events": "yes", "overlay-opacity": 0, "min-zoomed-font-size": 10 } },
		{ selector: "edge:loop", style: { "control-point-step-size": 58, "loop-sweep": "-34deg", "text-rotation": "none" } },
		{ selector: "edge.back", style: { opacity: .3, "line-style": "dashed", "line-dash-pattern": [6, 5] } },
		{ selector: ".unreach", style: { opacity: .32 } },
		{ selector: ".hidden", style: { display: "none" } },
		{ selector: ".faded", style: { opacity: .16 } },
		// voisinage mis en avant
		{ selector: ".dim", style: { opacity: .08, "text-opacity": .5 } },
		{ selector: "node.ent.dim", style: { opacity: .2 } },
		{ selector: "edge.out", style: { opacity: 1, width: M.edge * 1.6, "min-zoomed-font-size": 0, "z-index": 800 } },
		{ selector: "edge.in", style: { opacity: .95, width: M.edge * 1.3, "line-style": "dashed", "line-dash-pattern": [7, 5], "min-zoomed-font-size": 0, "z-index": 700 } },
		{ selector: "node.focus", style: { "border-width": 5, "border-color": accent } },
		{ selector: "edge.onpath", style: { opacity: 1, width: M.edge * 2.4, "min-zoomed-font-size": 0, "z-index": 900, "line-style": "solid" } },
		{ selector: "node.onpath", style: { "border-width": 5, "border-color": accent } },
		{ selector: "node.hover", style: { "border-width": 4.5 } },
		{ selector: "edge.hover", style: { "min-zoomed-font-size": 0, width: M.edge * 1.9, opacity: 1, "z-index": 950, color: "#fff", "text-background-color": accent, "text-background-opacity": 1 } },
		{ selector: "node.ent:selected", style: { "border-width": 5, "border-color": accent } },
		{ selector: "edge:selected", style: { "min-zoomed-font-size": 0, opacity: 1, width: M.edge * 2.4, "line-color": accent, "target-arrow-color": accent, "z-index": 999, color: "#fff", "text-background-color": accent, "text-background-opacity": 1 } },
		{ selector: "node.grab", style: { "border-style": "dashed" } }
	];
}

function renderGraph({ keepView = false } = {}) {
	if (typeof window.cytoscape !== "function") { cy = null; applyFilters(); return; }
	let view = null;
	if (cy && keepView) view = { pan: { ...cy.pan() }, zoom: cy.zoom() };
	if (cy) cy.destroy();
	UI.hover = null;
	cy = cytoscape({
		container: $("#graph"), elements: elementData(), style: buildStyle(),
		layout: { name: "preset", fit: false }, minZoom: .1, maxZoom: 2.5,
		autoungrabify: !UI.layoutEditing, boxSelectionEnabled: false, selectionType: "single"
	});
	if (activeLayout() === "force") runForce();
	spreadLoops(); orientLabels();
	cy.on("tap", "node.ent, edge", ev => { if (!UI.layoutEditing) openDetails(ev.target.id()); });
	cy.on("tap", ev => { if (ev.target === cy && !UI.layoutEditing) closeDetails(); });
	cy.on("tapstart", () => closeDisplay());
	cy.on("dbltap", "node.ent", ev => { if (!UI.layoutEditing) fitTo(ev.target.closedNeighborhood()); });
	cy.on("mouseover", "node.ent", ev => {
		ev.target.addClass("hover");
		$("#graph").style.cursor = UI.layoutEditing ? "grab" : "pointer";
		if (HOVER.matches && !UI.layoutEditing) { UI.hover = ev.target.id(); applyFocus(); }
	});
	cy.on("mouseout", "node.ent", ev => { ev.target.removeClass("hover"); $("#graph").style.cursor = ""; if (UI.hover) { UI.hover = null; applyFocus(); } });
	cy.on("mouseover", "edge", ev => { ev.target.addClass("hover"); $("#graph").style.cursor = UI.layoutEditing ? "" : "pointer"; });
	cy.on("mouseout", "edge", ev => { ev.target.removeClass("hover"); $("#graph").style.cursor = ""; });
	cy.on("dragfree", "node.ent", () => { spreadLoops(); orientLabels(); });
	cy.on("drag", "node.ent", ev => orientLabels(ev.target.connectedEdges()));
	applyFilters();
	if (UI.current && cy.$id(UI.current).length) cy.$id(UI.current).select();
	applyFocus();
	if (view) { cy.zoom(view.zoom); cy.pan(view.pan); } else fit();
}
function runForce() {
	const M = metrics();
	cy.layout({ name: "cose", animate: false, randomize: false, fit: false, idealEdgeLength: () => M.node * 2.3, nodeRepulsion: () => 300000,
		nodeOverlap: M.node, edgeElasticity: () => 100, gravity: 45, numIter: 1500, componentSpacing: M.node * 2 }).run();
}
const realNodes = () => cy.nodes(".ent");

// Couleurs seules (catégorie, thème, étiquette) : pas de redessin complet
function recolor() {
	if (!cy) return;
	const neutral = cssColor("--ink-soft");
	cy.batch(() => {
		realNodes().forEach(nd => { const n = IDX.node.get(nd.id()); if (!n) return; const v = nodeColorValue(n), c = v ? valColors(v) : { fill: cssColor("--surface-3"), stroke: neutral }; nd.data({ fill: c.fill, stroke: c.stroke }); });
		cy.nodes(".zone").forEach(z => { const m = IDX.val.get(z.id().slice(5)); if (!m) return; const c = valColors(m.value); z.data({ fill: c.zone, stroke: c.stroke, ink: c.zoneInk }); });
		cy.edges().forEach(ed => { const e = IDX.edge.get(ed.id()); if (!e) return; const v = edgeColorValue(e); ed.data("color", v ? valColors(v).line : neutral); });
	});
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
		const base = (dx || dy) ? Math.atan2(-dx, dy) * 180 / Math.PI : 0;
		const k = list.length, spread = Math.min(52, 210 / Math.max(k, 1));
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
		cy.elements().removeClass("dim out in focus onpath");
		let keep = null;
		const hov = UI.hover ? cy.$id(UI.hover) : null;
		if (hov && hov.length) keep = markNeighborhood(hov);
		else if (PATH.open && PATH.result && PATH.result.nodes.length) {
			keep = cy.collection();
			PATH.result.nodes.forEach(id => { keep = keep.union(cy.$id(id)); });
			PATH.result.edges.forEach(id => { keep = keep.union(cy.$id(id)); });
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
		const outs = el.outgoers("edge"), ins = el.incomers("edge").not(outs);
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
		const t = norm(x.title), d = norm(x.description);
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
	const edges = displayedEdges(), nodes = displayedNodes(edges);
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
		});
		spreadLoops();
	}
	renderList(vis);
	renderLegend();
	syncEmpty(vis);
	const n = filterCount(), b = $("#filter-badge");
	b.textContent = n; b.classList.toggle("hidden", !n);
	const ne = vis.shownE.size, nn = [...vis.shownN].filter(id => !vis.faded.has(id)).length;
	$("#filter-summary").textContent = F.type === "node" ? `${vis.mNodes.size} position${vis.mNodes.size > 1 ? "s" : ""}` : `${ne} transition${ne > 1 ? "s" : ""} · ${nn} position${nn > 1 ? "s" : ""}`;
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
	$("#fdiff").innerHTML = [1, 2, 3, 4, 5].map(d => `<button type="button" class="chip" data-diff="${d}"><span class="stars">${"★".repeat(d)}</span></button>`).join("") + `<button type="button" class="chip" data-diff="none">Non notée</button>`;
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
		$(`#ep-${side} .chips`).innerHTML = list.map(id => `<button type="button" class="chip" data-state="in" data-rm="${esc(id)}">${esc(IDX.node.get(id)?.title || id)} <svg class="i" style="width:14px;height:14px"><use href="#i-x"/></svg></button>`).join("");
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
	const title = id => IDX.node.get(id)?.title || "";
	const draw = () => {
		const q = norm(input.value), cur = get();
		items = DATA.nodes.filter(n => (!multi || !cur.includes(n.id)) && (!q || norm(n.title).includes(q))).sort((a, b) => collator.compare(a.title, b.title)).slice(0, 40);
		act = Math.min(act, Math.max(0, items.length - 1));
		dd.innerHTML = items.map((n, i) => `<li role="option" data-id="${esc(n.id)}" class="${i === act ? "act" : ""}">${esc(n.title)}</li>`).join("") || `<li style="cursor:default;color:var(--ink-soft)">Aucune position</li>`;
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
		vis.edges.forEach(e => { if (vis.shownE.has(e.id) && e.source !== e.target) push(adj, e.source, e); });
		const w = e => PATH.by === "easy" ? (e.difficulty || 3) + .01 : 1 + (e.difficulty || 3) * .001;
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
	if (r.none) { box.innerHTML = `<p class="path-msg">Aucun enchaînement avec les transitions affichées. Essaie « Graphe complet » ou retire des filtres.</p>`; return; }
	const edges = r.edges.map(id => IDX.edge.get(id));
	const total = edges.reduce((s, e) => s + (e.difficulty || 0), 0), unrated = edges.some(e => !e.difficulty);
	box.innerHTML = `<ol class="steps"><li class="start">${posLink(IDX.node.get(PATH.from))}</li>${edges.map(e => {
		const cv = edgeColorValue(e);
		return `<li><button type="button" class="move" data-open="${esc(e.id)}"><span class="sw line" style="--sw:${cv ? valColors(cv).line : "var(--ink-soft)"}"></span><span class="t">${esc(e.title)}</span><span class="to">→ ${esc(IDX.node.get(e.target)?.title)}</span></button></li>`;
	}).join("")}</ol><p class="path-msg">${edges.length} étape${edges.length > 1 ? "s" : ""} · difficulté cumulée ${total}${unrated ? " (certaines non notées)" : ""}</p>`;
}

// ============================================================
// LÉGENDE ET MENU AFFICHAGE
// ============================================================
function renderDisplayMenu() {
	const root = IDX.node.get(UI.fluxRoot)?.title || "Debout";
	const radio = (name, v, label, cur, extra = "") => `<label><input type="radio" name="${name}" value="${esc(v)}" ${v === cur ? "checked" : ""}>${label}${extra}</label>`;
	const check = (name, label, on, disabled = false) => `<label${disabled ? ' style="opacity:.5"' : ""}><input type="checkbox" name="${name}" ${on ? "checked" : ""} ${disabled ? "disabled" : ""}>${label}</label>`;
	$("#display-menu").innerHTML =
		`<h4>Disposition</h4>` +
		radio("layout", "zones", "Carte par zones", UI.layout) +
		radio("layout", "flux", "Flux", UI.layout, `<small>depuis ${esc(root)}</small>`) +
		radio("layout", "force", "Organique", UI.layout) +
		`<h4>Colorer les transitions par</h4>` + colorOptions().map(o => radio("colorby", o.id, esc(o.name), UI.colorBy)).join("") +
		`<h4>Options</h4>` +
		check("zones", "Fonds de zones", UI.zones, UI.layout !== "zones") +
		check("loops", "Soumissions (boucles)", UI.loops) +
		check("sizeByDeg", "Taille selon le nombre de liens", UI.sizeByDeg) +
		`<h4>Aide</h4><label><input type="checkbox" style="visibility:hidden" disabled><button type="button" class="linkish" data-act="help">Lire la carte, crédits</button></label>`;
}
function closeDisplay() { $("#display-menu").classList.add("hidden"); $("#display-toggle").setAttribute("aria-expanded", false); }
function renderLegend() {
	const box = $("#legend");
	let html = "";
	const fam = IDX.famAttr;
	if (fam) html += `<div class="legend"><h4>Positions · ${esc(fam.name)}</h4>${fam.values.map(v => { const c = valColors(v); return `<button type="button" data-val="${esc(v.id)}" class="${F.include.has(v.id) ? "on" : ""}"><span class="sw" style="--sw:${c.fill};--sw-b:${c.stroke}"></span>${esc(v.title)}</button>`; }).join("")}</div>`;
	if (UI.colorBy !== "none") {
		let vals = [];
		if (UI.colorBy === "difficulty") vals = [1, 2, 3, 4, 5].map(diffValue);
		else { const a = UI.colorBy === "learn" ? LEARN : DATA.attributes.find(x => x.id === UI.colorBy); if (a) vals = a.values; }
		const name = colorOptions().find(o => o.id === UI.colorBy)?.name || "";
		html += `<div class="legend"><h4>Transitions · ${esc(name)}</h4>${vals.map(v => v.d
			? `<button type="button" data-diff="${v.d}" class="${F.diffs.includes(String(v.d)) ? "on" : ""}"><span class="sw line" style="--sw:${valColors(v).line}"></span><span class="stars">${v.title}</span></button>`
			: `<button type="button" data-val="${esc(v.id)}" class="${F.include.has(v.id) ? "on" : ""}"><span class="sw line" style="--sw:${valColors(v).line}"></span>${esc(v.title)}</button>`).join("")}</div>`;
	}
	html += `<div class="legend"><div class="key"><span class="sw line" style="--sw:var(--ink-soft)"></span>sortie (action depuis la position)</div><div class="key"><span class="sw dash"></span>${activeLayout() === "flux" ? "retour en arrière / entrée" : "entrée (au survol)"}</div></div>`;
	box.innerHTML = html;
}

// ============================================================
// LISTE
// ============================================================
function renderList(vis) {
	const box = $("#list-view");
	if (UI.view !== "list") return;
	const byFam = (a, b) => famOrder(a) - famOrder(b) || collator.compare(a.title, b.title);
	const swatch = (v, big) => `<span class="sw" style="--sw:${v ? valColors(v).fill : "transparent"};--sw-b:${v ? valColors(v).stroke : "var(--ink-soft)"}${big ? ";width:16px;height:16px" : ""}"></span>`;
	let html = "";
	if (F.type === "node") {
		const groups = new Map();
		vis.nodes.filter(n => vis.shownN.has(n.id)).sort(byFam).forEach(n => { const v = nodeColorValue(n); const k = v ? v.id : "_"; if (!groups.has(k)) groups.set(k, { v, items: [] }); groups.get(k).items.push(n); });
		for (const { v, items } of groups.values()) {
			html += `<section class="lgroup"><h3>${swatch(v, true)}${v ? esc(v.title) : "Sans famille"} <small>${items.length}</small></h3><div class="lrows">` +
				items.map(n => { const o = (IDX.out.get(n.id) || []).length, i = (IDX.inc.get(n.id) || []).length; return `<button type="button" class="lrow ${vis.faded.has(n.id) ? "faded" : ""}" data-open="${esc(n.id)}">${swatch(v)}<span><span class="t">${esc(n.title)}</span></span><span class="meta">${o} sortie${o > 1 ? "s" : ""} · ${i} entrée${i > 1 ? "s" : ""}</span></button>`; }).join("") + `</div></section>`;
		}
	} else {
		const groups = new Map();
		vis.edges.filter(e => vis.shownE.has(e.id)).forEach(e => push(groups, e.source, e));
		const srcs = [...groups.keys()].map(id => IDX.node.get(id)).sort(byFam);
		if (F.type === "all") vis.nodes.filter(n => vis.mNodes.has(n.id) && !groups.has(n.id)).forEach(n => srcs.push(n));
		const tOrder = e => { const t = typeOf(e); return t ? IDX.typeAttr.values.indexOf(t) : 99; };
		for (const n of srcs) {
			const items = (groups.get(n.id) || []).sort((a, b) => tOrder(a) - tOrder(b) || collator.compare(a.title, b.title));
			const v = nodeColorValue(n);
			html += `<section class="lgroup ${F.type === "all" && !vis.mNodes.has(n.id) ? "faded" : ""}"><h3>${swatch(v, true)}<button type="button" data-open="${esc(n.id)}">${esc(n.title)}</button> <small>${items.length ? items.length + " transition" + (items.length > 1 ? "s" : "") : "position"}</small></h3>` +
				(items.length ? `<div class="lrows">${items.map(e => {
					const cv = edgeColorValue(e), t = typeOf(e), loop = e.source === e.target;
					return `<button type="button" class="lrow" data-open="${esc(e.id)}"><span class="sw line" style="--sw:${cv ? valColors(cv).line : "var(--ink-soft)"}"></span><span><span class="t">${esc(e.title)}</span><span class="sub">${loop ? "Soumission depuis cette position" : "→ " + esc(IDX.node.get(e.target)?.title)}</span></span><span class="meta">${t ? `<span class="pill" style="${pillStyle(t)}">${esc(t.title)}</span>` : ""}${stars(e.difficulty)}</span></button>`;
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
		.replace(/@([A-Za-z0-9_\-]+)/g, (m, id) => { const x = ent(id); return x ? `<button type="button" class="elink" data-open="${esc(id)}">${esc(x.title)}</button>` : m; });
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
	return `<button type="button" class="poslink" data-open="${esc(n.id)}"><span class="sw" style="--sw:${c ? c.fill : "transparent"};--sw-b:${c ? c.stroke : "var(--ink-soft)"}"></span>${esc(n.title)}</button>`;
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
	$("#details").classList.add("hidden");
	$("#details").classList.remove("expanded");
	document.body.classList.remove("details-open");
	UI.current = null;
	if (cy) cy.elements().unselect();
	hideTip();
	applyFocus();
}
function renderDetails() {
	const id = UI.current, x = ent(id);
	if (!x) { closeDetails(); return; }
	const edge = isEdge(id);
	$("#d-back").disabled = UI.histIdx <= 0;
	$("#d-fwd").disabled = UI.histIdx >= UI.hist.length - 1;
	const kind = edge ? (x.source === x.target ? "Soumission" : "Transition") : "Position";
	$("#d-title").innerHTML = `<span class="kind">${kind}</span>${esc(x.title)}`;
	let h = "";
	if (edge) {
		const s = IDX.node.get(x.source), t = IDX.node.get(x.target);
		h += `<div class="route">${posLink(s)}${x.source === x.target ? `<span class="arrow">↻ finit l'échange</span>` : `<span class="arrow">→</span>${posLink(t)}`}</div>`;
	}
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
	h += `<h4>Attributs ${edge ? "de la transition" : "de la position"}</h4><div class="pills">${vals.map(m => `<span class="pill" style="${pillStyle(m.value)}" title="${esc(m.attr.name)}">${esc(m.value.title)}</span>`).join("")}${edge && x.difficulty ? stars(x.difficulty) : ""}${vals.length ? `<button type="button" class="linkish" data-act="filter-attrs">Filtrer par ces attributs →</button>` : `<span class="hint" style="margin:0">Aucun attribut.</span>`}</div>`;
	h += `<h4>Description</h4><div class="rich" id="d-rich">${richHTML(x.description) || `<p class="hint">Pas encore de description.</p>`}</div>`;
	if (x.video) h += `<p><a href="${esc(x.video)}" target="_blank" rel="noopener noreferrer">Voir la vidéo ↗</a></p>`;
	if (!edge) {
		const outs = IDX.out.get(id) || [], ins = IDX.inc.get(id) || [];
		const vis = visibility();
		const row = (e, dir) => {
			const t = typeOf(e), cv = edgeColorValue(e), other = IDX.node.get(dir === "out" ? e.target : e.source);
			const dim = !vis.shownE.has(e.id) ? ' style="opacity:.5"' : "";
			return `<button type="button" class="move" data-open="${esc(e.id)}"${dim}><span class="sw line" style="--sw:${cv ? valColors(cv).line : "var(--ink-soft)"}"></span><span class="t">${esc(e.title)}</span><span class="to">${e.source === e.target ? (t ? esc(t.title) : "") : (dir === "out" ? "→ " : "← ") + esc(other?.title)}</span></button>`;
		};
		const subs = outs.filter(e => e.source === e.target), moves = outs.filter(e => e.source !== e.target);
		if (moves.length) h += `<h4>Depuis cette position · ${moves.length}</h4><div class="moves">${moves.map(e => row(e, "out")).join("")}</div>`;
		if (subs.length) h += `<h4>Soumissions · ${subs.length}</h4><div class="moves">${subs.map(e => row(e, "out")).join("")}</div>`;
		if (ins.length) h += `<h4>Pour y arriver · ${ins.length}</h4><div class="moves">${ins.map(e => row(e, "in")).join("")}</div>`;
	}
	if (vals.length) h += `<h4>Détail des attributs</h4>${vals.map(m => `<div class="vcard" style="--vc:${valColors(m.value).stroke}"><b>${esc(m.value.title)}</b><small>${esc(m.attr.name)}</small>${m.value.description ? `<div>${esc(m.value.description)}</div>` : ""}</div>`).join("")}`;
	const body = $("#d-body");
	body.innerHTML = h;
	glossarize($("#d-rich"));
	body.scrollTop = 0;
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
}
function setView(view) {
	UI.view = view; saveUI();
	document.body.classList.toggle("view-graph", view === "graph");
	document.body.classList.toggle("view-list", view === "list");
	$$("#view-switch button").forEach(b => b.setAttribute("aria-pressed", b.dataset.view === view));
	$("#fit").title = view === "list" ? "Remonter en haut de la liste" : "Voir tout le graphe";
	if (view === "list") applyFilters();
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
				DATA = r.body.graph ? sanitize(r.body.graph) : defaultData(); STORE.rev = r.body.rev || 0; STORE.lastJSON = JSON.stringify(DATA);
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
		if (r.ok && r.body && r.body.graph) { DATA = sanitize(r.body.graph); STORE.rev = r.body.rev || 0; }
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
			const g = sanitize(body && body.graph);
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
	const nodesSorted = [...DATA.nodes].sort((a, b) => collator.compare(a.title, b.title));
	const opt = sel => nodesSorted.map(n => `<option value="${esc(n.id)}" ${n.id === sel ? "selected" : ""}>${esc(n.title)}</option>`).join("");
	const cur = UI.current && IDX.node.has(UI.current) ? UI.current : (UI.current && IDX.edge.has(UI.current) ? IDX.edge.get(UI.current).target : nodesSorted[0]?.id);
	let h = `<div class="frow"><label for="ent-name">Titre</label><input id="ent-name" class="field" required maxlength="120" value="${esc(x ? x.title : "")}"></div>`;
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
	const video = httpsOnly($("#ent-video").value), description = $("#ent-desc").value;
	let id = oldId;
	if (!oldId) {
		const wanted = ($("#ent-id").value || "").trim();
		if (wanted && (!idOk(wanted) || ent(wanted) || IDX.val.has(wanted))) { toast("Identifiant invalide ou déjà pris."); $("#ent-id").focus(); return; }
		id = wanted || uniqueId(title);
	}
	if (type === "node") {
		const n = IDX.node.get(id);
		if (n) Object.assign(n, { title, attrs, video, description });
		else {
			let pos = null;
			if (cy && activeLayout() === "zones") { const e = cy.extent(); pos = { x: Math.round((e.x1 + e.x2) / 2), y: Math.round((e.y1 + e.y2) / 2) }; }
			DATA.nodes.push({ id, title, attrs, video, description, pos });
		}
	} else {
		const source = $("#ent-src").value, target = $("#ent-tgt").value;
		const difficulty = $("#ent-diff").value ? +$("#ent-diff").value : null;
		const e = IDX.edge.get(id);
		if (e) Object.assign(e, { title, attrs, video, description, source, target, difficulty });
		else DATA.edges.push({ id, title, attrs, video, description, source, target, difficulty });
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
const hueToHex = (h, s = 70) => { const l = .5, a = s / 100 * Math.min(l, 1 - l), f = n => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, "0"); }; return `#${f(0)}${f(8)}${f(4)}`; };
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
	renderGraph({ keepView: UI.layout === "zones" });
	if (cy) realNodes().addClass("grab");
	renderLegend();
}
function endLayout(save) {
	if (save && cy) realNodes().forEach(nd => { const n = IDX.node.get(nd.id()); if (n) { const p = nd.position(); n.pos = { x: Math.round(p.x), y: Math.round(p.y) }; } });
	else if (layoutBackup) { const m = new Map(JSON.parse(layoutBackup)); DATA.nodes.forEach(n => { if (m.has(n.id)) n.pos = m.get(n.id); }); }
	UI.layoutEditing = false;
	$("#layout-bar").classList.add("hidden");
	$("#edit-bar").classList.toggle("hidden", !UI.editing);
	if (save) { UI.layout = "zones"; saveUI(); renderDisplayMenu(); }
	if (STORE.pendingRemote && !save) { DATA = STORE.pendingRemote; STORE.pendingRemote = null; commitView(); return; }
	STORE.pendingRemote = null;
	if (save) { commit(); toast("Disposition enregistrée."); } else renderGraph({ keepView: UI.layout === "zones" });
}
function autoLayout() {
	if (!cy) return;
	runForce();
	spreadLoops(); orientLabels();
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
	$("#path-btn").addEventListener("click", () => openPath(!PATH.open));
	$("#path-close").addEventListener("click", () => openPath(false));
	$("#path-edit").addEventListener("click", () => { $("#path-panel").classList.remove("compact"); });
	$("#path-swap").addEventListener("click", () => { [PATH.from, PATH.to] = [PATH.to, PATH.from]; pkFrom.sync(); pkTo.sync(); computePath(); });
	$("#path-by").addEventListener("change", ev => { PATH.by = ev.target.value; computePath(); });

	// barre
	$("#mode-switch").addEventListener("click", ev => { const b = ev.target.closest("[data-mode]"); if (b) setMode(b.dataset.mode); });
	$("#view-switch").addEventListener("click", ev => { const b = ev.target.closest("[data-view]"); if (b) setView(b.dataset.view); });
	$("#fit").addEventListener("click", () => UI.view === "list" ? $("#list-view").scrollTo({ top: 0, behavior: "smooth" }) : fit({ animate: true }));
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
		else if (["zones", "loops", "sizeByDeg"].includes(t.name)) { UI[t.name] = t.checked; saveUI(); renderGraph(); }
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
		else if (act === "data") { $("#export-txt").value = JSON.stringify(DATA, null, 1); $("#import-txt").value = ""; $("#dlg-data").showModal(); }
	});
	$("#d-body").addEventListener("click", ev => { const l = ev.target.closest("[data-label]"); if (l) toggleLabel(UI.current, l.dataset.label); });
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
		const g = sanitize(raw);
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
	});

	// thème, taille
	const onTheme = () => { recolor(); renderFilterPanel(); if (UI.current) renderDetails(); applyFilters(); };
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
