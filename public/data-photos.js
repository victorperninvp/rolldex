/*
 * Rolldex — photos de positions.
 *
 * Images extraites du « Brazilian Jiu-Jitsu Positions Dataset » (ViCoS Lab, Université de Ljubljana,
 * https://vicos.si/resources/jiujitsu/), recadrées et réduites pour Rolldex.
 * Licence : Creative Commons BY-NC-SA 4.0 (https://creativecommons.org/licenses/by-nc-sa/4.0/) —
 * usage non commercial, partage dans les mêmes conditions ; ce fichier et le dossier img/positions/
 * restent sous cette licence.
 * Référence : V. Hudovernik, D. Skočaj, « Video-Based Detection of Combat Positions and Automatic
 * Scoring in Jiu-jitsu », ACM MMSports '22.
 */
window.ROLLDEX_PHOTOS = {
	source: {
		name: "ViCoS BJJ Positions Dataset",
		credit: "ViCoS Lab, Université de Ljubljana",
		url: "https://vicos.si/resources/jiujitsu/",
		license: "CC BY-NC-SA 4.0",
		licenseUrl: "https://creativecommons.org/licenses/by-nc-sa/4.0/"
	},
	// classe du dataset -> image (et image d'origine dans images.zip)
	photos: {
		"standing":     { src: "img/positions/standing.jpg",     frame: "1106300", cls: "standing" },
		"open-guard":   { src: "img/positions/open-guard.jpg",   frame: "0203600", cls: "open_guard" },
		"closed-guard": { src: "img/positions/closed-guard.jpg", frame: "0206000", cls: "closed_guard" },
		"half-guard":   { src: "img/positions/half-guard.jpg",   frame: "0500900", cls: "half_guard" },
		"5050":         { src: "img/positions/5050.jpg",         frame: "0505700", cls: "5050_guard" },
		"side-control": { src: "img/positions/side-control.jpg", frame: "0803600", cls: "side_control" },
		"mount":        { src: "img/positions/mount.jpg",        frame: "0805200", cls: "mount" },
		"turtle":       { src: "img/positions/turtle.jpg",       frame: "1002000", cls: "turtle" },
		"back":         { src: "img/positions/back.jpg",         frame: "1506000", cls: "back" }
	},
	// position Rolldex -> [photo, qui tu es sur la photo]
	nodes: {
		debout:         ["standing", ""],
		ouverte_dessus: ["open-guard", "Toi : celui qui est debout et passe la garde."],
		fermee_dessous: ["closed-guard", "Toi : celui du dessous, jambes croisées autour de l'adversaire."],
		fermee_dessus:  ["closed-guard", "Toi : celui du dessus, pris dans la garde fermée."],
		demi_dessous:   ["half-guard", "Toi : celui du dessous, une jambe de l'adversaire piégée."],
		demi_dessus:    ["half-guard", "Toi : celui du dessus, une jambe encore piégée."],
		"5050":         ["5050", "Positions symétriques : chacun tient une jambe de l'autre."],
		side_dessus:    ["side-control", "Toi : celui du dessus, en travers de l'adversaire."],
		side_dessous:   ["side-control", "Toi : celui du dessous, à plat sur le dos."],
		monte_dessus:   ["mount", "Toi : celui assis sur l'adversaire."],
		monte_dessous:  ["mount", "Toi : celui du dessous."],
		tortue_dessus:  ["turtle", "Toi : celui qui contrôle par-dessus."],
		tortue_dessous: ["turtle", "Toi : celui en boule, à quatre pattes."],
		dos_dessus:     ["back", "Toi : celui qui contrôle le dos, crochets en place."],
		dos_dessous:    ["back", "Toi : celui dont le dos est pris."]
	}
};
