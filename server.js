#!/usr/bin/env node
/*
  Rolldex — petit serveur sans dépendance (Node 18+).

  - sert le site (dossier public/) ;
  - garde le graphe partagé dans data/graph.json (+ copies dans data/backups/) ;
  - seul l'admin (mot de passe) peut le modifier ; tout le monde peut le lire.

  Réglages (variables d'environnement, ou config.json à côté de ce fichier) :
    ADMIN_PASSWORD  mot de passe admin (sans lui, le graphe est en lecture seule)
    PORT            port d'écoute (8080)
    HOST            adresse d'écoute (0.0.0.0 : accessible depuis le réseau ; 127.0.0.1 : cette machine seulement)
    DATA_DIR        dossier des données (./data)
*/
"use strict";

const http = require("http");
const fs = require("fs");
const fsp = fs.promises;
const path = require("path");
const crypto = require("crypto");

const VERSION = "0.3.0";
const ROOT = __dirname;
const PUBLIC = path.join(ROOT, "public");

// ---------- configuration ----------
let fileCfg = {};
try { fileCfg = JSON.parse(fs.readFileSync(path.join(ROOT, "config.json"), "utf8")); }
catch (e) { if (e.code !== "ENOENT") { console.error("config.json illisible :", e.message); process.exit(1); } }
const PORT = +(process.env.PORT || fileCfg.port || 8080);
const HOST = process.env.HOST || fileCfg.host || "0.0.0.0";
const PASSWORD = String(process.env.ADMIN_PASSWORD || fileCfg.adminPassword || "");
const DATA_DIR = path.resolve(ROOT, process.env.DATA_DIR || fileCfg.dataDir || "data");
const GRAPH_FILE = path.join(DATA_DIR, "graph.json");
const BACKUP_DIR = path.join(DATA_DIR, "backups");
const KEEP_BACKUPS = 30;
const MAX_BODY = 3 * 1024 * 1024;
const SESSION_MS = 12 * 3600 * 1000;

if (PASSWORD && (PASSWORD === "change-moi" || PASSWORD.length < 8)) {
	console.error("Choisis un mot de passe admin d'au moins 8 caractères (et pas « change-moi »).");
	process.exit(1);
}

// ---------- état ----------
let current = null;            // { rev, updatedAt, graph } ou null (= données de départ du site)
const sessions = new Map();    // jeton -> expiration
const attempts = new Map();    // ip -> { n, until }

function loadGraph() {
	fs.mkdirSync(BACKUP_DIR, { recursive: true });
	if (!fs.existsSync(GRAPH_FILE)) return;
	try {
		const j = JSON.parse(fs.readFileSync(GRAPH_FILE, "utf8"));
		if (!j || typeof j !== "object" || !validGraph(j.graph)) throw new Error("format inattendu");
		current = { rev: Number.isInteger(j.rev) ? j.rev : 1, updatedAt: j.updatedAt || null, graph: j.graph };
	} catch (e) {
		console.error(`\n${GRAPH_FILE} est illisible (${e.message}).\nRemets une copie de data/backups/ à sa place, ou supprime-le pour repartir des données de départ.\n`);
		process.exit(1);
	}
}
function validGraph(g) {
	return g && typeof g === "object" && !Array.isArray(g)
		&& Array.isArray(g.nodes) && Array.isArray(g.edges) && Array.isArray(g.attributes)
		&& g.nodes.length <= 5000 && g.edges.length <= 20000;
}

// Écritures l'une après l'autre (jamais deux en même temps sur le fichier)
let queue = Promise.resolve();
const serial = fn => (queue = queue.then(fn, fn));

