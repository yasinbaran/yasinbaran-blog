from pathlib import Path
import sys
root=Path(__file__).resolve().parent.parent
pages='--pages' in sys.argv
dst=root/'cloud'/('pages-dist' if pages else 'public')
host='https://yasinbaran-journal.yasinbaran.workers.dev'
dst.mkdir(exist_ok=True)
from shutil import copytree
copytree(root/'maps',dst/'maps',dirs_exist_ok=True)
copytree(root/'covers',dst/'covers',dirs_exist_ok=True)
copytree(root/'leaflet',dst/'leaflet',dirs_exist_ok=True)
for name in 'rehber.html travel.js guides.json about.html account.js app.js countries.json gunluk.html index.html kesifler.html map.js profile.js projeler.html style.css'.split():
 f=root/name
 s=f.read_text().replace('Mac’teki hesabında','Cloudflare üzerindeki özel hesabında').replace('Bu Mac’te','Bulutta').replace('bu Mac’te çalışan Qwen','Cloudflare Workers AI').replace('Qwen’e','Cloudflare Workers AI hizmetine').replace('Qwen','Yapay zekâ').replace('Yerel model','Yapay zekâ').replace('site sunucusundaki Cloudflare','Cloudflare').replace('},4000);','},12000);')
 if pages:
  if name=='index.html':
   s=s.replace('<head>','<head>\n  <link rel="canonical" href="https://yasinbaran.github.io/">')
  if name=='gunluk.html':
   s=f'''<!doctype html><html lang="tr"><meta charset="utf-8"><title>Günlük</title>
<meta http-equiv="refresh" content="0;url={host}/gunluk.html">
<a href="{host}/gunluk.html">Günlüğü aç</a></html>'''
  else:
   s=s.replace('href="gunluk.html"',f'href="{host}/gunluk.html"')
  if name=='profile.js':
   s=s.replace("fetch('/api/profile'",f"fetch('{host}/api/profile'").replace("link.href = (best ?", "link.href = best && page === 'gunluk' ? '"+host+"/gunluk.html' : (best ?")
  if name=='account.js':continue
 elif name=='gunluk.html':
  for page in ('index','projeler','kesifler','about','yazilar'):
   s=s.replace('href="'+page+'.html','href="https://yasinbaran.github.io/'+page+'.html')
 (dst/f.name).write_text(s)
sys.path.insert(0,str(root))
from yazilar import generate
generate(dst/'projeler.html',dst)
(dst/'_headers').write_text('/*\n  X-Frame-Options: DENY\n  Referrer-Policy: no-referrer\n  X-Content-Type-Options: nosniff\n')
(dst/'404.html').write_text('<html lang="tr"><meta charset="utf-8"><a href="/">Ana sayfa</a></html>')

if pages:
 (dst/'.nojekyll').touch()
 (dst/'_headers').unlink(missing_ok=True)
