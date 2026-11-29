/*
 * Rolldex — lecteur 3D des positions et transitions de GrappleMap.
 * Les données de mouvement viennent de GrappleMap (Eelis van der Weegen, https://github.com/Eelis/GrappleMap),
 * placées dans le domaine public par leur auteur. Ce lecteur est un dessin simplifié (Canvas 2D), pas celui de GrappleMap.
 */
(function () {
	"use strict";
	const DIG = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
	const VAL = new Int16Array(128).fill(-1);
	for (let i = 0; i < 62; i++) VAL[DIG.charCodeAt(i)] = i;

	// 2 combattants × 23 articulations × (x, y, z), y vers le haut, en mètres
	function decode(s) {
		if (typeof s !== "string" || s.length !== 276) return null;
		const out = new Float32Array(138);
		for (let k = 0; k < 138; k++) {
			const a = VAL[s.charCodeAt(2 * k)], b = VAL[s.charCodeAt(2 * k + 1)];
			if (a < 0 || b < 0) return null;
			out[k] = (a * 62 + b) / 1000 - (k % 3 === 1 ? 0 : 2);
		}
		return out;
	}
	// articulations : 0 orteil G, 1 orteil D, 2 talon G, 3 talon D, 4 cheville G, 5 cheville D, 6 genou G, 7 genou D,
	// 8 hanche G, 9 hanche D, 10 épaule G, 11 épaule D, 12 coude G, 13 coude D, 14 poignet G, 15 poignet D,
	// 16 main G, 17 main D, 18 doigts G, 19 doigts D, 20 centre, 21 cou, 22 tête
	const RAD = [.025, .025, .03, .03, .03, .03, .05, .05, .09, .09, .08, .08, .045, .045, .02, .02, .02, .02, .02, .02, .1, .05, .11];
	const LIMBS = [[0, 2, .03], [4, 6, .055], [6, 8, .085], [10, 12, .05], [12, 14, .035], [14, 16, .03], [16, 18, .025],
		[1, 3, .03], [5, 7, .055], [7, 9, .085], [11, 13, .05], [13, 15, .035], [15, 17, .03], [17, 19, .025], [2, 4, .03], [3, 5, .03], [21, 22, .05]];

	function lerpPose(a, b, t) {
		const o = new Float32Array(138);
		for (let i = 0; i < 138; i++) o[i] = a[i] + (b[i] - a[i]) * t;
		return o;
	}
	function center(poses) {
		let x = 0, z = 0, n = 0;
		poses.forEach(p => { for (let j = 0; j < 46; j++) { x += p[3 * j]; z += p[3 * j + 2]; n++; } });
		return { x: x / n, z: z / n };
	}
	// angle de vue qui montre le mieux les deux corps (étalement maximal à l'écran)
	function bestYaw(poses, c) {
		let best = 0, score = -1;
		for (let a = 0; a < Math.PI; a += Math.PI / 18) {
			const cs = Math.cos(a), sn = Math.sin(a);
			let s = 0;
			poses.forEach(p => {
				let lo = 1e9, hi = -1e9;
				for (let j = 0; j < 46; j++) { const x = (p[3 * j] - c.x) * cs - (p[3 * j + 2] - c.z) * sn; lo = Math.min(lo, x); hi = Math.max(hi, x); }
				s += hi - lo;
			});
			if (s > score) { score = s; best = a; }
		}
		return best + .35; // un peu de trois-quarts : on voit mieux la profondeur
	}
	function project(p, view) {
		const { c, yaw, pitch, D } = view, cs = Math.cos(yaw), sn = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
		const out = new Float32Array(46 * 3);
		for (let j = 0; j < 46; j++) {
			const x = p[3 * j] - c.x, y = p[3 * j + 1] - .45, z = p[3 * j + 2] - c.z;
			const xr = x * cs - z * sn, zr = x * sn + z * cs;
			const yv = y * cp + zr * sp, d = -y * sp + zr * cp;
			const k = D / (D + d);
			out[3 * j] = xr * k; out[3 * j + 1] = -yv * k; out[3 * j + 2] = d;
		}
		return out;
	}
	function bounds(poses, view) {
		let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
		poses.forEach(p => { const q = project(p, view); for (let j = 0; j < 46; j++) { x0 = Math.min(x0, q[3 * j]); x1 = Math.max(x1, q[3 * j]); y0 = Math.min(y0, q[3 * j + 1]); y1 = Math.max(y1, q[3 * j + 1]); } });
		return { x0: x0 - .3, x1: x1 + .3, y0: y0 - .28, y1: y1 + .2 };
	}

	function draw(ctx, W, H, pose, view, fitB, col) {
		ctx.clearRect(0, 0, W, H);
		const s = Math.min(W / (fitB.x1 - fitB.x0), H / (fitB.y1 - fitB.y0));
		const ox = W / 2 - s * (fitB.x0 + fitB.x1) / 2, oy = H / 2 - s * (fitB.y0 + fitB.y1) / 2;
		const P = (x, y) => [ox + x * s, oy + y * s];
		// tapis : carré de 4 m sous les combattants, lignes tous les mètres
		const floorPt = (x, z) => { const q = project(Float32Array.from({ length: 138 }, (_, i) => i % 3 === 0 ? x + view.c.x : i % 3 === 1 ? 0 : z + view.c.z), view); return P(q[0], q[1]); };
		ctx.lineWidth = 1;
		ctx.fillStyle = col.mat; ctx.strokeStyle = col.matLine;
		const R = 2;
		ctx.beginPath(); [[-R, -R], [R, -R], [R, R], [-R, R]].forEach(([x, z], i) => { const [a, b] = floorPt(x, z); i ? ctx.lineTo(a, b) : ctx.moveTo(a, b); }); ctx.closePath(); ctx.fill();
		ctx.beginPath();
		for (let g = -R + 1; g < R; g++) { let [a, b] = floorPt(g, -R); ctx.moveTo(a, b); [a, b] = floorPt(g, R); ctx.lineTo(a, b); [a, b] = floorPt(-R, g); ctx.moveTo(a, b); [a, b] = floorPt(R, g); ctx.lineTo(a, b); }
		ctx.stroke();
		const q = project(pose, view);
		// ombres
		for (let pl = 0; pl < 2; pl++) {
			const j = pl * 23 + 20, [a, b] = floorPt(pose[3 * j] - view.c.x, pose[3 * j + 2] - view.c.z);
			ctx.fillStyle = col.shadow; ctx.beginPath(); ctx.ellipse(a, b, .45 * s, .16 * s, 0, 0, 2 * Math.PI); ctx.fill();
		}
		const prims = [];
		for (let pl = 0; pl < 2; pl++) {
			const o = pl * 23, c = pl === col.toi ? col.me : col.other, cd = pl === col.toi ? col.meDark : col.otherDark;
			LIMBS.forEach(([a, b, r]) => prims.push({ d: (q[3 * (o + a) + 2] + q[3 * (o + b) + 2]) / 2, t: "l", a: o + a, b: o + b, w: 2 * Math.max(r, (RAD[a] + RAD[b]) / 2), c, cd }));
			prims.push({ d: [10, 11, 8, 9].reduce((m, j) => m + q[3 * (o + j) + 2], 0) / 4 + .02, t: "t", o, c, cd });
			prims.push({ d: q[3 * (o + 22) + 2] - .02, t: "h", a: o + 22, c, cd });
		}
		prims.sort((x, y) => y.d - x.d);
		ctx.lineCap = "round"; ctx.lineJoin = "round";
		const pt = j => P(q[3 * j], q[3 * j + 1]);
		const k = D => view.D / (view.D + D);
		prims.forEach(m => {
			const sc = s * k(m.d);
			if (m.t === "l") {
				const [x1, y1] = pt(m.a), [x2, y2] = pt(m.b);
				ctx.strokeStyle = col.edge; ctx.lineWidth = m.w * sc + 2.2; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
				ctx.strokeStyle = m.c; ctx.lineWidth = m.w * sc; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
			} else if (m.t === "t") {
				const ids = [10, 21, 11, 9, 8].map(j => pt(m.o + j));
				ctx.beginPath(); ids.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath();
				ctx.strokeStyle = col.edge; ctx.lineWidth = .08 * sc + 2.2; ctx.stroke();
				ctx.fillStyle = m.cd; ctx.strokeStyle = m.cd; ctx.lineWidth = .08 * sc; ctx.fill(); ctx.stroke();
			} else {
				const [x, y] = pt(m.a), r = .11 * sc;
				ctx.fillStyle = col.edge; ctx.beginPath(); ctx.arc(x, y, r + 1.1, 0, 2 * Math.PI); ctx.fill();
				ctx.fillStyle = m.c; ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI); ctx.fill();
			}
		});
	}

	// Lecteur : canvas + lecture/pause + rotation au glisser
	function mount(host, item, colors) {
		const poses = (item.frames || []).map(decode).filter(Boolean);
		if (!poses.length) return null;
		const canvas = document.createElement("canvas");
		canvas.setAttribute("role", "img");
		canvas.setAttribute("aria-label", item.label || "Animation 3D");
		host.appendChild(canvas);
		const ctx = canvas.getContext("2d");
		const c = center(poses);
		const view = { c, yaw: bestYaw(poses.length > 2 ? [poses[0], poses[poses.length >> 1], poses[poses.length - 1]] : poses, c), pitch: .5, D: 6 };
		let fitB = bounds(poses, view);
		const reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
		const anim = poses.length > 1;
		let playing = anim && !reduce, t0 = performance.now(), tPause = 0, raf = 0, W = 0, H = 0;
		const SEG = 520, HOLD = 900, total = HOLD + (poses.length - 1) * SEG + HOLD;
		const ease = x => x * x * (3 - 2 * x);
		function poseAt(ms) {
			if (!anim) return poses[0];
			const m = ms % total;
			if (m < HOLD) return poses[0];
			const u = m - HOLD;
			if (u >= (poses.length - 1) * SEG) return poses[poses.length - 1];
			const i = Math.floor(u / SEG);
			return lerpPose(poses[i], poses[i + 1], ease((u - i * SEG) / SEG));
		}
		function size() {
			const r = host.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
			W = Math.max(10, Math.round(r.width)); H = Math.round(W * 2 / 3);
			canvas.width = W * dpr; canvas.height = H * dpr; canvas.style.width = W + "px"; canvas.style.height = H + "px";
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		}
		function frame(now) {
			const ms = playing ? now - t0 : tPause;
			draw(ctx, W, H, poseAt(ms), view, fitB, colors());
			if (playing) raf = requestAnimationFrame(frame);
		}
		size(); frame(performance.now());
		const ro = new ResizeObserver(() => { size(); if (!playing) frame(performance.now()); });
		ro.observe(host);
		// rotation au glisser (souris ou doigt)
		let drag = null;
		canvas.addEventListener("pointerdown", e => { drag = { x: e.clientX, yaw: view.yaw }; canvas.setPointerCapture(e.pointerId); });
		canvas.addEventListener("pointermove", e => { if (!drag) return; view.yaw = drag.yaw + (e.clientX - drag.x) / 120; if (!playing) frame(performance.now()); });
		const end = () => { if (drag) { drag = null; fitB = bounds(poses, view); if (!playing) frame(performance.now()); } };
		canvas.addEventListener("pointerup", end); canvas.addEventListener("pointercancel", end);
		const ctl = {
			playing: () => playing,
			toggle() {
				if (!anim) return;
				if (playing) { tPause = performance.now() - t0; playing = false; cancelAnimationFrame(raf); frame(0); }
				else { t0 = performance.now() - tPause; playing = true; raf = requestAnimationFrame(frame); }
				return playing;
			},
			destroy() { cancelAnimationFrame(raf); ro.disconnect(); canvas.remove(); },
			redraw() { if (!playing) frame(performance.now()); }
		};
		if (reduce && anim) { tPause = HOLD + (poses.length - 1) * SEG; frame(0); }
		return ctl;
	}
	window.RolldexGM = { decode, mount, draw, project, bounds, bestYaw, center };
})();