async function saveGraph(graph) {
	const next = { rev: (current ? current.rev : 0) + 1, updatedAt: new Date().toISOString(), graph };
	if (fs.existsSync(GRAPH_FILE)) {
		const stamp = new Date().toISOString().replace(/[:.]/g, "-");
		await fsp.copyFile(GRAPH_FILE, path.join(BACKUP_DIR, `graph-${stamp}.json`));
		const old = (await fsp.readdir(BACKUP_DIR)).filter(f => /^graph-.*\.json$/.test(f)).sort();
		for (const f of old.slice(0, Math.max(0, old.length - KEEP_BACKUPS))) await fsp.unlink(path.join(BACKUP_DIR, f)).catch(() => {});
	}
	const tmp = GRAPH_FILE + ".tmp";
	await fsp.writeFile(tmp, JSON.stringify(next));
	await fsp.rename(tmp, GRAPH_FILE);
	current = next;
	return next;
}

// ---------- outils HTTP ----------
const MIME = {
	".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
	".json": "application/json; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg",
	".ico": "image/x-icon", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8", ".webmanifest": "application/manifest+json"
};
const SECURITY = {
	"X-Content-Type-Options": "nosniff",
	"Referrer-Policy": "same-origin",
	"X-Frame-Options": "SAMEORIGIN",
	"Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'self'"
};
function send(res, status, body, headers = {}) {
	res.writeHead(status, { ...SECURITY, ...headers });
	res.end(body);
}
function json(res, status, obj, headers = {}) {
	send(res, status, JSON.stringify(obj), { "Content-Type": MIME[".json"], "Cache-Control": "no-store", ...headers });
}
function readBody(req) {
	return new Promise((resolve, reject) => {
		let size = 0;
		const chunks = [];
		req.on("data", c => { size += c.length; if (size > MAX_BODY) { reject(Object.assign(new Error("trop volumineux"), { status: 413 })); req.destroy(); } else chunks.push(c); });
		req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
		req.on("error", reject);
	});
}
function cookies(req) {
	const out = {};
	(req.headers.cookie || "").split(";").forEach(p => { const i = p.indexOf("="); if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim()); });
	return out;
}
function isAdmin(req) {
	const t = cookies(req).rolldex_session;
	if (!t || !sessions.has(t)) return false;
	if (sessions.get(t) < Date.now()) { sessions.delete(t); return false; }
	return true;
}
const sha = s => crypto.createHash("sha256").update(String(s)).digest();
const ipOf = req => req.socket.remoteAddress || "?";
const secureCookie = req => req.socket.encrypted || req.headers["x-forwarded-proto"] === "https";

// Les requêtes qui modifient quelque chose doivent venir de la page elle-même
function sameOrigin(req) {
	if (req.headers["x-rolldex"] !== "1") return false;
	const origin = req.headers.origin;
	if (!origin) return true;
	try { return new URL(origin).host === req.headers.host; } catch { return false; }
}

// ---------- API ----------
async function handleApi(req, res, url) {
	const route = `${req.method} ${url.pathname}`;

	if (route === "GET /api/session")
		return json(res, 200, { rolldex: true, version: VERSION, admin: isAdmin(req), editable: !!PASSWORD });

	if (route === "GET /api/graph")
		return json(res, 200, current || { rev: 0, graph: null }); // graph null : le site utilise ses données de départ

	if (route === "GET /api/graph/rev")
		return json(res, 200, { rev: current ? current.rev : 0 });

	if (req.method !== "GET" && !sameOrigin(req))
		return json(res, 403, { error: "Requête refusée." });

	if (route === "POST /api/login") {
		if (!PASSWORD) return json(res, 403, { error: "Édition désactivée : aucun mot de passe admin n'est configuré sur le serveur." });
		const ip = ipOf(req), a = attempts.get(ip);
		if (a && a.n >= 8 && a.until > Date.now()) return json(res, 429, { error: "Trop d'essais." });
		let password = "";
		try { password = String(JSON.parse(await readBody(req)).password || ""); } catch {}
		if (!crypto.timingSafeEqual(sha(password), sha(PASSWORD))) {
			const n = a && a.until > Date.now() ? a.n + 1 : 1;
			attempts.set(ip, { n, until: Date.now() + 60 * 1000 });
			return json(res, 401, { error: "Mot de passe incorrect." });
		}
		attempts.delete(ip);
		const token = crypto.randomBytes(32).toString("hex");
		sessions.set(token, Date.now() + SESSION_MS);
		const cookie = `rolldex_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_MS / 1000}${secureCookie(req) ? "; Secure" : ""}`;
		return json(res, 200, { admin: true }, { "Set-Cookie": cookie });
	}

	if (route === "POST /api/logout") {
		const t = cookies(req).rolldex_session;
		if (t) sessions.delete(t);
		return json(res, 200, { admin: false }, { "Set-Cookie": "rolldex_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0" });
	}

	if (route === "PUT /api/graph") {
		if (!isAdmin(req)) return json(res, 401, { error: "Connexion admin requise." });
		let body;
		try { body = JSON.parse(await readBody(req)); }
		catch (e) { return json(res, e.status || 400, { error: e.status === 413 ? "Graphe trop volumineux." : "JSON invalide." }); }
		if (!body || !validGraph(body.graph)) return json(res, 400, { error: "Format de graphe invalide." });
		return serial(async () => {
			const rev = current ? current.rev : 0;
			if (body.rev !== rev) return json(res, 409, current || { rev: 0, graph: null });
			try { const saved = await saveGraph(body.graph); json(res, 200, { rev: saved.rev, updatedAt: saved.updatedAt }); }
			catch (e) { console.error("Échec de l'écriture :", e); json(res, 500, { error: "Écriture impossible sur le serveur." }); }
		});
	}

	return json(res, 404, { error: "Route inconnue." });
}

