/*
  Rolldex — enchaînements à connaître (rédigés pour Rolldex).

  Chaque enchaînement part d'une position (start) et suit des transitions.
  Une étape est l'identifiant d'une transition, ou une liste : la première
  continue la ligne, les suivantes sont des variantes depuis la même position
  (« ou bien… »). Une soumission (boucle) termine la ligne.
*/
window.ROLLDEX_CHAINS = [
	{ id: "triade_fermee", title: "La triade de la garde fermée", level: 1, sys: "sys_fond", start: "fermee_dessous",
	  idea: "Trois attaques qui se couvrent : s'il se redresse, le hip bump ; s'il pose une main, la kimura ; s'il plonge la tête, la guillotine.",
	  steps: [
		{ e: ["hip_bump", "kimura_fermee", "guillotine_fermee"], note: "Il se redresse pour sortir de ta garde" },
		{ e: "mount_smount", note: "Il pousse sur ta poitrine pour te faire descendre" },
		{ e: "smount_armbar" }
	  ] },
	{ id: "armbar_triangle", title: "Armbar, triangle, omoplata", level: 1, sys: "sys_fond", start: "fermee_dessous",
	  idea: "La boucle classique des soumissions de garde : chaque défense de l'une ouvre la suivante.",
	  steps: [
		{ e: ["armbar_fermee", "triangle", "omoplata"], note: "Il retire le bras de l'armbar : triangle. Il pousse dans le triangle : omoplata." }
	  ] },
	{ id: "echelle_dos", title: "L'échelle jusqu'au dos", level: 1, sys: "sys_dos", start: "side_dessus",
	  idea: "La hiérarchie des positions dominantes : chaque marche rapporte plus de contrôle. On monte quand il se défend contre l'étape d'avant.",
	  steps: [
		{ e: ["side_mount", "side_back"], note: "Il pousse pour faire de l'espace" },
		{ e: "mount_back", note: "Il se tourne pour éviter le monté" },
		{ e: ["rnc", "back_armbar", "dos_triangle"] }
	  ] },
	{ id: "sortie_monte", title: "Sortir du monté", level: 1, sys: "sys_fond", start: "monte_dessous",
	  idea: "Coudes collés, puis upa ou elbow-knee selon son poids. On ne s'arrête qu'une fois la garde fermée retrouvée.",
	  steps: [
		{ e: ["elbow_knee", "upa"], note: "Il est haut et lourd : elbow-knee. Il pose une main : upa." },
		{ e: "recompose_fermee" }
	  ] },
	{ id: "sortie_side", title: "Du side control subi au takedown", level: 2, sys: "sys_lutte", start: "side_dessous",
	  idea: "Un retournement complet en no-gi : on récupère la demi-garde, on monte sur l'underhook et on finit debout sur un single.",
	  steps: [
		{ e: ["shrimp_guard", "side_turtle", "side_come_up"], note: "Cadres sur son cou et sa hanche, puis crevette" },
		{ e: "dogfight_up", note: "Underhook dès que la jambe est revenue" },
		{ e: ["dogfight_single", "dogfight_back"] },
		{ e: ["single_finish", "run_the_pipe"] }
	  ] },
	{ id: "demi_dogfight", title: "Demi-garde, underhook, dos", level: 1, sys: "sys_lutte", start: "demi_dessous",
	  idea: "La demi-garde moderne ne reste pas à plat : underhook, on monte en dogfight, puis le dos ou le single selon sa réaction.",
	  steps: [
		{ e: ["dogfight_up", "underhook_dos"], note: "Il ne contrôle pas ton bras du dessous" },
		{ e: ["dogfight_back", "dogfight_single"], note: "Il lutte pour se relever : son dos s'ouvre" },
		{ e: "rnc" }
	  ] },
	{ id: "knee_shield", title: "Knee shield : se relever ou attaquer les jambes", level: 2, sys: "sys_legs", start: "demi_dessous",
	  idea: "Le bouclier empêche l'écrasement. S'il presse, tu montes en dogfight ; s'il se relève, tu passes dessous en SLX.",
	  steps: [
		{ e: "demi_ks", note: "Avant qu'il n'aplatisse tes hanches" },
		{ e: ["ks_slx", "ks_dogfight", "ks_guillotine"], note: "Il se relève pour passer" },
		{ e: "slx_saddle" },
		{ e: "inside_heel" }
	  ] },
	{ id: "toreando", title: "Toréando, knee on belly, monté", level: 1, sys: "sys_fond", start: "ouverte_dessus",
	  idea: "Le passage par le contournement : on écarte ses jambes, on plante le genou, on monte quand il pousse.",
	  steps: [
		{ e: "toreando", note: "Contrôler ses genoux et contourner vite" },
		{ e: "kob_mount", note: "Il pousse ton genou pour respirer" },
		{ e: ["armbar_mount", "arm_triangle"] }
	  ] },
	{ id: "hq", title: "Headquarters : knee cut, leg drag, backstep", level: 2, sys: "sys_fond", start: "ouverte_dessus",
	  idea: "Depuis le headquarters, trois menaces qui se répondent : le knee cut s'il te fait face, le leg drag s'il pousse, le backstep vers les jambes s'il te bloque.",
	  steps: [
		{ e: "entree_hq" },
		{ e: ["knee_cut", "leg_drag", "backstep"], note: "Il bloque ton genou : leg drag. Il tourne : backstep." },
		{ e: "side_mount" }
	  ] },
	{ id: "body_lock", title: "Body lock : le passage en pression", level: 2, sys: "sys_fond", start: "ouverte_dessus",
	  idea: "Le passage de Gordon Ryan et de Giancarlo Bodoni : verrouiller les hanches, aplatir en demi-garde, libérer la jambe et finir au dos.",
	  steps: [
		{ e: "bodylock_engage", note: "Mains jointes derrière ses hanches, tête basse" },
		{ e: ["bodylock_demi", "bodylock_pass"] },
		{ e: ["demi_mount", "demi_knee_slice"] },
		{ e: "mount_back", note: "Il se tourne pour fuir le monté" },
		{ e: "rnc" }
	  ] },
	{ id: "wrestle_up", title: "De la garde au takedown", level: 2, sys: "sys_lutte", start: "papillon",
	  idea: "En no-gi, la garde sert aussi à se relever : on finit dessus avec les points du takedown.",
	  steps: [
		{ e: ["wrestle_up_assis", "butterfly_sweep"], note: "Il est debout, poids sur ses talons" },
		{ e: ["single_finish", "run_the_pipe"] },
		{ e: "side_mount" }
	  ] },
	{ id: "arm_drag", title: "Arm drag vers le dos", level: 2, sys: "sys_dos", start: "debout",
	  idea: "Le chemin le plus court vers le dos, cher à Marcelo Garcia : on s'assoit, on tire le bras, on monte derrière.",
	  steps: [
		{ e: "tirage_assis" },
		{ e: ["arm_drag_assis", "entree_x"], note: "Il tend un bras vers toi" },
		{ e: ["rnc", "back_armbar"] }
	  ] },
	{ id: "front_headlock", title: "Snap down et front headlock", level: 2, sys: "sys_lutte", start: "debout",
	  idea: "On tire la tête vers le bas : son cou et son dos deviennent accessibles. Guillotine, D'Arce, anaconda ou go-behind.",
	  steps: [
		{ e: "snap_down" },
		{ e: ["go_behind", "guillotine", "darce", "anaconda"], note: "Il pousse vers toi : guillotine. Il recule : go-behind." },
		{ e: "turtle_back" },
		{ e: "rnc" }
	  ] },
	{ id: "tortue", title: "Casser la tortue : crucifix ou truck", level: 3, sys: "sys_dos", start: "tortue_dessus",
	  idea: "Quand le seatbelt ne passe pas, on piège un bras (crucifix) ou une jambe (truck) pour finir quand même.",
	  steps: [
		{ e: ["crucifix_entry", "truck_entry", "turtle_back"], note: "Il serre les coudes contre les genoux" },
		{ e: ["bg_armbar_from_crucifix", "bg_rear_naked_choke_from_crucifix"] }
	  ] },
	{ id: "slx_heel", title: "SLX, ashi, saddle : le système de leg locks", level: 2, sys: "sys_legs", start: "papillon",
	  idea: "La progression des leg locks : on prend une jambe en SLX, on serre en ashi, on passe en saddle pour contrôler le genou.",
	  steps: [
		{ e: "entree_slx" },
		{ e: ["slx_ashi", "slx_sweep"], note: "Il se tient debout sur sa jambe piégée" },
		{ e: ["ashi_saddle", "straight_foot", "ashi_outside"] },
		{ e: ["inside_heel", "bg_kneebar_from_saddle"] }
	  ] },
	{ id: "5050_backside", title: "50/50 et 50/50 arrière", level: 3, sys: "sys_legs", start: "slx",
	  idea: "En 50/50, chacun peut attaquer. Quand il tourne pour cacher son talon, on le suit dans son dos.",
	  steps: [
		{ e: "slx_5050" },
		{ e: ["backside_entry", "heel_5050", "saddle_5050"], note: "Il tourne pour cacher son talon" },
		{ e: "backside_heel" }
	  ] },
	{ id: "berimbolo", title: "De La Riva, berimbolo, dos", level: 3, sys: "sys_dos", start: "ouverte_dessous",
	  idea: "Le jeu de Mikey Musumeci : crochet De La Riva, roulade sous lui, et l'on ressort dans son dos.",
	  steps: [
		{ e: "od_dlr" },
		{ e: ["berimbolo", "dlr_ankle", "dlr_trip"], note: "Il recule sa jambe crochetée" },
		{ e: ["dos_triangle", "rnc"] }
	  ] },
	{ id: "kguard", title: "K-guard : saddle ou dos", level: 3, sys: "sys_legs", start: "ouverte_dessous",
	  idea: "Une entrée moderne : depuis le côté, on passe sous sa jambe avancée et l'on choisit entre ses jambes et son dos.",
	  steps: [
		{ e: "od_kguard" },
		{ e: ["kguard_saddle", "matrix", "kguard_backside"], note: "Il défend les jambes : Matrix" },
		{ e: "inside_heel" }
	  ] },
	{ id: "defense_single", title: "Défendre le single leg", level: 1, sys: "sys_lutte", start: "single_dessous",
	  idea: "Whizzer et hanches loin d'abord ; si sa tête est mal placée, la guillotine ; en joueur de leg locks, on s'assoit sur sa jambe.",
	  steps: [
		{ e: ["single_def_limp", "single_def_guillo", "single_def_legs"], note: "Sa tête est à l'extérieur" },
		{ e: "snap_down" },
		{ e: "go_behind" }
	  ] },
	{ id: "sortie_dos", title: "Sortir du dos, finir dessus", level: 2, sys: "sys_dos", start: "dos_dessous",
	  idea: "Protéger le cou, glisser vers le côté du crochet du dessous, puis se retourner sur lui en demi-garde et passer.",
	  steps: [
		{ e: ["back_escape", "bg_turn_in_and_face"], note: "Mains au cou, épaules au sol du bon côté" },
		{ e: "demi_knee_slice" },
		{ e: "side_mount" }
	  ] }
];
