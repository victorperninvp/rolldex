# Rolldex — carte du jiu-jitsu brésilien no-gi

Les positions sont des cercles, les transitions des flèches : Rolldex range le JJB no-gi en graphe pour
retenir les enchaînements. C'est une adaptation de [Rockédex](https://gitlab.crans.org/tkitwa/rockedex)
(Thibaud Vincent, licence MIT), pensé à l'origine pour le rock.

Contenu de départ : 43 positions, 174 transitions écrites pour Rolldex (dont 29 soumissions et
28 actions de l'adversaire) et 79 transitions importées de [BJJGraph](https://bjjgraph.org), avec des
estimations no-gi « tentée / réussie » sur 134 transitions. 20 enchaînements à connaître, les gameplans de
11 athlètes, noms des techniques en anglais (et en français), photos de 15 positions, 5 attributs et un
lexique. C'est une base à vérifier et à compléter avec ton coach.

Nouveau en 0.6 : vues **Enchaînements** (lignes de métro), **Athlètes** (gameplans et finitions favorites)
et **Matrice** (d'une position à n'importe quelle autre), nouvelles positions (garde ouverte, De La Riva,
DLR inversée, K-guard, knee shield, S-mount, kesa gatame, 50/50 arrière, front headlock et single leg subis),
actions de l'adversaire qui relient toutes les positions entre elles, difficulté en couleur de ceinture.

---

## Lancer le site

Trois façons, de la plus simple à la plus complète. Le même dossier sert aux trois.

### 1. Sans rien installer : ouvrir le fichier

Double-clique sur `public/index.html`. Tout marche (carte, filtres, fiches, édition), mais les
modifications restent **dans ce navigateur** : exporte-les de temps en temps (Éditer → Données →
Télécharger le fichier).

### 2. Hébergement statique (GitHub Pages, Netlify, un serveur web…)

Mets en ligne le contenu du dossier `public/`. Chaque visiteur voit le graphe de départ et peut le
modifier pour lui-même (stocké dans son navigateur). Pour changer le graphe pour tout le monde,
modifie `public/data.js` (ou remplace-le par un export), puis remets-le en ligne.

### 3. Serveur partagé (comme Rockédex) : `node server.js`

Le graphe est stocké sur le serveur et le même pour tous ; seul l'admin le modifie, après avoir
saisi un mot de passe.

Prérequis : [Node.js](https://nodejs.org) 18 ou plus récent. Aucune dépendance à installer.

```bash
# macOS / Linux
ADMIN_PASSWORD="un-mot-de-passe-solide" node server.js

# Windows (PowerShell)
$env:ADMIN_PASSWORD="un-mot-de-passe-solide"; node server.js
```

Puis ouvre <http://localhost:8080>. Clique sur **Éditer** et saisis le mot de passe pour modifier.

Au lieu des variables d'environnement, tu peux copier `config.example.json` en `config.json` et le
remplir :

| Réglage | Variable | Défaut | Rôle |
|---|---|---|---|
| `adminPassword` | `ADMIN_PASSWORD` | *(vide)* | Mot de passe admin, 8 caractères minimum. Vide : site en lecture seule. |
| `port` | `PORT` | `8080` | Port d'écoute. |
| `host` | `HOST` | `0.0.0.0` | `127.0.0.1` pour n'accepter que cette machine. |
| `dataDir` | `DATA_DIR` | `data` | Dossier où le graphe est enregistré. |

Ce que fait le serveur :

- `data/graph.json` contient le graphe ; tant qu'il n'existe pas, le site affiche les données de départ ;
- à chaque enregistrement, l'ancienne version est copiée dans `data/backups/` (les 30 dernières sont gardées) ;
- si deux admins modifient en même temps, le second est prévenu et la version du serveur est rechargée
  (rien n'est écrasé sans le savoir) ;
- les visiteurs voient les modifications au chargement de la page, ou en revenant sur l'onglet.

Pour revenir à une ancienne version : arrête le serveur, copie un fichier de `data/backups/` à la
place de `data/graph.json`, relance.

#### Sur un vrai serveur

Avec Docker :

```bash
docker build -t rolldex .
docker run -d --name rolldex -p 8080:8080 \
  -e ADMIN_PASSWORD="un-mot-de-passe-solide" \
  -v "$(pwd)/data:/app/data" rolldex
```

Sur Internet, mets-le derrière un proxy HTTPS (Caddy, nginx, Traefik) : le mot de passe ne doit pas
circuler en clair. Le cookie de session passe en `Secure` dès que le proxy transmet
`X-Forwarded-Proto: https`. Exemple Caddy :

```
rolldex.example.org {
	reverse_proxy 127.0.0.1:8080
}
```

---

## Utiliser la carte

- **Point de vue** : chaque position est vue depuis toi (« Monté (dessus) » ≠ « Monté (dessous) ») et
  chaque flèche est une action que tu fais. Une boucle sur une position = une soumission.
- **Survol / sélection** : les sorties d'une position (traits pleins) et ses entrées (pointillés)
  ressortent, le reste s'efface. Double-clic : cadrer son voisinage.
- **Affichage** :
  - *Carte* (par défaut) : les familles (debout, gardes, passages, contrôles, positions subies, jambes)
    gardent leur place, puis un calcul de forces (fCoSE) équilibre les distances et évite les
    chevauchements ; la carte prend la forme de l'écran. Lâcher une position déplacée laisse ses voisines
    se réarranger doucement ;
  - *Physique* : simulation en direct (Cola) : tire une position, les autres suivent ;
  - *Flux* : en colonnes, combien d'actions il faut depuis une position (bouton « Flux depuis ici » dans
    la fiche d'une position) ;
  - *Plan enregistré* : les positions telles que l'admin les a posées (Éditer → Disposition) ;
  - couleurs des flèches par type, soumission, système, source, difficulté ou tes étiquettes ; taille des
    cercles selon leur nombre de liens ; épaisseur des flèches selon la fréquence estimée en no-gi.
  - Les titres des flèches apparaissent au survol, à la sélection ou en zoomant.
  - Les transitions qui relient les deux mêmes positions forment un seul trait (plus épais) : survol =
    liste des techniques, toucher = les afficher une par une ; elles se détaillent aussi quand on choisit
    une des deux positions ou qu'un enchaînement passe par là (désactivable dans « Affichage »).
  - La disposition de départ a été choisie parmi 40 essais de forces : celle qui croise le moins de
    flèches (−37 % de croisements par rapport à la 0.3).
- **Noms des techniques** en anglais par défaut (Knee Cut Pass, Kimura, Single Leg X…) ou en français
  (« Affichage → Noms des techniques ») ; la fiche montre l'autre nom en sous-titre et la recherche
  trouve les deux.
- **Cercles** : moitié haute pleine = tu es dessus, moitié basse = tu es dessous, point central = position
  symétrique ; la pastille rouge compte les soumissions possibles depuis la position (les boucles de
  soumission sont masquées par défaut, « Affichage » les remet).
- **Disposition « Domination »** : de gauche à droite, de « tu subis » (dos pris) à « tu domines » (contrôle
  du dos), avec un couloir pour le debout, le sol et les jambes ; une flèche vers la droite est un progrès.
- **Animations 3D** : 31 positions et 36 transitions animées d'après GrappleMap (glisser pour tourner,
  lecture/pause), « toi » en orange ; « 3D » les signale dans les listes. Liens vers les vidéos de
  référence que GrappleMap cite (YouTube).
- **Soumissions en compétition** : pour chaque soumission, le nombre de victoires à l'UFC depuis 1994, son
  rang, la part des victoires par soumission, l'évolution par périodes de cinq ans et la position notée
  par l'UFC quand elle l'est.
- **Photos** : 15 positions ont une photo (debout, gardes fermée/ouverte/demi, 50/50, side control,
  monté, tortue, dos), avec qui tu es sur l'image ; la fiche d'une transition montre départ et arrivée.
- **Estimations no-gi** : la fiche d'une transition affiche, quand BJJGraph la répertorie, la part des
  situations où elle est tentée et son taux de réussite. Ce sont des estimations rédigées, pas des mesures.
- **Enchaîner** : le plus court chemin, le plus simple (difficulté) ou le plus sûr (produit des taux de
  réussite estimés, 40 % quand il manque) entre deux positions, avec les transitions affichées. Combiné à
  « Mon graphe », il répond à « avec MON jeu, comment je vais de debout au dos ? ».
- **Filtres** : texte, départ / arrivée, difficulté, attributs (clic = retenir, clic droit ou appui long
  = exclure). Dans un même attribut, deux valeurs retenues = l'une ou l'autre.
- **Mon graphe / À ajouter** et **Mes étiquettes** (À apprendre, À utiliser plus souvent, Appris) :
  gardés dans ton navigateur.

### Enchaînements, athlètes, matrice

- **Enchaînements** : 20 lignes de jeu dessinées comme des lignes de métro (station = position,
  segment = technique, « ou » = variante depuis la même station). « Voir sur la carte » trace la ligne.
- **Athlètes** : Gordon Ryan, Craig Jones, Marcelo Garcia, Garry Tonon, Lachlan Giles, Mikey Musumeci,
  Kade et Tye Ruotolo, Ffion Davies, Giancarlo Bodoni, Nicholas Meregali : gameplan résumé, plan type
  (traçable sur la carte), finitions favorites chiffrées quand une source les détaille, techniques
  signature, sources. Pas de photos d'athlètes : des monogrammes.
- **Matrice** : nombre minimal de techniques entre chaque paire de positions. Les « actions de
  l'adversaire » (passages, sweeps, prises de dos subis ; masquées sur la carte par défaut, option
  « Affichage → Actions de l'adversaire ») rendent le graphe fortement connexe : chaque position mène à
  toutes les autres, en 6 étapes au plus. Clic sur une case : l'enchaînement est tracé sur la carte.

## Modifier le contenu

En mode édition : **+ Position**, **+ Transition**, **Attributs** (catégories et étiquettes colorées),
**Disposition** (faire glisser les cercles, « Automatique » pour une base), **Données**
(export / import JSON, retour aux données d'origine).

Format d'une description : une ligne vide sépare les paragraphes, `- ` fait une liste, `**gras**`,
`@identifiant` crée un lien vers une autre fiche (l'identifiant s'affiche dans la fiche en mode édition).
Les mots du lexique sont soulignés automatiquement.

Les données de départ sont dans `public/data.js`, dans un format compact commenté en tête de fichier.
Le format exporté (et stocké par le serveur) est :

```json
{
  "attributes": [{ "id": "type", "name": "Type de transition", "scope": "edge",
                   "values": [{ "id": "t_sweep", "title": "Sweep / relevé", "color": "#008a17", "description": "…" }] }],
  "nodes": [{ "id": "papillon", "title": "Garde assise / papillon", "description": "…", "video": "",
              "attrs": ["f_guard"], "pos": { "x": 662, "y": 124 } }],
  "edges": [{ "id": "butterfly_sweep", "title": "Butterfly sweep", "source": "papillon", "target": "demi_dessus",
              "en": "Butterfly Sweep", "difficulty": 2, "description": "…", "video": "", "attrs": ["t_sweep", "sys_fond"],
              "stats": { "attempt": 6, "success": 45, "url": "https://bjjgraph.org/…", "name": "Butterfly Sweep" } }],
  "definitions": [{ "word": "underhook", "synonyms": ["underhooks"], "definition": "…" }]
}
```

`scope` vaut `node` (positions), `edge` (transitions) ou `global` (les deux). Le premier attribut de
portée `node` donne la couleur et les zones des positions ; le premier de portée `edge` sert de « type ».
`stats` est facultatif (pourcentages de 0 à 100).

## Sources de données

- **Rolldex** (`public/data.js`) : positions, transitions, descriptions et lexique écrits pour ce projet.
- **BJJGraph** (`public/data-bjjgraph.js`) : 79 transitions et des estimations no-gi, sélectionnées et
  traduites depuis [bjjgraph.org](https://bjjgraph.org) ([dépôt](https://github.com/diogoseca/bjjgraph)).
  Fusionnées au chargement : une transition déjà présente dans Rolldex garde son texte et reçoit
  seulement les estimations. Elles portent l'attribut « Source : BJJGraph », que l'on peut filtrer.
- **Photos** (`public/data-photos.js`, `public/img/positions/`) : 9 images du
  [Brazilian Jiu-Jitsu Positions Dataset](https://vicos.si/resources/jiujitsu/) (ViCoS Lab, Université de
  Ljubljana ; V. Hudovernik et D. Skočaj, MMSports '22), recadrées et réduites. Sous CC BY-NC-SA 4.0.
  Le dataset ne sert que pour ces photos : ses enchaînements sont mis en scène (chaque position tenue
  ~70 s puis inversée) et ne disent pas ce qui se passe en vrai combat.
- **GrappleMap** (`public/data-grapplemap.js`, lecteur `public/gm.js`) : poses et mouvements en 3D de
  [GrappleMap](https://github.com/Eelis/GrappleMap) (Eelis van der Weegen et contributeurs), placés dans le
  domaine public. Chaque position ou transition Rolldex a été associée à la main à une séquence GrappleMap ;
  le dessin est propre à Rolldex.
- **UFC Stats** (`public/data-ufc.js`) : résultats de tous les combats UFC (1994 – novembre 2026) publiés par
  [UFC Stats](http://ufcstats.com/) et rassemblés par
  [scrape_ufc_stats](https://github.com/Greco1899/scrape_ufc_stats) ; Rolldex n'en garde que les comptes de
  victoires par soumission.
- **Athlètes** (`public/data-athletes.js`) et **enchaînements** (`public/data-chains.js`) : rédigés pour
  Rolldex. Les chiffres de finitions viennent de [BJJ Heroes](https://www.bjjheroes.com) (fiches athlètes),
  de Digitsu, d'Elite Sports et de la presse spécialisée (FloGrappling, ONE Championship, BJJEE…), cités sur
  chaque fiche avec leur date de consultation (novembre 2026) ; certains relevés sont partiels.
- Étudiés mais non intégrés : [ADCC Historical Dataset](https://www.kaggle.com/datasets/bjagrelli/adcc-historical-dataset)
  (Kaggle, compte nécessaire, données reprises de BJJ Heroes) ; [GrappleMap](https://github.com/Eelis/GrappleMap) (ses 601 positions
  intermédiaires sont trop fines pour la carte elle-même : seules les animations sont reprises).

## Organisation des fichiers

```
public/            le site (à ouvrir ou à héberger tel quel)
  index.html       la page et ses styles
  app.js           l'application
  data.js          les données de départ (Rolldex)
  data-bjjgraph.js transitions et estimations importées de BJJGraph (licence non commerciale)
  data-photos.js   quelle photo pour quelle position (licence CC BY-NC-SA 4.0)
  data-grapplemap.js  poses et mouvements 3D (domaine public, d'après GrappleMap)
  data-ufc.js      victoires par soumission à l'UFC (comptes agrégés)
  data-chains.js   enchaînements à connaître
  data-athletes.js gameplans d'athlètes (résumés et chiffres sourcés)
  gm.js            lecteur 3D (Canvas 2D, licence MIT comme le reste du code)
  img/positions/   les photos (CC BY-NC-SA 4.0, voir LICENSE.txt du dossier)
  vendor/          Cytoscape.js 3.34.2, cytoscape-fcose 2.2.0 (+ cose-base, layout-base),
                   cytoscape-cola 2.5.1 (+ WebCola 3.4.0) — licences MIT
  fonts/           IBM Plex Sans, IBM Plex Sans Condensed et Archivo (SIL Open Font License)
server.js          serveur Node sans dépendance (graphe partagé, connexion admin, sauvegardes)
config.example.json, Dockerfile, package.json
```

## Différences avec Rockédex

Repris : carte et liste, filtres (dont exclusion), fiches avec historique, liens `@` et lexique,
couleurs par catégorie, « Mon graphe » et étiquettes perso, édition (positions, transitions, attributs,
disposition).

Pas repris : comptes utilisateurs côté serveur (ici « Mon graphe » vit dans le navigateur), vidéos
découpées en temps (ici, un simple lien vidéo par fiche), plusieurs graphes.

Ajouté : zones par famille, dispositions par forces (carte, physique en direct), mise en avant du
voisinage, vue Flux, recherche d'enchaînement (dont « le plus sûr »), estimations no-gi, taille selon
les liens, export / import JSON.

## Licences

Rolldex (code et `public/data.js`) : MIT (voir `LICENSE`). Cytoscape.js, cytoscape-fcose, cose-base,
layout-base, cytoscape-cola, WebCola : MIT (fichiers `public/vendor/*-LICENSE.txt`).
Polices IBM Plex et Archivo : SIL Open Font License 1.1 (`public/fonts/OFL.txt`, `public/fonts/OFL-Archivo.txt`).
`public/data-chains.js` et `public/data-athletes.js` : MIT comme le reste ; les chiffres cités restent ceux de leurs sources.

`public/data-bjjgraph.js` est un travail dérivé de BJJGraph, distribué sous
[PolyForm Noncommercial 1.0.0](https://polyformproject.org/licenses/noncommercial/1.0.0) :
**usage non commercial uniquement**. Required Notice: Copyright 2024-2026 Diogo Seca (https://bjjgraph.org).
Pour un usage commercial du site, retire ce fichier (et sa ligne `<script>` dans `index.html`) : Rolldex
fonctionne sans.

`public/data-photos.js` et `public/img/positions/` : photos adaptées du Brazilian Jiu-Jitsu Positions
Dataset (ViCoS Lab, Université de Ljubljana), sous
[CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) : usage non commercial, partage
dans les mêmes conditions. Pour s'en passer, retire le fichier et sa ligne `<script>` : les fiches
s'affichent sans photo.
