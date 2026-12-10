#!/usr/bin/env python3
"""Write a self-contained version. The hosted page retains same-origin assets."""
from pathlib import Path
from hashlib import sha256
from re import findall
p=Path(__file__).resolve().parent.parent
read=lambda name:(p/'public'/name).read_text()
s=read('index.html')
assets=findall(r'  <link rel="stylesheet" href="([a-z0-9-]+\.css)">',s)+findall(r'  <script src="([a-z0-9-]+\.js)" defer></script>',s)
assert len(assets)>1 and len(set(assets))==len(assets)
for name in assets:
    src=read(name)
    assert '</script' not in src.lower() and '</style' not in src.lower()
    if name.endswith('.js'):
        old='  <script src="'+name+'" defer></script>'
        assert s.count(old)==1
        s=s.replace(old,'',1).replace('</body>','<script>\n'+src+'\n</script>\n</body>',1)
    else:
        old='  <link rel="stylesheet" href="'+name+'">'
        assert s.count(old)==1
        s=s.replace(old,'  <style>\n'+src+'\n  </style>',1)
out=p/'dist'/'board-in-mind.html'
out.parent.mkdir(parents=True,exist_ok=True)
out.write_text(s)
print(f'{out}: {out.stat().st_size} bytes, sha256 {sha256(out.read_bytes()).hexdigest()}')
