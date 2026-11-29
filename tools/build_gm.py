# Construit public/data-grapplemap.js : positions et transitions choisies dans GrappleMap (domaine public)
import json, re, sys
g=json.load(open('/home/claude/ext/gm2.json')); T=g['tr']; P=g['pos']
NODES={ # position Rolldex : (index GrappleMap, joueur "toi" ou None)
 'debout':(94,None),'clinch':(11,None),'single':(366,0),'fhl':(492,0),'papillon':(151,1),
 'fermee_dessous':(72,1),'fermee_dessus':(72,0),'demi_dessous':(10,1),'demi_dessus':(10,0),'slx':(114,1),'x':(299,1),
 'ouverte_dessus':(7,0),'hq':(171,0),'side_dessus':(145,0),'side_dessous':(145,1),'monte_dessus':(150,0),'monte_dessous':(150,1),
 'kob':(193,0),'ns':(2,0),'dos_dessus':(244,0),'dos_dessous':(244,1),'tortue_dessus':(237,0),'tortue_dessous':(237,1),
 '5050':(321,None),'deep_half':(177,1),'dogfight':(88,1),'truck':(247,0),'crucifix':(363,0),'ashi':(313,1),'outside':(181,1),'saddle':(216,1)}
EDGES={ # transition Rolldex : (index GrappleMap, joueur qui agit)
 'snap_down':(996,0),'bg_snap_down_to_front_headlock':(996,0),'tirage_fermee':(1084,1),'imanari':(916,1),'hip_toss':(1381,0),
 'duck_under':(1414,0),'entree_single':(1279,0),'arm_drag_assis':(329,1),'arm_drag_clinch':(346,0),'bg_arm_drag':(346,0),
 'hip_bump':(293,1),'triangle':(103,1),'kimura_fermee':(854,1),'armbar_fermee':(92,1),'deep_entry':(147,0),'dogfight_up':(567,1),
 'kimura_demi':(1185,1),'knee_cut':(1200,0),'demi_knee_slice':(1200,0),'leg_drag':(984,1),'side_mount':(880,0),'side_kob':(460,0),
 'kimura_side':(238,0),'arm_triangle':(782,0),'rnc':(1243,0),'turtle_back':(174,1),'crucifix_entry':(736,0),
 'elbow_knee':(393,1),'shrimp_guard':(822,1),'guillotine':(415,0),
 'bg_guillotine_choke_from_butterfly_guard':(840,1),'entree_slx':(1057,1),'butterfly_sweep':(157,0),'x_sweep':(563,1),
 'entree_x':(647,1),'outside_saddle':(330,1)}
# vidéos de référence par mot-clé (liens YouTube cités dans GrappleMap)
KW={'triangle':'triangle','kimura_fermee':'kimura','kimura_side':'kimura','kimura_demi':'kimura','armbar_fermee':'arm bar|armbar','rnc':'rear naked',
 'guillotine':'guillotine','imanari':'imanari|honey'}
yt=re.compile(r'https?://(?:www\.)?(?:youtube\.com/watch\?v=|youtu\.be/)([A-Za-z0-9_-]{11})[^\s"]*')
def refs_of(t):
    out=[]
    for r in t['refs']:
        m=yt.search(r)
        if not m: continue
        label=yt.sub('',r).replace('"','').replace('@',' ').strip(' -:,') or 'YouTube'
        label=re.sub(r'\s+',' ',label).strip(' ([,-')
        if label.count('(')>label.count(')'): label=label.rsplit('(',1)[0].strip()
        label=label[:90]
        tm=re.search(r'(\d+)m(\d+)s', r)
        url='https://www.youtube.com/watch?v='+m.group(1)+(f'&t={int(tm.group(1))*60+int(tm.group(2))}s' if tm else '')
        out.append({'url':url,'label':label})
    return out
data={'source':{'name':'GrappleMap','author':'Eelis van der Weegen et contributeurs','url':'https://github.com/Eelis/GrappleMap','site':'https://eelis.net/GrappleMap/','license':'Domaine public'},'nodes':{},'edges':{}}
for nid,(i,toi) in NODES.items():
    data['nodes'][nid]={'name':P[i]['name'],'f':[P[i]['f']],'toi':toi}
for eid,(i,toi) in EDGES.items():
    t=T[i]; refs=refs_of(t)
    if eid in KW:
        rx=re.compile(KW[eid])
        for j,u in enumerate(T):
            if j!=i and rx.search(u['name'].lower()): refs+= [r for r in refs_of(u) if r['url'] not in {x['url'] for x in refs}]
    data['edges'][eid]={'name':t['name'],'frames':t['frames'],'toi':toi,'refs':refs[:4]}
js='''/*
 * Rolldex — animations 3D tirées de GrappleMap (https://github.com/Eelis/GrappleMap, https://eelis.net/GrappleMap/).
 * Données de mouvement placées dans le domaine public par leurs auteurs (Eelis van der Weegen et contributeurs).
 * Chaque image : 2 combattants × 23 articulations × (x, y, z), codées en base 62 comme dans GrappleMap.txt.
 * "toi" : combattant qui joue ton rôle (0 ou 1), null quand les rôles sont symétriques.
 * Liens vidéo : références citées dans GrappleMap ; les vidéos appartiennent à leurs auteurs.
 */
window.ROLLDEX_GM = '''+json.dumps(data,ensure_ascii=False,separators=(',',':'))+';\n'
open(sys.argv[1],'w').write(js)
print('nodes',len(data['nodes']),'edges',len(data['edges']),'refs',sum(len(e['refs']) for e in data['edges'].values()),'bytes',len(js))