// ---------- fichiers du site ----------
async function serveStatic(req, res, url) {
	if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, "Méthode non permise", { Allow: "GET, HEAD" });
	let rel;
	try { rel = decodeURIComponent(url.pathname); } catch { return send(res, 400, "Adresse invalide"); }
	if (rel.includes("\0")) return send(res, 400, "Adresse invalide");
	let file = path.normalize(path.join(PUBLIC, rel));
	if (file !== PUBLIC && !file.startsWith(PUBLIC + path.sep)) return send(res, 403, "Interdit");
	try {
		let st = await fsp.stat(file);
		if (st.isDirectory()) { file = path.join(file, "index.html"); st = await fsp.stat(file); }
		const type = MIME[path.extname(file).toLowerCase()] || "application/octet-stream";
		const long = /\/(vendor|fonts)\//.test(file.replace(/\\/g, "/"));
		res.writeHead(200, { ...SECURITY, "Content-Type": type, "Content-Length": st.size, "Cache-Control": long ? "public, max-age=604800" : "no-cache" });
		if (req.method === "HEAD") return res.end();
		fs.createReadStream(file).pipe(res);
	} catch {
		send(res, 404, "Page introuvable", { "Content-Type": "text/plain; charset=utf-8" });
	}
}

// ---------- démarrage ----------
loadGraph();
const server = http.createServer(async (req, res) => {
	let url;
	try { url = new URL(req.url, "http://localhost"); } catch { return send(res, 400, "Adresse invalide"); }
	try {
		if (url.pathname.startsWith("/api/")) await handleApi(req, res, url);
		else await serveStatic(req, res, url);
	} catch (e) {
		console.error(e);
		if (!res.headersSent) json(res, e.status || 500, { error: "Erreur du serveur." });
	}
});
setInterval(() => { const now = Date.now(); for (const [t, exp] of sessions) if (exp < now) sessions.delete(t); for (const [ip, a] of attempts) if (a.until < now) attempts.delete(ip); }, 10 * 60 * 1000).unref();
server.listen(PORT, HOST, () => {
	const shown = HOST === "0.0.0.0" ? "localhost" : HOST;
	console.log(`Rolldex ${VERSION} : http://${shown}:${PORT}`);
	console.log(PASSWORD ? "Édition : activée (bouton « Éditer » puis mot de passe admin)." : "Édition : désactivée (définis ADMIN_PASSWORD pour l'activer).");
	console.log(current ? `Graphe : ${GRAPH_FILE} (révision ${current.rev})` : "Graphe : données de départ du site (rien n'est encore enregistré).");
});
