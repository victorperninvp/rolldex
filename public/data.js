/*
  Rolldex — données de départ (JJB no-gi).

  Lecture : chaque position est vue depuis TOI (« dessus » / « dessous »),
  chaque flèche est une action que TU fais. Une boucle = une soumission
  qui se termine dans la position.

  Format des descriptions : paragraphes séparés par une ligne vide,
  lignes « - » = liste, **gras**, @identifiant = lien vers une fiche.
  Ces données servent tant que rien n'a été enregistré par l'éditeur.
*/
(function () {

const U = 138, V = 138; // pas de la grille de disposition (px)

const attributes = [
	// couleurs : palette catégorielle validée (daltonisme, contraste) — variantes sombres dans app.js
	{ id: "famille", name: "Famille", scope: "node", values: [
		["f_stand", "Debout", "#f47230", "Les deux athlètes sont sur leurs pieds, ou l'un tient une jambe de l'autre."],
		["f_guard", "Garde (dessous)", "#008a17", "Tu es sur le dos ou assis et tu joues ta garde."],
		["f_pass", "Passage (dessus)", "#257de0", "Tu es au-dessus et tu dois franchir ses jambes."],
		["f_dom", "Contrôle dominant", "#ee7fac", "Tu as passé (ou contourné) ses jambes : tu contrôles et tu attaques."],
		["f_bad", "En défense", "#6a4ce2", "Position subie : priorité à la sécurité, puis à la sortie."],
		["f_legs", "Jambes (ashi)", "#00b894", "Leg entanglements : les positions du jeu de leg locks, en attaque comme en défense."]
	]},
	{ id: "type", name: "Type de transition", scope: "edge", values: [
		["t_takedown", "Takedown", "#f47230", "Amener l'adversaire au sol depuis debout et finir dessus."],
		["t_pull", "Tirage en garde", "#f2a600", "Aller au sol volontairement, sur le dos ou assis, pour jouer sa garde."],
		["t_sweep", "Sweep / relevé", "#008a17", "Renverser depuis le dessous, ou se relever (wrestle-up) pour finir dessus."],
		["t_leg", "Entrée leg lock", "#00b894", "Entrer dans un leg entanglement ou passer de l'un à l'autre."],
		["t_pass", "Passage de garde", "#257de0", "Franchir les jambes pour contrôler le buste."],
		["t_escape", "Échappement", "#6a4ce2", "Sortir d'une position subie."],
		["t_back", "Prise du dos", "#ee7fac", "Arriver dans le dos : seatbelt + crochets ou body triangle."],
		["t_sub", "Soumission", "#ec4647", "Clé ou étranglement : l'échange se termine (boucle sur la position)."],
		["t_trans", "Transition", "#8a929b", "Changement de position sans franchir de « palier » majeur."],
		["t_opp", "Action adverse", "#a07a5a", "Ce que fait l'adversaire : la position bascule contre toi. Ces flèches relient les positions subies au reste de la carte ; masquées par défaut, elles servent aux enchaînements et à la matrice."]
	]},
	{ id: "soumission", name: "Type de soumission", scope: "edge", values: [
		["s_choke", "Étranglement", "#ec4647", "Compression des carotides (sang) ou, plus rarement, de la trachée."],
		["s_arm", "Clé de bras", "#f47230", "Hyper-extension du coude (ou clé de poignet)."],
		["s_shoulder", "Clé d'épaule", "#f2a600", "Rotation de l'épaule : kimura, americana, omoplata."],
		["s_heel", "Heel hook", "#6a4ce2", "Rotation du talon qui tord le genou. Très dangereux : serrer lentement à l'entraînement. Réservé aux ceintures marron et noire en IBJJF."],
		["s_leg", "Autre leg lock", "#00b894", "Clé de cheville, kneebar, toe hold, calf slicer…"]
	]},
	{ id: "systeme", name: "Système", scope: "global", values: [
		["sys_fond", "Fondamentaux", "#257de0", "Le socle à connaître en premier."],
		["sys_lutte", "Lutte", "#f47230", "Jeu debout et wrestle-ups."],
		["sys_legs", "Leg locks", "#00b894", "Le système d'attaques de jambes."],
		["sys_dos", "Jeu de dos", "#ee7fac", "Prendre, garder et finir le dos."]
	]},
	{ id: "source", name: "Source", scope: "edge", values: [
		["o_rolldex", "Rolldex", "#257de0", "Rédigé pour Rolldex, en français."],
		["o_bjjgraph", "BJJGraph", "#f47230", "Importé de BJJGraph (bjjgraph.org, licence non commerciale) : description en partie en anglais, statistiques estimées par BJJGraph."]
	]}
];

// [id, titre, famille, [gx, gy], [systèmes], description]
const nodes = [
	["debout", "Debout", "f_stand", [3.98, 5.58], ["sys_lutte", "sys_fond"],
	 "Les deux athlètes sont debout. En no-gi, pas de saisies sur le kimono : on se bat pour les poignets, la nuque (collar tie) et les **underhooks**.\n\n- Garde basse, coudes serrés, pieds sous les hanches\n- Contrôler les poignets avant d'attaquer\n- Choisir son plan : lutter (@double_leg, @entree_single) ou tirer en garde (@tirage_assis)"],
	["clinch", "Clinch", "f_stand", [3.62, 6.6], ["sys_lutte"],
	 "Contact poitrine contre poitrine : underhooks, overhooks, 2-on-1, body lock debout. On y gagne la **position intérieure** à force de **pummel**.\n\n- Tête haute, hanches proches\n- Un underhook ouvre le dos (@arm_drag_clinch) et le body lock (@bodylock_takedown)"],
	["single", "Single leg", "f_stand", [3.71, 4.47], ["sys_lutte"],
	 "Tu tiens une jambe de l'adversaire, debout ou à genoux. Position de transit : il faut finir vite, avant son **sprawl** ou sa guillotine.\n\n- Tête collée contre son flanc, jamais devant lui\n- Finir en le faisant basculer (@run_the_pipe, @single_finish)\n- On y arrive aussi depuis le sol par un wrestle-up (@wrestle_up_assis)"],
	["fhl", "Front headlock", "f_dom", [7.89, 8.31], ["sys_lutte"],
	 "Tu contrôles la tête et un bras d'un adversaire à quatre pattes ou penché en avant, typiquement après un **sprawl** ou un @snap_down. Position clé du no-gi : guillotine, d'Arce, anaconda, ou contourner pour le dos.\n\n- Poids sur sa nuque, hanches loin de ses mains\n- Contrôler la tête ET un bras"],
	["papillon", "Garde assise / papillon", "f_guard", [6.12, 3.24], ["sys_fond"],
	 "Assis face à l'adversaire, un ou deux **crochets** papillon sous ses cuisses. La garde de base du no-gi moderne : wrestle-ups, entrées en jambes, arm drags.\n\n- Dos droit, une main sur sa nuque ou au sol\n- Rester mobile : la garde assise vit de **kuzushi**"],
	["fermee_dessous", "Garde fermée (dessous)", "f_guard", [7.28, 2.54], ["sys_fond"],
	 "Tes jambes sont croisées dans son dos. Tu contrôles la distance et tu casses sa **posture** pour attaquer.\n\n- Casser la posture : tirer la tête, remonter les genoux\n- Prendre un angle de hanches avant chaque attaque\n- En no-gi, l'**overhook** et le contrôle des poignets remplacent les saisies de manche"],
	["demi_dessous", "Demi-garde (dessous)", "f_guard", [6.37, 2.7], ["sys_fond"],
	 "Tu emprisonnes une de ses jambes entre les tiennes. Tout se joue sur l'**underhook** et le **knee shield** : sans eux, tu te fais écraser.\n\n- Sur le côté, jamais à plat sur le dos\n- Underhook : remonter (dogfight) ou prendre le dos\n- Bloquer le **crossface** avec un **frame**"],
	["slx", "Single Leg X", "f_guard", [5.26, 4.1], ["sys_legs"],
	 "Tu es au sol sous une jambe de l'adversaire debout : sa jambe entre les tiennes, son pied sous ton aisselle, un de tes pieds sur sa hanche, l'autre jambe crochetée derrière la sienne.\n\n- Transition idéale vers les leg locks (@slx_ashi) et les relevés (@slx_sweep)"],
	["x", "Garde X", "f_guard", [5.15, 2.73], [],
	 "Tu es sous l'adversaire debout, tes deux jambes croisées en X autour d'une des siennes, l'autre main contrôlant sa jambe libre. Très forte contre un adversaire qui reste debout.\n\n- Son pied contre ton épaule\n- Faire tomber en écartant (@x_sweep)"],
	["fermee_dessus", "Garde fermée (dessus)", "f_pass", [0.4, 5.31], ["sys_fond"],
	 "Tu es dans sa garde fermée. Priorité : **posture** et **base**, puis ouvrir la garde.\n\n- Dos droit, mains sur ses hanches ou ses biceps\n- Jamais un bras dedans et un bras dehors : c'est le triangle"],
	["ouverte_dessus", "Garde ouverte (dessus)", "f_pass", [0.96, 4.76], ["sys_fond"],
	 "Face à une garde ouverte (assise, papillon, shin-to-shin…). Phase de passage à distance : contrôler les jambes avant de les franchir.\n\n- Contrôler genoux ou chevilles\n- Changer d'angle plus vite qu'il ne se replace\n- Surveiller tes pieds : il va chercher les jambes"],
	["hq", "Headquarters", "f_pass", [1.2, 5.98], [],
	 "Un genou entre ses jambes, l'autre pied à l'extérieur, une de ses jambes pincée entre les tiennes. Le carrefour du passage moderne : @knee_cut, @leg_drag, @backstep.\n\n- Main sur sa hanche pour l'empêcher de tourner\n- Genou intérieur qui pince sa jambe"],
	["bodylock", "Body lock (dessus)", "f_pass", [1.48, 5.34], ["sys_lutte"],
	 "Tes bras verrouillés autour de sa taille, sous ses jambes, tête collée contre lui. Le passage du lutteur, redoutable en no-gi : on écrase les hanches avant de passer.\n\n- Mains verrouillées bas, sur ses hanches\n- Poitrine sur ses cuisses : plus de **frames** possibles"],
	["demi_dessus", "Demi-garde (dessus)", "f_pass", [1.94, 4.26], ["sys_fond"],
	 "Une de tes jambes est coincée entre les siennes. Gagner le **crossface** et l'**underhook** avant de libérer la jambe.\n\n- Le crossface lui tourne la tête : plus d'underhook pour lui\n- Hanches basses, poids sur sa poitrine"],
	["side_dessus", "Side control (dessus)", "f_dom", [5.44, 7.6], ["sys_fond"],
	 "Contrôle latéral : en travers de son buste, sa garde est passée. Stabiliser d'abord, puis attaquer ou monter.\n\n- **Crossface** + contrôle de la hanche\n- Genoux collés à lui, hanches basses\n- Il va faire un **shrimp** : bloquer la hanche"],
	["monte_dessus", "Monté (dessus)", "f_dom", [6.12, 6.94], ["sys_fond"],
	 "Assis sur son buste, genoux au sol. La position la plus dominante après le dos.\n\n- Remonter les genoux sous ses aisselles\n- Base large, mains prêtes à se poser contre son @upa"],
	["kob", "Knee on belly", "f_dom", [6.05, 8.16], [],
	 "Genou sur son ventre, l'autre jambe tendue en appui. Très mobile : on passe facilement au monté ou aux clés de bras.\n\n- Tibia en travers de son ventre\n- Poids sur le genou, pas sur les mains"],
	["ns", "North-south", "f_dom", [5.33, 8.99], [],
	 "Tête-bêche au-dessus de lui, poitrine contre sa poitrine. Contrôle très lourd, porte ouverte vers l'étranglement nord-sud (@ns_choke)."],
	["dos_dessus", "Dos (dessus)", "f_dom", [6.9, 7.47], ["sys_dos", "sys_fond"],
	 "Derrière lui, poitrine contre son dos, **seatbelt** et deux **crochets** (ou **body triangle**). La meilleure position du grappling : il ne voit pas tes attaques.\n\n- Protéger tes crochets : il va chercher à les retirer\n- Contrôler la main qui défend le cou"],
	["tortue_dessus", "Tortue (dessus)", "f_dom", [6.84, 8.58], ["sys_dos"],
	 "Il est à quatre pattes, en boule, et tu es derrière ou sur le côté. Il ne peut pas t'attaquer : prends le dos ou retourne-le.\n\n- Poids sur ses hanches\n- **Seatbelt** avant de rentrer un crochet"],
	["side_dessous", "Side control (dessous)", "f_bad", [2.93, 1.5], ["sys_fond"],
	 "Il a passé ta garde. Ne reste pas à plat : **frames** d'abord, puis créer l'espace pour remettre un genou ou remonter.\n\n- Avant-bras contre son cou, coude au sol\n- Le **shrimp** crée l'espace, le genou le prend"],
	["monte_dessous", "Monté (dessous)", "f_bad", [2.02, 1.91], ["sys_fond"],
	 "Il est assis sur toi. Coudes collés, mains protégées : ne jamais pousser bras tendus (clé de bras).\n\n- Coudes à l'intérieur de ses genoux\n- Deux sorties : @upa et @elbow_knee"],
	["dos_dessous", "Dos (dessous)", "f_bad", [3.02, 0.4], ["sys_dos", "sys_fond"],
	 "Il a pris ton dos. Priorité absolue : protéger le cou, puis retirer un **crochet**.\n\n- Menton rentré, mains devant le cou\n- Sortie : @back_escape"],
	["tortue_dessous", "Tortue (dessous)", "f_bad", [2.82, 2.88], [],
	 "À quatre pattes, coudes collés aux genoux. Position de transit : y rester, c'est offrir le dos.\n\n- Coudes contre les genoux, menton rentré\n- Sortir en se relevant (@turtle_standup) ou en roulant (@granby)"],
	["ashi", "Ashi garami", "f_legs", [3.17, 7.65], ["sys_legs"],
	 "Le leg entanglement « droit » (straight ashi) : sa jambe piégée entre tes cuisses, genou vers le haut, son pied sous ton aisselle, un de tes pieds sur sa hanche. Point de départ du système de leg locks.\n\n- Serrer les genoux, garder ses hanches loin\n- Finition de base : @straight_foot"],
	["outside", "Outside ashi", "f_legs", [1.78, 9.07], ["sys_legs"],
	 "Ta jambe du dessus passe par-dessus sa hanche, à l'extérieur de sa jambe piégée. Son genou est exposé à la rotation (@outside_heel) et à la kneebar."],
	["saddle", "Saddle (411)", "f_legs", [3.14, 8.62], ["sys_legs"],
	 "Aussi appelée inside sankaku ou honey hole : tes jambes forment un triangle autour de sa cuisse, entre ses jambes. Son genou est piégé : c'est la position la plus contrôlante des leg locks.\n\n- Finition principale : @inside_heel"],
	["5050", "50/50", "f_legs", [2.15, 7.63], ["sys_legs"],
	 "Vos jambes s'entremêlent de façon symétrique : chacun contrôle une jambe de l'autre de la même façon. Position neutre où les deux peuvent attaquer le talon.\n\n- Cacher ton talon avant d'attaquer le sien"],
	["deep_half", "Deep half (dessous)", "f_guard", [6.91, 3.81], [],
	 "Tu es sous l'adversaire, tête et épaules sous lui, enroulé autour de sa jambe avancée. Position très sûre contre l'écrasement, d'où partent de nombreux sweeps vers l'arrière.\n\n- Tête collée contre sa hanche, jamais à l'extérieur\n- Contrôler sa jambe à deux bras, tes jambes croisées sur la sienne"],
	["dogfight", "Dogfight", "f_guard", [7.58, 3.3], ["sys_lutte"],
	 "Vous êtes tous les deux sur les genoux, côte à côte, toi avec l'**underhook**. La charnière entre la demi-garde et la lutte : te relever sur un single leg, prendre le dos ou renverser.\n\n- Tête haute contre son épaule, hanches sous toi\n- Garder l'underhook face à son **overhook**"],
	["truck", "Truck", "f_dom", [8.07, 7.56], ["sys_dos", "sys_legs"],
	 "Position popularisée par le 10th Planet : depuis la tortue, tu es de côté derrière lui et tu contrôles une de ses jambes entre les tiennes. Elle mène au dos, au calf slicer et au twister.\n\n- Sa jambe verrouillée entre les tiennes, poids sur ses hanches\n- Contrôler le haut du corps avant de rouler"],
	["crucifix", "Crucifix", "f_dom", [7.54, 7.8], ["sys_dos"],
	 "Ses deux bras sont neutralisés : l'un piégé par tes jambes, l'autre contrôlé par ton bras, depuis la tortue ou le côté. Il ne peut plus défendre son cou.\n\n- Jambes croisées sur son bras, poitrine contre son dos\n- Finitions : étranglements et clés de bras"],
	["jambe_piegee", "Jambe piégée (défense)", "f_legs", [1.86, 8.43], ["sys_legs"],
	 "Il a piégé ta jambe dans un ashi. Cacher le talon, puis dégager la **knee line** avant toute rotation.\n\n- Ne pas rouler pour s'échapper tant que le genou est piégé : la rotation dans le mauvais sens blesse\n- Taper tôt : le heel hook fait mal tard"]
];

// [id, titre, départ, arrivée (null = boucle), type, difficulté, [attributs], description]
const edges = [
	// DEBOUT
	["double_leg", "Double leg", "debout", "side_dessus", "t_takedown", 2, ["sys_lutte", "sys_fond"],
	 "Changement de niveau, genou qui pénètre entre ses pieds, on enserre les deux jambes et on court à travers.\n\n- Baisser les hanches, pas la tête\n- Tête contre son flanc\n\nAtterrit souvent en demi-garde : passer ensuite (@demi_dessus)."],
	["entree_single", "Entrée single leg", "debout", "single", "t_takedown", 2, ["sys_lutte"],
	 "Changement de niveau sur une seule jambe, de préférence la jambe avancée. Remonter la jambe tout de suite, avant son **sprawl**."],
	["snap_down", "Snap down", "debout", "fhl", "t_takedown", 2, ["sys_lutte"],
	 "Tirer sa nuque vers le bas d'un coup sec quand il est penché en avant : il tombe à genoux, en front headlock. Marche très bien sur un adversaire qui charge tête basse."],
	["tirage_assis", "Tirage en garde assise", "debout", "papillon", "t_pull", 1, ["sys_fond"],
	 "S'asseoir directement devant lui en gardant un contrôle (poignet, cheville ou nuque). Le tirage le plus courant en no-gi : on évite la lutte et on démarre son jeu de garde."],
	["tirage_fermee", "Tirage en garde fermée", "debout", "fermee_dessous", "t_pull", 2, [],
	 "Saisir la nuque et un poignet, puis s'asseoir (ou sauter) en croisant les jambes dans son dos. Garder le contrôle de la tête pendant la descente. Certains règlements pénalisent un tirage sans saisie."],
	["imanari", "Imanari roll", "debout", "saddle", "t_leg", 5, ["sys_legs"],
	 "Roulade latérale qui enroule les jambes autour de sa jambe pour arriver directement en saddle. Spectaculaire : à travailler lentement avec un partenaire coopératif."],
	["pummel", "Pummel vers le clinch", "debout", "clinch", "t_trans", 1, ["sys_lutte"],
	 "Fermer la distance et gagner la **position intérieure** : passer les mains par l'intérieur pour obtenir un ou deux **underhooks**."],
	["engager_assis", "Engager un adversaire assis", "debout", "ouverte_dessus", "t_trans", 1, [],
	 "Il s'assoit en garde : rester debout, mains devant, contrôler ses jambes avant d'entrer à distance de passage."],

	// CLINCH
	["bodylock_takedown", "Body lock takedown", "clinch", "bodylock", "t_takedown", 2, ["sys_lutte"],
	 "Mains verrouillées autour de sa taille, on le colle à soi puis on le fait tomber par un crochet de jambe (outside trip) ou en pivotant. On atterrit directement en body lock au sol."],
	["arm_drag_clinch", "Arm drag → dos", "clinch", "dos_dessus", "t_back", 3, ["sys_lutte", "sys_dos"],
	 "Tirer son bras en travers de son corps pour passer derrière lui. On finit en body lock dans son dos, puis on le ramène au sol (mat return) en gardant le **seatbelt**."],
	["duck_under", "Duck under", "clinch", "dos_dessus", "t_back", 3, ["sys_lutte", "sys_dos"],
	 "Passer la tête sous son bras (souvent depuis un collar tie) pour se retrouver dans son dos. Même finition que @arm_drag_clinch : mat return puis crochets."],
	["hip_toss", "Hip toss", "clinch", "side_dessus", "t_takedown", 3, ["sys_lutte"],
	 "Projection de hanche avec contrôle de la tête ou du bras. On atterrit en contrôle latéral. Risqué : raté, il prend ton dos."],

	// SINGLE LEG
	["run_the_pipe", "Run the pipe", "single", "hq", "t_takedown", 2, ["sys_lutte"],
	 "Jambe tenue à hauteur de cheville, on court en arc en poussant son genou vers le sol : il tombe, sa jambe reste piégée. Enchaîner immédiatement sur un passage."],
	["single_finish", "Finition single leg", "single", "side_dessus", "t_takedown", 2, ["sys_lutte"],
	 "Jambe levée, crocheter ou balayer sa jambe d'appui pour le faire tomber, puis suivre au sol en écrasant ses hanches."],

	// FRONT HEADLOCK
	["guillotine", "Guillotine", "fhl", null, "t_sub", 2, ["s_choke", "sys_fond"],
	 "Avant-bras sous le menton, on remonte en serrant la nuque. Variante arm-in à coude haut (high-elbow) : son bras est piégé avec la tête. Finir en garde, ou debout en tirant vers le haut."],
	["darce", "D'Arce", "fhl", null, "t_sub", 3, ["s_choke"],
	 "Bras passé sous son aisselle puis derrière sa nuque, verrouillé sur ton propre biceps. Étranglement par compression bras-tête."],
	["anaconda", "Anaconda", "fhl", null, "t_sub", 3, ["s_choke"],
	 "L'inverse du @darce : bras passé sous son cou puis sous son aisselle, verrouillage, et roulade (gator roll) pour serrer."],
	["go_behind", "Go-behind", "fhl", "tortue_dessus", "t_trans", 2, ["sys_lutte", "sys_dos"],
	 "Il se défend sur le front headlock : lâcher la tête en gardant le bras et tourner derrière lui. Il se retrouve en tortue, toi sur son dos."],

	// GARDE FERMÉE (DESSOUS)
	["hip_bump", "Hip bump sweep", "fermee_dessous", "monte_dessus", "t_sweep", 1, ["sys_fond"],
	 "Il se redresse en posture : s'asseoir, une main au sol, passer le bras par-dessus son épaule et pousser avec la hanche pour le renverser. S'enchaîne avec la @guillotine ou la @kimura_fermee."],
	["ciseaux", "Scissor sweep", "fermee_dessous", "monte_dessus", "t_sweep", 2, ["sys_fond"],
	 "Ouvrir la garde, tibia en travers de son ventre, l'autre jambe fauche son genou pendant qu'on le tire en diagonale. En no-gi : poignet + nuque, ou un **overhook**."],
	["triangle", "Triangle", "fermee_dessous", null, "t_sub", 2, ["s_choke", "sys_fond"],
	 "Sa tête et une épaule emprisonnées entre tes jambes, un bras dedans, un bras dehors. Verrouiller la jambe derrière ton genou, couper l'angle et tirer la tête."],
	["kimura_fermee", "Kimura", "fermee_dessous", null, "t_sub", 2, ["s_shoulder", "sys_fond"],
	 "Il pose une main au sol : saisir son poignet, passer l'autre bras par-dessus son épaule et verrouiller ta propre main (figure-four). Rotation de l'épaule vers son dos."],
	["armbar_fermee", "Clé de bras", "fermee_dessous", null, "t_sub", 2, ["s_arm", "sys_fond"],
	 "Contrôler un bras, prendre l'angle avec les hanches, passer la jambe par-dessus sa tête, serrer les genoux et lever les hanches, son pouce vers le haut."],
	["arm_drag_fermee", "Arm drag → dos", "fermee_dessous", "dos_dessus", "t_back", 3, ["sys_dos"],
	 "Ouvrir la garde, tirer son bras en travers, se décaler et grimper sur son dos en rentrant les **crochets**."],
	["ouvrir_assis", "Ouvrir en garde assise", "fermee_dessous", "papillon", "t_trans", 1, [],
	 "Il casse ta garde ou tu veux changer de jeu : ouvrir les jambes et s'asseoir en gardant le contrôle de ses poignets."],

	// GARDE ASSISE / PAPILLON
	["butterfly_sweep", "Butterfly sweep", "papillon", "demi_dessus", "t_sweep", 2, ["sys_fond"],
	 "**Underhook** d'un côté, contrôle du bras de l'autre : basculer du côté du bras contrôlé et soulever avec le **crochet**. On atterrit souvent en demi-garde dessus, parfois monté."],
	["wrestle_up_assis", "Wrestle-up", "papillon", "single", "t_sweep", 2, ["sys_lutte"],
	 "S'accrocher à sa jambe (ou passer un **underhook**) et se relever pour finir sur un single leg. Le sweep roi du no-gi moderne."],
	["entree_slx", "Entrée Single Leg X", "papillon", "slx", "t_trans", 2, ["sys_legs"],
	 "Il se relève ou pousse : glisser sous une jambe, un pied sur sa hanche, l'autre jambe crochetée derrière la sienne."],
	["entree_ashi", "Entrée ashi garami", "papillon", "ashi", "t_leg", 2, ["sys_legs"],
	 "Depuis le **crochet** papillon, faire passer sa jambe entre les tiennes et la serrer en ashi garami pour attaquer les pieds."],
	["arm_drag_assis", "Arm drag → dos", "papillon", "dos_dessus", "t_back", 2, ["sys_dos", "sys_fond"],
	 "Tirer son bras en travers, se décaler sur la hanche et monter sur son dos. Le classique de la garde assise."],
	["entree_x", "Entrée garde X", "papillon", "x", "t_trans", 3, [],
	 "Il se lève : glisser sous lui en gardant un **crochet** papillon, puis croiser les jambes en X autour de sa jambe."],

	// DEMI-GARDE (DESSOUS)
	["old_school", "Old school sweep", "demi_dessous", "side_dessus", "t_sweep", 2, ["sys_fond"],
	 "Avec l'**underhook**, monter sur le côté, saisir sa cheville et pousser pour le faire rouler. On arrive au-dessus, à côté de ses jambes : stabiliser."],
	["underhook_dos", "Underhook → dos", "demi_dessous", "dos_dessus", "t_back", 3, ["sys_dos"],
	 "Avec l'**underhook**, sortir la tête, passer sur le côté et derrière lui."],
	["dogfight_up", "Monter en dogfight", "demi_dessous", "dogfight", "t_trans", 2, ["sys_lutte"],
	 "**Underhook**, sortir la tête et monter sur un genou, côte à côte avec lui."],
	["deep_entry", "Plonger en deep half", "demi_dessous", "deep_half", "t_trans", 3, [],
	 "Il t'écrase ou cherche à passer : glisser la tête sous lui et enrouler sa jambe avancée à deux bras."],

	// DOGFIGHT
	["dogfight_single", "Single leg depuis le dogfight", "dogfight", "single", "t_sweep", 2, ["sys_lutte"],
	 "Saisir sa jambe la plus proche et se relever en poussant : on finit sur un single leg debout."],
	["dogfight_back", "Prise du dos", "dogfight", "dos_dessus", "t_back", 3, ["sys_dos"],
	 "Il se penche sur ton underhook : passer derrière lui en gardant l'underhook, puis rentrer les **crochets**."],
	["kimura_demi", "Kimura", "demi_dessous", null, "t_sub", 2, ["s_shoulder"],
	 "Il pose la main pour se baser : figure-four sur son poignet et rotation. Si la clé ne passe pas, elle sert de levier pour sweeper."],
	["recompose_papillon", "Recomposer en papillon", "demi_dessous", "papillon", "t_trans", 1, ["sys_fond"],
	 "Avec le **knee shield**, créer l'espace et rentrer un deuxième **crochet** : on retrouve une garde ouverte."],
	["recompose_fermee", "Récupérer la garde fermée", "demi_dessous", "fermee_dessous", "t_trans", 1, ["sys_fond"],
	 "Sortir la jambe piégée par un **shrimp** et croiser les deux jambes dans son dos."],
	["entree_x_demi", "Entrée garde X", "demi_dessous", "x", "t_trans", 3, [],
	 "Il se relève pour passer : glisser sous lui en enroulant sa jambe, jusqu'à la garde X."],

	// SINGLE LEG X
	["slx_sweep", "Sweep SLX", "slx", "ouverte_dessus", "t_sweep", 2, [],
	 "Pousser sa hanche et crocheter derrière son genou : il tombe en arrière. Se relever (technical stand-up) en gardant sa jambe, pour passer immédiatement."],
	["slx_ashi", "Serrer en ashi garami", "slx", "ashi", "t_leg", 1, ["sys_legs"],
	 "Ramener sa jambe contre soi et serrer les genoux : on passe en ashi garami, prêt pour la @straight_foot."],
	["slx_saddle", "Inside sankaku", "slx", "saddle", "t_leg", 3, ["sys_legs"],
	 "Faire passer une jambe entre ses jambes et la croiser en triangle autour de sa cuisse : on arrive en saddle."],
	["slx_5050", "Entrée 50/50", "slx", "5050", "t_leg", 3, ["sys_legs"],
	 "Enrouler sa jambe de façon symétrique : 50/50. Attention, lui aussi peut attaquer."],
	["slx_x", "Passer en garde X", "slx", "x", "t_trans", 2, [],
	 "Il recule son poids : glisser plus sous lui et croiser les jambes en X."],

	// GARDE X
	["x_sweep", "Sweep garde X", "x", "hq", "t_sweep", 3, [],
	 "Écarter ses jambes (pousser avec la jambe de devant, tirer avec celle de derrière) pour qu'il tombe, puis se relever en gardant sa jambe : on arrive directement en position de passage."],
	["x_slx", "Passer en Single Leg X", "x", "slx", "t_trans", 1, [],
	 "Libérer une jambe et poser le pied sur sa hanche : plus simple pour attaquer les jambes."],

	// ASHI GARAMI
	["straight_foot", "Clé de cheville", "ashi", null, "t_sub", 2, ["s_leg", "sys_legs", "sys_fond"],
	 "Straight foot lock : son pied sous ton aisselle, avant-bras sous son tendon d'Achille, cambrer en tirant les coudes. Autorisée dans la plupart des règlements, débutants compris."],
	["ashi_outside", "Passer en outside ashi", "ashi", "outside", "t_leg", 2, ["sys_legs"],
	 "Faire passer la jambe du dessus par-dessus sa hanche, à l'extérieur : son genou devient vulnérable à la rotation."],
	["ashi_saddle", "Passer en saddle", "ashi", "saddle", "t_leg", 3, ["sys_legs"],
	 "Glisser une jambe entre ses jambes et la verrouiller en triangle autour de sa cuisse : inside sankaku."],
	["ashi_up", "Relevé depuis ashi", "ashi", "single", "t_sweep", 2, ["sys_lutte", "sys_legs"],
	 "Il défend la clé : se relever en gardant sa jambe (technical stand-up) pour finir en single leg."],

	// OUTSIDE ASHI
	["outside_heel", "Outside heel hook", "outside", null, "t_sub", 4, ["s_heel", "sys_legs"],
	 "Talon piégé dans le creux du coude, rotation vers l'extérieur avec tout le buste. La douleur arrive tard : serrer lentement à l'entraînement. Interdit sous la ceinture marron en IBJJF."],
	["kneebar", "Kneebar", "outside", null, "t_sub", 3, ["s_leg", "sys_legs"],
	 "Sa jambe serrée contre ta poitrine, son genou au niveau de tes hanches : cambrer pour hyper-étendre le genou."],
	["outside_saddle", "Passer en saddle", "outside", "saddle", "t_leg", 3, ["sys_legs"],
	 "Faire passer la jambe sous lui et la croiser en triangle de l'autre côté de sa jambe."],

	// SADDLE
	["inside_heel", "Inside heel hook", "saddle", null, "t_sub", 4, ["s_heel", "sys_legs"],
	 "Son genou piégé dans ton triangle, talon dans le creux du coude, rotation vers l'intérieur. La finition la plus redoutée du no-gi : serrer lentement à l'entraînement. Interdit sous la ceinture marron en IBJJF."],

	// 50/50
	["heel_5050", "Heel hook 50/50", "5050", null, "t_sub", 4, ["s_heel", "sys_legs"],
	 "Cacher ton propre talon d'abord, puis attaquer le sien. Celui qui contrôle les talons gagne la course."],
	["up_5050", "Se relever (50/50)", "5050", "ouverte_dessus", "t_sweep", 3, [],
	 "Se relever en gardant le contrôle de sa jambe : on passe au-dessus, prêt à passer."],
	["saddle_5050", "Tourner en saddle", "5050", "saddle", "t_leg", 4, ["sys_legs"],
	 "Changer d'angle et basculer la jambe pour passer de la position symétrique au saddle, plus contrôlant."],

	// JAMBE PIÉGÉE
	["clear_knee", "Dégager le genou", "jambe_piegee", "ouverte_dessus", "t_escape", 3, ["sys_legs"],
	 "Cacher le talon, pousser sur ses jambes pour sortir le genou de son entrelacs, puis se relever ou passer. Tant que la **knee line** n'est pas dégagée, ne pas tourner."],
	["counter_5050", "Contre en 50/50", "jambe_piegee", "5050", "t_leg", 3, ["sys_legs"],
	 "Enrouler sa jambe à ton tour pour arriver en 50/50 : la position redevient neutre."],

	// GARDE FERMÉE (DESSUS)
	["ouvrir_fermee", "Ouvrir la garde fermée", "fermee_dessus", "ouverte_dessus", "t_trans", 2, ["sys_fond"],
	 "**Posture** droite, mains sur ses hanches, se lever (ou genou au centre) pour décroiser ses chevilles, puis passer la garde ouverte."],

	// GARDE OUVERTE (DESSUS)
	["entree_hq", "Entrer en HQ", "ouverte_dessus", "hq", "t_trans", 1, [],
	 "Contrôler un genou, glisser ton genou entre ses jambes et piéger une jambe : la base du passage."],
	["toreando", "Toreando", "ouverte_dessus", "kob", "t_pass", 2, ["sys_fond"],
	 "Contrôler ses genoux (ou ses chevilles), pousser ses jambes sur le côté et contourner vite. Finir genou sur le ventre."],
	["bodylock_engage", "Prendre le body lock", "ouverte_dessus", "bodylock", "t_trans", 2, ["sys_lutte"],
	 "Plonger sous ses jambes et verrouiller les mains autour de sa taille avant qu'il ne place ses **frames**."],
	["leg_attack_top", "Attaque de jambes", "ouverte_dessus", "ashi", "t_leg", 3, ["sys_legs"],
	 "Il laisse traîner un pied : tomber en arrière en enroulant sa jambe pour entrer directement en ashi garami."],

	// HEADQUARTERS
	["knee_cut", "Knee cut", "hq", "side_dessus", "t_pass", 2, ["sys_fond"],
	 "Le genou traverse sa cuisse en diagonale, **crossface** ou **underhook** côté tête, hanches basses. Le passage le plus utilisé du jiu-jitsu."],
	["leg_drag", "Leg drag", "hq", "side_dessus", "t_pass", 3, [],
	 "Tirer sa jambe en travers de ton corps et la bloquer avec ta hanche : ses jambes sont sur le côté. Mène au contrôle latéral, ou au dos s'il se retourne."],
	["backstep", "Backstep", "hq", "saddle", "t_leg", 4, ["sys_legs"],
	 "Pivoter en faisant passer la jambe intérieure sous lui pour entrer en inside sankaku depuis le dessus. L'entrée favorite des spécialistes de leg locks."],

	// BODY LOCK
	["bodylock_pass", "Passage body lock", "bodylock", "side_dessus", "t_pass", 2, ["sys_lutte"],
	 "Écraser ses hanches, faire glisser ses genoux d'un côté et passer de l'autre (hip switch). Ne pas lâcher les mains avant d'être passé."],
	["bodylock_demi", "Écraser en demi-garde", "bodylock", "demi_dessus", "t_trans", 1, [],
	 "Il récupère une jambe : garder le contrôle du buste et s'installer en demi-garde dessus, sans lui laisser d'underhook."],

	// DEMI-GARDE (DESSUS)
	["demi_knee_slice", "Libérer la jambe", "demi_dessus", "side_dessus", "t_pass", 2, ["sys_fond"],
	 "**Crossface** et **underhook**, libérer le genou en le faisant glisser par-dessus sa cuisse, puis le pied."],
	["demi_mount", "Passage au monté", "demi_dessus", "monte_dessus", "t_pass", 2, [],
	 "Poids sur sa poitrine, libérer la jambe en passant directement par-dessus : on arrive monté."],
	["darce_demi", "D'Arce", "demi_dessus", null, "t_sub", 3, ["s_choke"],
	 "Il cherche l'**underhook** : passer le bras sous son aisselle et derrière sa nuque, verrouiller, libérer la jambe et serrer en tombant sur le côté."],

	// SIDE CONTROL (DESSUS)
	["side_mount", "Passer monté", "side_dessus", "monte_dessus", "t_trans", 2, ["sys_fond"],
	 "Genou glissé sur son ventre puis par-dessus, en bloquant sa hanche pour qu'il ne remette pas de genou."],
	["side_kob", "Genou sur le ventre", "side_dessus", "kob", "t_trans", 1, [],
	 "Se relever sur le genou en gardant le contrôle de ses bras : mobilité maximale."],
	["side_ns", "Tourner en north-south", "side_dessus", "ns", "t_trans", 1, [],
	 "Pivoter autour de sa tête en gardant ta poitrine collée à la sienne."],
	["kimura_side", "Kimura", "side_dessus", null, "t_sub", 2, ["s_shoulder", "sys_fond"],
	 "Son bras s'écarte du corps : figure-four sur le poignet, rotation de l'épaule."],
	["side_back", "Prise du dos", "side_dessus", "dos_dessus", "t_back", 2, ["sys_dos"],
	 "Il tourne pour fuir le contrôle : suivre en restant collé, **seatbelt**, puis rentrer les **crochets**."],

	// MONTÉ (DESSUS)
	["armbar_mount", "Clé de bras", "monte_dessus", null, "t_sub", 2, ["s_arm", "sys_fond"],
	 "Il pousse bras tendus : monter haut, isoler le bras, pivoter et s'asseoir près de son épaule en passant la jambe par-dessus sa tête."],
	["arm_triangle", "Arm triangle", "monte_dessus", null, "t_sub", 3, ["s_choke"],
	 "Sa tête et un bras coincés dans ton bras, tête contre tête, puis descendre du côté opposé au bras piégé pour serrer."],
	["mount_back", "Prise du dos", "monte_dessus", "dos_dessus", "t_back", 1, ["sys_dos", "sys_fond"],
	 "Il se tourne pour fuir le monté : lever les hanches, le laisser tourner et rentrer les **crochets**."],

	// KNEE ON BELLY
	["kob_mount", "Passer monté", "kob", "monte_dessus", "t_trans", 1, [],
	 "Glisser le genou par-dessus son ventre : du knee on belly au monté."],
	["far_armbar", "Clé de bras", "kob", null, "t_sub", 3, ["s_arm"],
	 "Il pousse ton genou : saisir le bras, pivoter autour de sa tête et s'asseoir pour l'armbar."],

	// NORTH-SOUTH
	["ns_choke", "Étranglement nord-sud", "ns", null, "t_sub", 3, ["s_choke"],
	 "Bras sous son cou, biceps contre la carotide, épaule qui écrase l'autre côté, hanches basses, puis tourner vers ses jambes."],

	// DOS (DESSUS)
	["rnc", "Mata leão (RNC)", "dos_dessus", null, "t_sub", 1, ["s_choke", "sys_dos", "sys_fond"],
	 "Bras autour du cou, coude sous le menton, main sur ton propre biceps, l'autre main derrière sa tête. Le plus fiable des étranglements."],
	["back_armbar", "Clé de bras", "dos_dessus", null, "t_sub", 3, ["s_arm", "sys_dos"],
	 "Il défend le cou à deux mains : isoler un bras, sortir la hanche et passer la jambe par-dessus sa tête."],
	["back_mount", "Passer monté", "dos_dessus", "monte_dessus", "t_trans", 2, ["sys_dos"],
	 "Il s'échappe en se mettant sur le dos : le laisser tourner et rester assis sur lui."],

	// TORTUE (DESSUS)
	["turtle_back", "Seatbelt + crochets", "tortue_dessus", "dos_dessus", "t_back", 2, ["sys_dos", "sys_fond"],
	 "Prendre le **seatbelt**, rentrer un premier **crochet**, le faire basculer et rentrer le second."],
	["turtle_fhl", "Passer devant", "tortue_dessus", "fhl", "t_trans", 1, ["sys_lutte"],
	 "Contourner sa tête et contrôler sa nuque : on retrouve les étranglements du front headlock."],
	["turtle_breakdown", "Retourner la tortue", "tortue_dessus", "side_dessus", "t_trans", 2, [],
	 "Bloquer un bras et le faire basculer sur le dos pour finir en contrôle latéral."],

	// TRUCK ET CRUCIFIX
	["truck_entry", "Entrée en truck", "tortue_dessus", "truck", "t_trans", 3, ["sys_dos"],
	 "Depuis la tortue, glisser une jambe entre les siennes et verrouiller sa jambe, puis rouler sur le côté."],
	["truck_back", "Truck → dos", "truck", "dos_dessus", "t_back", 3, ["sys_dos"],
	 "Garder le contrôle de la jambe, attraper le haut du corps et rouler pour arriver dans son dos."],
	["crucifix_entry", "Prise du crucifix", "tortue_dessus", "crucifix", "t_trans", 3, ["sys_dos"],
	 "Il est en tortue, un bras écarté : piéger ce bras avec tes jambes, contrôler l'autre, puis rouler sur le côté."],

	// SIDE CONTROL (DESSOUS)
	["shrimp_guard", "Shrimp → garde", "side_dessous", "demi_dessous", "t_escape", 2, ["sys_fond"],
	 "**Frames** contre son cou et sa hanche, **shrimp** pour créer l'espace, rentrer un genou : demi-garde, puis garde complète."],
	["side_turtle", "Se mettre en tortue", "side_dessous", "tortue_dessous", "t_escape", 1, [],
	 "**Frames**, puis tourner face au sol en ramenant les genoux sous soi. Sortie rapide, mais qui expose le dos."],
	["side_come_up", "Underhook → se relever", "side_dessous", "single", "t_escape", 3, ["sys_lutte"],
	 "Gagner l'**underhook** côté jambes, monter sur le coude puis sur un genou, et attraper une jambe."],

	// MONTÉ (DESSOUS)
	["upa", "Upa", "monte_dessous", "fermee_dessus", "t_escape", 1, ["sys_fond"],
	 "Bridge & roll : piéger un bras et le pied du même côté, pont explosif par-dessus ton épaule. Tu te retrouves dans sa garde fermée."],
	["elbow_knee", "Elbow-knee escape", "monte_dessous", "demi_dessous", "t_escape", 2, ["sys_fond"],
	 "Coude contre son genou, **shrimp** pour glisser la jambe dessous : demi-garde, puis garde."],

	// DOS (DESSOUS)
	["back_escape", "Sortie de dos", "dos_dessous", "demi_dessus", "t_escape", 3, ["sys_dos", "sys_fond"],
	 "Mains au cou, ramener les épaules au sol du côté du bras qui étrangle, retirer le **crochet** du bas, puis se retourner vers lui : on finit au-dessus, en demi-garde ou dans sa garde."],

	// TORTUE (DESSOUS)
	["granby", "Granby roll", "tortue_dessous", "papillon", "t_escape", 3, [],
	 "Rouler sur les épaules pour remettre les jambes face à lui : on récupère une garde."],
	["turtle_standup", "Se relever", "tortue_dessous", "debout", "t_escape", 2, ["sys_lutte"],
	 "Contrôler ses mains, monter sur un pied, puis se relever face à lui (ou sit-out pour se dégager)."]
];

const definitions = [
	["underhook", ["underhooks"], "Bras passé sous l'aisselle de l'adversaire, main sur son dos. Donne le contrôle de son buste et l'accès au dos."],
	["overhook", ["overhooks", "whizzer"], "Bras qui enserre celui de l'adversaire par-dessus. Défense contre l'underhook (whizzer) et contrôle en garde fermée."],
	["frame", ["frames"], "Structure osseuse (avant-bras, tibia) posée contre l'adversaire pour garder la distance sans pousser avec les muscles."],
	["crossface", [], "Épaule ou avant-bras en travers du visage de l'adversaire, qui lui tourne la tête à l'opposé et lui retire l'underhook."],
	["seatbelt", [], "Contrôle du dos : un bras par-dessus l'épaule, l'autre sous l'aisselle, mains jointes sur sa poitrine, comme une ceinture de sécurité."],
	["crochet", ["crochets", "hook", "hooks"], "Pied crocheté à l'intérieur de la cuisse de l'adversaire (prise du dos) ou sous elle (garde papillon)."],
	["body triangle", [], "Jambes en triangle autour de la taille de l'adversaire depuis le dos. Plus solide que deux crochets."],
	["shrimp", ["hip escape"], "Mouvement de hanche au sol : on pousse sur un pied pour déplacer les hanches et créer de l'espace."],
	["base", [], "Stabilité : capacité à ne pas se faire renverser (appuis larges, centre de gravité bas)."],
	["posture", [], "Alignement du dos et de la tête. La garder empêche les attaques en garde ; la casser est la première étape pour attaquer."],
	["kuzushi", [], "Déséquilibre de l'adversaire, préalable à tout sweep ou projection."],
	["knee line", ["ligne du genou"], "Le genou de la jambe attaquée. Tant qu'il est piégé entre les jambes de l'attaquant, le leg lock est dangereux : le dégager est la priorité en défense."],
	["sprawl", [], "Défense de lutte : jeter les jambes en arrière et écraser les hanches sur l'adversaire qui attaque les jambes."],
	["pummel", [], "Échange de bras dans le clinch pour gagner les underhooks en passant la main par l'intérieur."],
	["knee shield", [], "Tibia en travers du ventre ou de la poitrine de l'adversaire, depuis la demi-garde, pour le tenir à distance."],
	["position intérieure", ["inside position"], "Mains ou genoux à l'intérieur de ceux de l'adversaire : c'est contrôler la distance et les angles."],
	["wrestle-up", ["wrestle-ups"], "Se relever depuis la garde en s'accrochant à l'adversaire (souvent sur un single leg) pour finir dessus."]
];

// ---- mise au format complet -------------------------------------------------

// Noms anglais (ceux qu'on entend sur les tapis et dans les instructionnels)
// ===== v0.6 : nouvelles positions, techniques et actions de l'adversaire =====
// Les actions de l'adversaire (type « t_opp ») relient les positions subies au reste du graphe :
// grâce à elles, chaque position mène à toutes les autres.
nodes.push(
	["ouverte_dessous", "Garde ouverte (dessous)", "f_guard", [5.6, 2.9], ["sys_fond"],
	 "Tu es sur le dos ou sur une hanche, les pieds actifs sur ses hanches, ses biceps ou ses jambes. Le carrefour des gardes ouvertes : De La Riva, K-guard, SLX, garde assise.\n\n- Toujours au moins un pied entre vous (un « cadre »)\n- Si il contourne tes jambes, rentrer les genoux et retourner face à lui\n- Il cherche à passer (@adv_pass) : ta réponse est de changer de garde avant qu'il ne fixe tes hanches"],
	["dlr", "De La Riva", "f_guard", [4.9, 2.55], [],
	 "Ta jambe s'enroule par l'extérieur autour de sa jambe avancée, le pied crocheté à l'intérieur de sa cuisse. Tu tiens sa cheville ou son talon du même côté.\n\n- Le crochet tire son genou vers l'extérieur et le déséquilibre\n- Mène au @berimbolo, aux renversements et aux clés de cheville (@dlr_ankle)"],
	["rdlr", "De La Riva inversée", "f_guard", [4.55, 3.3], [],
	 "Le crochet passe par l'intérieur de sa jambe avancée, ton genou bloque son genou. Une garde défensive contre le knee cut, qui ouvre la porte du K-guard et du dos.\n\n- Ton genou contre l'intérieur de son genou : c'est ce qui bloque le passage\n- Suite logique : @rdlr_kguard ou @kiss_dragon"],
	["kguard", "K-guard", "f_guard", [4.25, 4.05], ["sys_legs"],
	 "Sur le côté, une jambe sous sa jambe avancée (comme une SLX inversée), l'autre jambe libre. Ta position dessine un « K ». Entrée rapide vers la saddle, le 50/50 arrière ou le dos.\n\n- Tes hanches passent sous lui, pas à côté\n- Finitions visées : @inside_heel par @kguard_saddle, ou le dos par la @matrix"],
	["knee_shield", "Knee shield (Z-guard)", "f_guard", [6.95, 2.0], [],
	 "Demi-garde où ton genou du dessus se place contre sa poitrine ou sa hanche, comme un bouclier. Il ne peut pas t'écraser : tu gardes la distance pour te relever ou attaquer les jambes.\n\n- Tibia en travers de son ventre, pas à plat\n- Main sur sa nuque ou underhook pour gérer sa posture\n- Le jeu de garde de Craig Jones s'appuie sur cette position"],
	["smount", "S-mount", "f_dom", [5.95, 7.35], ["sys_fond"],
	 "Monté haut et de travers : un genou contre son oreille, l'autre pied sous son épaule, ton corps dessine un « S ». Son bras proche est isolé : c'est la position reine de l'armbar.\n\n- Monter depuis le monté quand il pousse ou se tourne\n- Finition : @smount_armbar ; s'il se tourne, @smount_back"],
	["kesa", "Kesa gatame", "f_dom", [5.0, 7.95], ["sys_fond"],
	 "Le contrôle de judo : assis à côté de lui, ton bras autour de son cou, son bras coincé sous ton aisselle. Très lourd et très stable, peu utilisé en jiu-jitsu mais redoutable avec un passé de judo.\n\n- Hanches basses, jambes écartées pour la base\n- Finitions : @kesa_armlock, ou passer au monté (@kesa_mount)"],
	["backside_5050", "50/50 arrière", "f_legs", [1.35, 8.05], ["sys_legs"],
	 "Variante du 50/50 où tu as tourné dans son dos : son talon est exposé et il ne peut plus te contre-attaquer. Position de leg lock très contrôlante.\n\n- Garder son genou serré entre tes cuisses\n- Finition : @backside_heel"],
	["fhl_dessous", "Front headlock (dessous)", "f_bad", [1.55, 1.05], ["sys_lutte"],
	 "Il contrôle ta tête par devant, souvent après un snap down ou un tir raté. Ton cou est exposé (guillotine, D'Arce, anaconda) et il peut tourner dans ton dos.\n\n- Tête haute, mains qui contrôlent ses poignets\n- Ne pas rester à genoux : se relever (@fhl_def_up), s'asseoir en garde (@fhl_def_sit) ou contre-attaquer une jambe (@fhl_def_single)"],
	["single_dessous", "Single leg (défense)", "f_bad", [1.2, 2.35], ["sys_lutte"],
	 "Il tient une de tes jambes. Tant que tu restes debout et équilibré, rien n'est perdu.\n\n- Whizzer, hanches loin, sur un pied\n- Sorties : @single_def_limp, @single_def_guillo ou contre en leg lock (@single_def_legs)"]
);

edges.push(
	// GARDE OUVERTE
	["od_dlr", "Crochet De La Riva", "ouverte_dessous", "dlr", "t_trans", 1, [],
	 "Enrouler ta jambe autour de sa jambe avancée, pied crocheté à l'intérieur de sa cuisse, main sur sa cheville."],
	["od_rdlr", "Entrée De La Riva inversée", "ouverte_dessous", "rdlr", "t_trans", 2, [],
	 "Quand il avance le genou pour un knee cut : glisser ton tibia par l'intérieur de sa jambe et crocheter."],
	["od_kguard", "Entrée K-guard", "ouverte_dessous", "kguard", "t_leg", 3, ["sys_legs"],
	 "Se mettre sur le côté et glisser une jambe sous sa jambe avancée, les hanches sous lui."],
	["od_slx", "Entrée Single Leg X", "ouverte_dessous", "slx", "t_leg", 2, ["sys_legs"],
	 "Pied sur sa hanche, l'autre jambe passe entre ses jambes : sa jambe avancée se retrouve piégée en X."],
	["od_assis", "S'asseoir (garde assise)", "ouverte_dessous", "papillon", "t_trans", 1, [],
	 "Se redresser sur une main, crochets papillon : on passe d'une garde « couchée » à une garde « assise », plus mobile pour lutter."],
	["od_fermee", "Fermer la garde", "ouverte_dessous", "fermee_dessous", "t_trans", 1, [],
	 "Quand il entre dans ta zone, croiser les chevilles dans son dos."],
	["od_triangle", "Triangle", "ouverte_dessous", null, "t_sub", 3, ["s_choke"],
	 "Un bras dedans, un bras dehors : tirer sa tête, verrouiller le triangle avec les jambes, couper l'angle.\n\n- S'il recule le bras, l'armbar est là"],
	["od_up", "Se relever sur un single", "ouverte_dessous", "single", "t_sweep", 2, ["sys_lutte"],
	 "Technical stand-up : une main au sol derrière toi, la jambe opposée en base, et tu te relèves directement sur sa jambe avancée."],
	["tripod", "Sweep tripod", "ouverte_dessous", "ouverte_dessus", "t_sweep", 2, [],
	 "Un pied derrière sa cheville, l'autre pousse sa hanche : il tombe assis et tu te relèves dans ses jambes."],
	["papillon_ouverte", "S'allonger en garde ouverte", "papillon", "ouverte_dessous", "t_trans", 1, [],
	 "Quand il presse vers l'avant, se laisser aller sur le dos en gardant les pieds en cadre."],
	["omoplata", "Omoplata", "fermee_dessous", null, "t_sub", 3, ["s_shoulder"],
	 "Pivoter sur le côté, faire passer ta jambe devant son visage et coincer son bras sous ta cuisse. Clé d'épaule, mais aussi un excellent sweep s'il roule.\n\n- S'il garde la posture : enchaîner @triangle ou @armbar_fermee"],
	["guillotine_fermee", "Guillotine", "fermee_dessous", null, "t_sub", 2, ["s_choke"],
	 "Il baisse la tête pour casser ta posture ou écraser tes hanches : bras autour du cou, main dans la main, et tu ouvres la garde pour serrer sur le côté."],
	// DE LA RIVA, RDLR, K-GUARD
	["berimbolo", "Berimbolo", "dlr", "dos_dessus", "t_back", 4, ["sys_dos"],
	 "Depuis la De La Riva, rouler sous lui en gardant le crochet : ses hanches basculent et tu remontes dans son dos.\n\n- Le crochet ne doit jamais lâcher\n- Signature de Mikey Musumeci"],
	["dlr_trip", "Sweep De La Riva", "dlr", "ouverte_dessus", "t_sweep", 2, [],
	 "Tirer sa cheville, pousser l'arrière de son genou avec le crochet : il tombe et tu te relèves sur lui."],
	["dlr_rdlr", "Passer en DLR inversée", "dlr", "rdlr", "t_trans", 1, [],
	 "Il tourne le genou vers l'intérieur pour casser ta DLR : basculer le crochet de l'autre côté."],
	["dlr_ankle", "Ashi depuis la De La Riva", "dlr", "ashi", "t_leg", 3, ["sys_legs"],
	 "Garder le crochet, s'asseoir de côté et piéger sa jambe : c'est l'entrée de la clé de cheville « butterfly ashi » qui a rendu Musumeci célèbre."],
	["kiss_dragon", "Kiss of the Dragon", "rdlr", "dos_dessus", "t_back", 4, ["sys_dos"],
	 "Depuis la DLR inversée, plonger entre ses jambes et remonter dans son dos."],
	["rdlr_kguard", "DLR inversée vers K-guard", "rdlr", "kguard", "t_leg", 2, ["sys_legs"],
	 "Pivoter sur le côté et glisser la jambe libre sous sa jambe avancée."],
	["kguard_saddle", "K-guard vers saddle", "kguard", "saddle", "t_leg", 3, ["sys_legs"],
	 "Faire passer ta jambe du dessus de l'autre côté de sa hanche et verrouiller le triangle de jambes autour de sa cuisse."],
	["matrix", "Matrix", "kguard", "dos_dessus", "t_back", 4, ["sys_dos", "sys_legs"],
	 "Depuis le K-guard, rouler sous lui pour remonter dans son dos, souvent quand il défend les jambes."],
	["kguard_backside", "K-guard vers 50/50 arrière", "kguard", "backside_5050", "t_leg", 3, ["sys_legs"],
	 "Tourner derrière sa jambe en gardant son genou piégé."],
	// KNEE SHIELD
	["demi_ks", "Knee shield", "demi_dessous", "knee_shield", "t_trans", 1, [],
	 "Avant qu'il ne t'écrase, placer ton genou du dessus contre sa poitrine."],
	["ks_dogfight", "Knee shield vers dogfight", "knee_shield", "dogfight", "t_trans", 2, ["sys_lutte"],
	 "Le bouclier crée l'espace : prendre l'underhook et monter sur les genoux."],
	["ks_slx", "Shin-to-shin vers SLX", "knee_shield", "slx", "t_leg", 2, ["sys_legs"],
	 "Il se relève pour passer : tibia contre son tibia, glisser dessous et piéger sa jambe en X."],
	["ks_guillotine", "Guillotine (arm-in)", "knee_shield", null, "t_sub", 3, ["s_choke"],
	 "Il plonge la tête : encercler tête et bras, garder le bouclier pour l'empêcher d'avancer et serrer."],
	// S-MOUNT ET KESA
	["mount_smount", "Monter en S-mount", "monte_dessus", "smount", "t_trans", 2, [],
	 "Il pousse sur ta poitrine ou se met sur le côté : glisser un genou sous son épaule et monter haut."],
	["smount_armbar", "Armbar (S-mount)", "smount", null, "t_sub", 2, ["s_arm"],
	 "Pivoter, passer la jambe devant son visage et tomber en arrière en serrant les genoux."],
	["smount_back", "S-mount vers le dos", "smount", "dos_dessus", "t_back", 2, ["sys_dos"],
	 "Il se tourne pour protéger le bras : il t'offre son dos, crochets et seatbelt."],
	["side_kesa", "Passer en kesa", "side_dessus", "kesa", "t_trans", 1, [],
	 "Pivoter les hanches vers sa tête, bras autour du cou, son bras sous ton aisselle."],
	["kesa_armlock", "Clé de bras (kesa)", "kesa", null, "t_sub", 3, ["s_arm"],
	 "Son bras piégé passe sur ta cuisse : pousser son poignet vers le bas pour étendre le coude."],
	["kesa_mount", "Kesa vers monté", "kesa", "monte_dessus", "t_trans", 2, [],
	 "Glisser le genou sur son ventre et passer la jambe de l'autre côté."],
	// 50/50 ARRIÈRE
	["backside_entry", "Rotation 50/50 arrière", "5050", "backside_5050", "t_leg", 3, ["sys_legs"],
	 "Il tourne pour cacher son talon : suivre la rotation et passer derrière sa jambe."],
	["backside_heel", "Heel hook (50/50 arrière)", "backside_5050", null, "t_sub", 4, ["sys_legs", "s_heel"],
	 "Son talon est exposé et il ne peut plus attaquer le tien. Serrer lentement à l'entraînement."],
	["backside_saddle", "50/50 arrière vers saddle", "backside_5050", "saddle", "t_leg", 3, ["sys_legs"],
	 "Croiser tes jambes de l'autre côté de sa hanche pour former le triangle de la saddle."],
	// DÉFENSES DEBOUT
	["fhl_def_up", "Remonter la tête", "fhl_dessous", "debout", "t_escape", 2, ["sys_lutte"],
	 "Contrôler ses poignets, remettre les pieds sous toi et relever la tête en reculant les hanches."],
	["fhl_def_sit", "S'asseoir en garde", "fhl_dessous", "papillon", "t_escape", 2, [],
	 "Faire tomber les hanches sous toi et s'asseoir : sa prise sur la tête perd son angle et tu retrouves ta garde."],
	["fhl_def_single", "Single leg de contre", "fhl_dessous", "single", "t_escape", 3, ["sys_lutte"],
	 "Pendant qu'il se repositionne, attraper une jambe et y coller la tête."],
	["single_def_limp", "Whizzer et jambe morte", "single_dessous", "debout", "t_escape", 2, ["sys_lutte"],
	 "Whizzer sur son bras, hanches loin, et tu retires la jambe en la laissant « morte » (limp leg)."],
	["single_def_guillo", "Guillotine de contre", "single_dessous", null, "t_sub", 3, ["s_choke"],
	 "Sa tête est à l'extérieur de ta jambe : encercler le cou et tirer la garde ou rester debout pour serrer."],
	["single_def_legs", "Contre en leg lock", "single_dessous", "ashi", "t_leg", 3, ["sys_legs"],
	 "S'asseoir et piéger la jambe qui porte son poids : la défense préférée des joueurs de leg locks."],
	// DEBOUT ET HAUT
	["ankle_pick", "Ankle pick", "debout", "ouverte_dessus", "t_takedown", 3, ["sys_lutte"],
	 "Snap de la tête pour qu'il recule le poids, puis ramasser sa cheville : il s'assoit et tu restes debout dans ses jambes."],
	["osoto", "O-soto gari", "clinch", "side_dessus", "t_takedown", 2, ["sys_lutte"],
	 "Projection de judo : casser son équilibre vers l'arrière et faucher sa jambe d'appui avec la tienne. Une arme de Ffion Davies."],
	["degage", "Se désengager", "ouverte_dessus", "debout", "t_trans", 1, [],
	 "Reculer hors de portée de ses jambes pour revenir debout et relancer la lutte."],
	["dos_triangle", "Triangle de dos", "dos_dessus", null, "t_sub", 4, ["s_choke", "sys_dos"],
	 "Depuis le dos, piéger un bras dans un triangle de jambes autour de son cou ; s'il défend, l'armbar suit."],
	// ACTIONS DE L'ADVERSAIRE (vues depuis toi)
	["adv_takedown", "Il te projette", "debout", "side_dessous", "t_opp", 2, [],
	 "Il réussit un @double_leg ou un single : tu tombes sur le dos.\n\n- Tourner tout de suite vers la tortue ou caler les genoux pour la demi-garde"],
	["adv_pull_closed", "Il tire la garde fermée", "debout", "fermee_dessus", "t_opp", 1, [],
	 "Il saute ou s'assoit en croisant les jambes autour de toi. Garder la posture droite."],
	["adv_snap", "Il te snap down", "debout", "fhl_dessous", "t_opp", 2, [],
	 "Il tire ta tête vers le bas : tu te retrouves en front headlock (@snap_down vu de son côté)."],
	["adv_single", "Il attrape ta jambe", "debout", "single_dessous", "t_opp", 2, [],
	 "Il entre sur un single leg (@entree_single de son côté)."],
	["adv_sprawl", "Il sprawl sur ton tir", "single", "fhl_dessous", "t_opp", 2, [],
	 "Ton single est stoppé : il recule les hanches, écrase et prend ta tête."],
	["adv_clinch_back", "Il passe dans ton dos", "clinch", "dos_dessous", "t_opp", 3, [],
	 "Arm drag ou duck under de sa part : protéger le cou, puis le retirer de ta hanche."],
	["adv_single_finish", "Il finit le single", "single_dessous", "side_dessous", "t_opp", 2, [],
	 "Il te fait tomber sur sa prise : tourner vers la tortue ou la demi-garde avant qu'il ne s'installe."],
	["adv_fhl_back", "Il tourne derrière", "fhl_dessous", "dos_dessous", "t_opp", 3, [],
	 "Depuis le front headlock, il fait le tour (@go_behind) et prend ton dos."],
	["adv_open_guard", "Il ouvre ta garde", "fermee_dessous", "ouverte_dessous", "t_opp", 2, [],
	 "Il se relève et ouvre tes chevilles (@ouvrir_fermee de son côté). Garder les pieds actifs."],
	["adv_pass", "Il passe ta garde", "ouverte_dessous", "side_dessous", "t_opp", 2, [],
	 "Knee cut, toréando, leg drag : il contourne tes jambes. Défendre avant qu'il ne fixe tes hanches au sol."],
	["adv_flatten", "Il t'aplatit en demi-garde", "papillon", "demi_dessous", "t_opp", 2, [],
	 "Il écrase ta garde assise avec un body lock. Caler un knee shield ou un underhook tout de suite."],
	["adv_half_pass", "Il passe ta demi-garde", "demi_dessous", "side_dessous", "t_opp", 2, [],
	 "Il libère sa jambe (@demi_knee_slice de son côté)."],
	["adv_half_mount", "Il monte", "demi_dessous", "monte_dessous", "t_opp", 3, [],
	 "Il dégage sa jambe et passe directement au monté (@demi_mount)."],
	["adv_half_sweep", "Il te renverse (demi-garde)", "demi_dessus", "side_dessous", "t_opp", 2, [],
	 "Underhook et old school sweep de sa part. Ne pas laisser son underhook s'installer."],
	["adv_half_back", "Il prend ton dos (demi-garde)", "demi_dessus", "dos_dessous", "t_opp", 3, [],
	 "Son underhook l'emmène derrière toi (@underhook_dos de son côté)."],
	["adv_cg_sweep", "Il te renverse (garde fermée)", "fermee_dessus", "monte_dessous", "t_opp", 2, [],
	 "Hip bump ou ciseaux : tu atterris sous le monté. Garder les mains au sol en posture."],
	["adv_og_sweep", "Il te renverse (garde ouverte)", "ouverte_dessus", "demi_dessous", "t_opp", 2, [],
	 "Sweep papillon ou tripod de sa part : tu tombes sur le côté, il atterrit dans ta demi-garde."],
	["adv_leg_entry", "Il entre dans tes jambes", "ouverte_dessus", "jambe_piegee", "t_opp", 2, [],
	 "Il piège ta jambe dans un ashi. Cacher le talon, dégager la knee line."],
	["adv_wrestle_up", "Il se relève sur ta jambe", "ouverte_dessus", "single_dessous", "t_opp", 2, [],
	 "Wrestle-up de sa part : il se relève sur un single."],
	["adv_recover_half", "Il récupère la demi-garde", "side_dessus", "demi_dessus", "t_opp", 2, [],
	 "Il crevette et remet une jambe entre vous (@shrimp_guard de son côté)."],
	["adv_turtle", "Il se met en tortue", "side_dessus", "tortue_dessus", "t_opp", 1, [],
	 "Il tourne face au sol pour éviter le monté. Seatbelt et crochets."],
	["adv_mount_escape", "Il sort du monté", "monte_dessus", "demi_dessus", "t_opp", 2, [],
	 "Elbow-knee de sa part : il récupère une demi-garde. Monter haut pour l'en empêcher."],
	["adv_upa", "Il te renverse (upa)", "monte_dessus", "fermee_dessous", "t_opp", 2, [],
	 "Il bloque ton bras et ta jambe d'un côté et pont : tu roules dans sa garde."],
	["adv_back_escape", "Il s'échappe du dos", "dos_dessus", "demi_dessous", "t_opp", 3, [],
	 "Il retire un crochet et tourne vers toi : il se retrouve sur toi en demi-garde."],
	["adv_granby", "Il roule en garde", "tortue_dessus", "ouverte_dessus", "t_opp", 2, [],
	 "Granby roll de sa part : il revient face à toi en garde."],
	["adv_standup", "Il se relève", "tortue_dessus", "debout", "t_opp", 2, [],
	 "Il se relève depuis la tortue : retour à la lutte."],
	["adv_ashi_pass", "Il dégage et passe", "ashi", "side_dessous", "t_opp", 3, [],
	 "Il libère sa jambe et passe ta garde pendant que tu attaques. Garder les genoux serrés sur sa jambe."],
	["adv_saddle_escape", "Il s'extrait de la saddle", "saddle", "ouverte_dessous", "t_opp", 3, [],
	 "Il libère sa jambe : tu te retrouves en garde, lui debout."]
);

const EN = { "debout": "Standing", "clinch": "Clinch", "single": "Single Leg", "fhl": "Front Headlock", "papillon": "Seated / Butterfly Guard", "fermee_dessous": "Closed Guard (bottom)", "demi_dessous": "Half Guard (bottom)", "slx": "Single Leg X", "x": "X-Guard", "fermee_dessus": "Closed Guard (top)", "ouverte_dessus": "Open Guard (top)", "hq": "Headquarters", "bodylock": "Body Lock (top)", "demi_dessus": "Half Guard (top)", "side_dessus": "Side Control (top)", "monte_dessus": "Mount (top)", "kob": "Knee on Belly", "ns": "North-South", "dos_dessus": "Back Control", "tortue_dessus": "Turtle (top)", "side_dessous": "Side Control (bottom)", "monte_dessous": "Mount (bottom)", "dos_dessous": "Back Taken", "tortue_dessous": "Turtle (bottom)", "ashi": "Ashi Garami", "outside": "Outside Ashi", "saddle": "Saddle (411)", "5050": "50/50", "deep_half": "Deep Half (bottom)", "dogfight": "Dogfight", "truck": "Truck", "crucifix": "Crucifix", "jambe_piegee": "Leg Entangled (defending)", "double_leg": "Double Leg", "entree_single": "Single Leg Entry", "snap_down": "Snap Down", "tirage_assis": "Guard Pull (seated)", "tirage_fermee": "Pull Closed Guard", "imanari": "Imanari Roll", "pummel": "Pummel to Clinch", "engager_assis": "Engage Seated Opponent", "bodylock_takedown": "Body Lock Takedown", "arm_drag_clinch": "Arm Drag to Back", "duck_under": "Duck Under", "hip_toss": "Hip Toss", "run_the_pipe": "Run the Pipe", "single_finish": "Single Leg Finish", "guillotine": "Guillotine", "darce": "D'Arce Choke", "anaconda": "Anaconda Choke", "go_behind": "Go-Behind", "hip_bump": "Hip Bump Sweep", "ciseaux": "Scissor Sweep", "triangle": "Triangle Choke", "kimura_fermee": "Kimura", "armbar_fermee": "Armbar", "arm_drag_fermee": "Arm Drag to Back", "ouvrir_assis": "Open to Seated Guard", "butterfly_sweep": "Butterfly Sweep", "wrestle_up_assis": "Wrestle Up", "entree_slx": "Single Leg X Entry", "entree_ashi": "Ashi Garami Entry", "arm_drag_assis": "Arm Drag to Back", "entree_x": "X-Guard Entry", "old_school": "Old School Sweep", "underhook_dos": "Underhook to Back", "dogfight_up": "Come Up to Dogfight", "deep_entry": "Deep Half Entry", "dogfight_single": "Single Leg from Dogfight", "dogfight_back": "Back Take from Dogfight", "kimura_demi": "Kimura", "recompose_papillon": "Recover Butterfly Guard", "recompose_fermee": "Recover Closed Guard", "entree_x_demi": "X-Guard Entry", "slx_sweep": "Single Leg X Sweep", "slx_ashi": "Tighten to Ashi Garami", "slx_saddle": "Inside Sankaku Entry", "slx_5050": "50/50 Entry", "slx_x": "SLX to X-Guard", "x_sweep": "X-Guard Sweep", "x_slx": "X-Guard to Single Leg X", "straight_foot": "Straight Ankle Lock", "ashi_outside": "Switch to Outside Ashi", "ashi_saddle": "Switch to Saddle", "ashi_up": "Wrestle Up from Ashi", "outside_heel": "Outside Heel Hook", "kneebar": "Kneebar", "outside_saddle": "Switch to Saddle", "inside_heel": "Inside Heel Hook", "heel_5050": "50/50 Heel Hook", "up_5050": "Extract and Stand Up", "saddle_5050": "Rotate to Saddle", "clear_knee": "Clear the Knee Line", "counter_5050": "Counter to 50/50", "ouvrir_fermee": "Open the Closed Guard", "entree_hq": "Enter Headquarters", "toreando": "Toreando Pass", "bodylock_engage": "Lock the Body Lock", "leg_attack_top": "Leg Attack from Top", "knee_cut": "Knee Cut Pass", "leg_drag": "Leg Drag Pass", "backstep": "Backstep", "bodylock_pass": "Body Lock Pass", "bodylock_demi": "Flatten to Half Guard", "demi_knee_slice": "Knee Slice (free the leg)", "demi_mount": "Half Guard to Mount", "darce_demi": "D'Arce Choke", "side_mount": "Side Control to Mount", "side_kob": "Knee on Belly", "side_ns": "Rotate to North-South", "kimura_side": "Kimura", "side_back": "Back Take", "armbar_mount": "Armbar from Mount", "arm_triangle": "Arm Triangle", "mount_back": "Gift Wrap to Back", "kob_mount": "KOB to Mount", "far_armbar": "Far-Side Armbar", "ns_choke": "North-South Choke", "rnc": "Rear Naked Choke", "back_armbar": "Armbar from Back", "back_mount": "Back to Mount", "turtle_back": "Seatbelt and Hooks", "turtle_fhl": "Go to Front Headlock", "turtle_breakdown": "Turtle Breakdown", "truck_entry": "Truck Entry", "truck_back": "Truck to Back", "crucifix_entry": "Crucifix Entry", "shrimp_guard": "Shrimp to Guard", "side_turtle": "Turn to Turtle", "side_come_up": "Underhook and Come Up", "upa": "Upa (Bridge and Roll)", "elbow_knee": "Elbow-Knee Escape", "back_escape": "Back Escape", "granby": "Granby Roll", "turtle_standup": "Technical Stand-Up" };

Object.assign(EN, {"ouverte_dessous": "Open Guard (bottom)", "dlr": "De La Riva Guard", "rdlr": "Reverse De La Riva", "kguard": "K-Guard", "knee_shield": "Knee Shield (Z-Guard)", "smount": "S-Mount", "kesa": "Kesa Gatame (Scarf Hold)", "backside_5050": "Backside 50/50", "fhl_dessous": "Front Headlock (defending)", "single_dessous": "Single Leg (defending)", "od_dlr": "De La Riva Hook", "od_rdlr": "Reverse De La Riva Entry", "od_kguard": "K-Guard Entry", "od_slx": "Single Leg X Entry", "od_assis": "Sit Up to Seated Guard", "od_fermee": "Close the Guard", "od_triangle": "Triangle Choke", "od_up": "Technical Stand-Up to Single", "tripod": "Tripod Sweep", "papillon_ouverte": "Lie Back to Open Guard", "omoplata": "Omoplata", "guillotine_fermee": "Guillotine", "berimbolo": "Berimbolo", "dlr_trip": "De La Riva Trip", "dlr_rdlr": "Switch to Reverse DLR", "dlr_ankle": "Butterfly Ashi Entry", "kiss_dragon": "Kiss of the Dragon", "rdlr_kguard": "RDLR to K-Guard", "kguard_saddle": "K-Guard to Saddle", "matrix": "Matrix Back Take", "kguard_backside": "K-Guard to Backside 50/50", "demi_ks": "Build the Knee Shield", "ks_dogfight": "Knee Shield to Dogfight", "ks_slx": "Shin to Shin to SLX", "ks_guillotine": "Arm-In Guillotine", "mount_smount": "Climb to S-Mount", "smount_armbar": "S-Mount Armbar", "smount_back": "S-Mount to Back", "side_kesa": "Switch to Kesa", "kesa_armlock": "Kesa Armlock", "kesa_mount": "Kesa to Mount", "backside_entry": "Backside 50/50 Rotation", "backside_heel": "Backside 50/50 Heel Hook", "backside_saddle": "Backside to Saddle", "fhl_def_up": "Head Up and Stand", "fhl_def_sit": "Sit to Guard", "fhl_def_single": "Counter Single Leg", "single_def_limp": "Whizzer and Limp Leg", "single_def_guillo": "Counter Guillotine", "single_def_legs": "Counter to Leg Entanglement", "ankle_pick": "Ankle Pick", "osoto": "Osoto Gari", "degage": "Disengage to Standing", "dos_triangle": "Back Triangle", "adv_takedown": "Taken Down", "adv_pull_closed": "He Pulls Closed Guard", "adv_snap": "Snapped Down", "adv_single": "Leg Caught", "adv_sprawl": "Shot Sprawled", "adv_clinch_back": "Back Taken from Clinch", "adv_single_finish": "Single Leg Finished", "adv_fhl_back": "Spun Behind", "adv_open_guard": "Guard Opened", "adv_pass": "Guard Passed", "adv_flatten": "Flattened to Half Guard", "adv_half_pass": "Half Guard Passed", "adv_half_mount": "Mounted", "adv_half_sweep": "Swept from Half Guard", "adv_half_back": "Back Taken from Half Guard", "adv_cg_sweep": "Swept from Closed Guard", "adv_og_sweep": "Swept from Open Guard", "adv_leg_entry": "Leg Entangled", "adv_wrestle_up": "He Wrestles Up", "adv_recover_half": "Half Guard Recovered", "adv_turtle": "He Turtles", "adv_mount_escape": "Mount Escaped", "adv_upa": "Bridged Over", "adv_back_escape": "Back Escaped", "adv_granby": "He Granbys to Guard", "adv_standup": "He Stands Up", "adv_ashi_pass": "Leg Freed and Passed", "adv_saddle_escape": "He Extracts the Leg"});

window.ROLLDEX_DEFAULT = {
	version: 1,
	title: "JJB no-gi",
	attributes: attributes.map((a, i) => ({
		id: a.id, name: a.name, scope: a.scope, position: i,
		values: a.values.map(([id, title, color, description]) => ({ id, title, color, description }))
	})),
	nodes: nodes.map(([id, title, fam, [gx, gy], sys, description]) => ({
		id, title, en: EN[id] || "", description, video: "",
		attrs: [fam, ...sys],
		pos: { x: Math.round(gx * U), y: Math.round(gy * V) }
	})),
	edges: edges.map(([id, title, source, target, type, difficulty, extra, description]) => ({
		id, title, en: EN[id] || "", source, target: target || source, description, video: "",
		difficulty, attrs: [type, ...extra, "o_rolldex"]
	})),
	definitions: definitions.map(([word, synonyms, definition]) => ({ word, synonyms, definition }))
};

})();
