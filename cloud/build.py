from pathlib import Path
root=Path(__file__).resolve().parent.parent
dst=root/'cloud'/'public'
dst.mkdir(exist_ok=True)
from shutil import copytree
copytree(root/'covers',dst/'covers',dirs_exist_ok=True)
for name in 'rehber.html travel.js guides.json about.html account.js app.js countries.json gunluk.html index.html kesifler.html map.js profile.js projeler.html style.css'.split():
 f=root/name
 s=f.read_text().replace('Mac’teki hesabında','Cloudflare üzerindeki özel hesabında').replace('Bu Mac’te','Bulutta').replace('bu Mac’te çalışan Qwen','Cloudflare Workers AI').replace('Qwen’e','Cloudflare Workers AI hizmetine').replace('Qwen','Yapay zekâ').replace('Yerel model','Yapay zekâ').replace('site sunucusundaki Cloudflare','Cloudflare').replace('},4000);','},12000);')
 (dst/f.name).write_text(s)
(dst/'_headers').write_text('/*\n  X-Frame-Options: DENY\n  Referrer-Policy: no-referrer\n  X-Content-Type-Options: nosniff\n')
(dst/'404.html').write_text('<html lang="tr"><meta charset="utf-8"><a href="/">Ana sayfa</a></html>')
