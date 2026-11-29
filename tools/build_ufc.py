# Agrège les victoires par soumission à l'UFC (données UFC Stats, via Greco1899/scrape_ufc_stats) -> public/data-ufc.js
import csv, collections, re, json, sys
D='/home/claude/ext2/ufc/'
ev={r['EVENT'].strip(): r['DATE'].strip() for r in csv.DictReader(open(D+'ufc_event_details.csv',encoding='utf-8'))}
rows=list(csv.DictReader(open(D+'ufc_fight_results.csv',encoding='utf-8')))
sub=[r for r in rows if r['METHOD'].strip().startswith('Submission')]
CANON=[('Rear Naked Choke','Rear Naked Choke'),('Guillotine Choke','Guillotine Choke'),('Straight Armbar','Armbar'),('Armbar','Armbar'),('Arm Triangle','Arm Triangle'),
 ('Triangle Armbar','Triangle Armbar'),('Flying Triangle','Triangle Choke'),('Inverted Triangle','Triangle Choke'),('Triangle Choke','Triangle Choke'),("D'Arce Choke","D'Arce Choke"),
 ('Kimura','Kimura'),('Keylock','Americana'),('Anaconda Choke','Anaconda Choke'),('Heel Hook','Heel Hook'),('Kneebar','Kneebar'),('Neck Crank','Neck Crank'),('Ankle Lock','Ankle Lock'),
 ('Von Flue Choke','Von Flue Choke'),('Ezekiel Choke','Ezekiel Choke'),('North-South Choke','North-South Choke'),('Calf Slicer','Calf Slicer'),('Twister','Twister'),
 ('Peruvian Necktie','Peruvian Necktie'),('Omoplata','Omoplata'),('Toe Hold','Toe Hold'),('Bulldog Choke','Bulldog Choke'),('Suloev Stretch','Suloev Stretch'),('Scarf Hold','Scarf Hold'),('Forearm Choke','Forearm Choke')]
POSN={'Back Control':'dos','Bottom Guard':'garde (dessous)','Guard':'garde (dessous)','Bottom':'dessous','Bottom Half Guard':'demi-garde (dessous)','Half Guard':'demi-garde',
 'Mount':'monté','Side Control':'side control','Front Headlock':'front headlock','North-South':'nord-sud','Crucifix':'crucifix','Knee on Belly':'knee on belly','Turtle':'tortue'}
def parse(d):
    d=d.replace('Technical Submission','').strip()
    t=next((c for p,c in CANON if d.startswith(p)), None)
    if not t: return None, None
    rest=d[len(next(p for p,c in CANON if d.startswith(p))):].strip()
    m=re.match(r'^(?:From|After Drop to)\s+(.+?)$', rest)
    pos=None
    if m:
        k=m.group(1).strip()
        k=re.sub(r'(Ninja choke|One-arm RNC|Reverse.*)$','',k).strip()
        pos=POSN.get(k)
    elif rest.startswith('Standing') or rest.startswith('In Clinch'): pos='debout'
    elif rest.startswith('On Ground'): pos='au sol'
    return t, pos
Y0,Y1=1994,2026
tech={}
for r in sub:
    t,pos=parse(r['DETAILS'])
    if not t: continue
    y=ev.get(r['EVENT'].strip(),'')[-4:]
    x=tech.setdefault(t,{'n':0,'years':[0]*(Y1-Y0+1),'pos':collections.Counter()})
    x['n']+=1
    if y.isdigit() and Y0<=int(y)<=Y1: x['years'][int(y)-Y0]+=1
    if pos: x['pos'][pos]+=1
ranked=sorted(tech, key=lambda k:-tech[k]['n'])
for i,k in enumerate(ranked): tech[k]['rank']=i+1; tech[k]['pos']=dict(tech[k]['pos'].most_common(5))
total=sum(tech[k]['n'] for k in tech)
MAP={ # transition Rolldex -> (technique UFC, position UFC à mettre en avant)
 'rnc':('Rear Naked Choke','dos'),'bg_rear_naked_choke_from_crucifix':('Rear Naked Choke','crucifix'),'back_armbar':('Armbar','dos'),
 'guillotine':('Guillotine Choke','front headlock'),'bg_guillotine_choke_from_clinch':('Guillotine Choke','debout'),'bg_guillotine_choke_from_butterfly_guard':('Guillotine Choke','garde (dessous)'),
 'darce':("D'Arce Choke",None),'darce_demi':("D'Arce Choke",'demi-garde'),'anaconda':('Anaconda Choke',None),'triangle':('Triangle Choke','garde (dessous)'),
 'armbar_fermee':('Armbar','garde (dessous)'),'kimura_fermee':('Kimura','garde (dessous)'),'kimura_demi':('Kimura','demi-garde'),'kimura_side':('Kimura','side control'),
 'bg_kimura_from_knee_on_belly':('Kimura',None),'armbar_mount':('Armbar','monté'),'far_armbar':('Armbar',None),'bg_armbar_from_crucifix':('Armbar','crucifix'),
 'arm_triangle':('Arm Triangle','monté'),'bg_arm_triangle_from_side_control':('Arm Triangle','side control'),'ns_choke':('North-South Choke',None),
 'bg_north_south_choke_from_side_control':('North-South Choke',None),'bg_americana_from_mount':('Americana',None),'straight_foot':('Ankle Lock',None),
 'bg_ankle_lock_from_x_guard':('Ankle Lock',None),'outside_heel':('Heel Hook',None),'inside_heel':('Heel Hook',None),'heel_5050':('Heel Hook',None),
 'bg_heel_hook_from_ashi_garami':('Heel Hook',None),'kneebar':('Kneebar',None),'bg_kneebar_from_saddle':('Kneebar',None),'bg_kneebar_from_50_50':('Kneebar',None),
 'bg_toe_hold_from_saddle':('Toe Hold',None),'bg_toe_hold_from_50_50':('Toe Hold',None),'bg_calf_slicer_from_truck':('Calf Slicer',None)}
for k,(t,p) in MAP.items(): assert t in tech, t
last=max((ev.get(r['EVENT'].strip(),'') for r in rows), key=lambda d: d[-4:]+d) if rows else ''
data={'source':{'name':'UFC Stats','url':'http://ufcstats.com/','via':'https://github.com/Greco1899/scrape_ufc_stats'},
 'y0':Y0,'y1':Y1,'fights':len(rows),'subs':len(sub),'counted':total,'tech':tech,'map':{k:{'t':t,'p':p} for k,(t,p) in MAP.items()}}
js='''/*
 * Rolldex — victoires par soumission à l'UFC, de 1994 à fin 2026.
 * Source : UFC Stats (http://ufcstats.com/), résultats rassemblés par le projet scrape_ufc_stats
 * (https://github.com/Greco1899/scrape_ufc_stats). Comptes agrégés par Rolldex : une ligne = une technique,
 * "years" = victoires par année depuis y0, "pos" = position notée par l'UFC quand elle l'est.
 * C'est du MMA (frappes autorisées) : un bon repère pour le no-gi, pas une mesure du grappling pur.
 */
window.ROLLDEX_UFC = '''+json.dumps(data,ensure_ascii=False,separators=(',',':'))+';\n'
open(sys.argv[1],'w').write(js)
print('fights',len(rows),'subs',len(sub),'counted',total,'techniques',len(tech),'bytes',len(js))
print([(k,tech[k]['n'],tech[k]['pos']) for k in ranked[:8]])
