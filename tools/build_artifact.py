# Construit le paquet d'artefact Claude depuis site/public : app.js en ligne, polices Google Fonts
import shutil, os, sys
SRC="/home/claude/site/public"; DST=sys.argv[1] if len(sys.argv)>1 else "/home/claude/artifact_v4"
shutil.rmtree(DST, ignore_errors=True); os.makedirs(DST)
for f in os.listdir(SRC):
    if f.endswith(".js") and f!="app.js": shutil.copy(os.path.join(SRC,f), DST)
shutil.copytree(os.path.join(SRC,"vendor"), os.path.join(DST,"vendor"))
shutil.copytree(os.path.join(SRC,"img"), os.path.join(DST,"img"))
s=open(os.path.join(SRC,"index.html")).read()
fonts='''<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,100..900&family=IBM+Plex+Sans+Condensed:wght@500;600&family=IBM+Plex+Sans:wght@400;500;600&display=swap" rel="stylesheet">'''
assert '<link rel="stylesheet" href="fonts/fonts.css">' in s
s=s.replace('<link rel="stylesheet" href="fonts/fonts.css">', fonts, 1)
app=open(os.path.join(SRC,"app.js")).read()
assert '<script src="app.js"></script>' in s
s=s.replace('<script src="app.js"></script>', '<script>\n'+app+'\n</script>', 1)
open(os.path.join(DST,"index.html"),"w").write(s)
print("ok", DST, sorted(os.listdir(DST)))
