import math, json, sys
OX='#7a1f2b'; OX2='#5e1720'; COPPER='#d39a6a'; CREAM='#fbf7ee'; INK='#1b1f1c'
FONT='<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Inter+Tight:wght@500;700;800;900&amp;family=Inter:wght@400;600&amp;display=swap" rel="stylesheet">'
SPADE='M50 32 C44 41 37 45 37 53 C37 58 42 61 47 58 C46 62 45 64 43 67 L57 67 C55 64 54 62 53 58 C58 61 63 58 63 53 C63 45 56 41 50 32 Z'
HEART='M50 62 C40 54 35 49 35 43.5 C35 39 38.5 36 42.5 36 C46 36 48.5 38 50 41 C51.5 38 54 36 57.5 36 C61.5 36 65 39 65 43.5 C65 49 60 54 50 62 Z'
n=[0]
def star(cx, cy, r, c):
    pts=[]
    for i in range(10):
        a=-math.pi/2+i*math.pi/5; rr=r if i%2==0 else r*.42
        pts.append(f'{cx+rr*math.cos(a):.2f},{cy+rr*math.sin(a):.2f}')
    return f'<polygon points="{" ".join(pts)}" fill="{c}"/>'
def hat(cx, cy, h, c):   # stovepipe centred at cx, crown top at cy, total height h
    s=h/34
    return f'<g transform="translate({cx} {cy}) scale({s})" fill="{c}"><path d="M-6.5 0 L6.5 0 L5.6 28 L-5.6 28 Z"/><rect x="-14" y="27.5" width="28" height="5.5" rx="2.75"/></g><rect x="{cx-6*s}" y="{cy+22*s}" width="{12*s}" height="{3.6*s}" fill="{COPPER}"/>'
def cabin(cx, cy, h, c):   # log cabin centred at cx, roof peak at cy, total height h
    s=h/32
    logs=''.join(f'<path d="M-12.5 {y} H12.5" stroke="#ffffff" stroke-width="1.3"/>' for y in (19, 23.5, 28))
    return (f'<g transform="translate({cx} {cy}) scale({s})"><rect x="6" y="1" width="4" height="8" fill="{c}"/><path d="M-16 15 L0 0 L16 15 Z" fill="{c}"/>'
            f'<rect x="-12.5" y="14.5" width="25" height="17.5" fill="{c}"/>{logs}<rect x="-3" y="21" width="6" height="11" fill="{COPPER}"/></g>')
def riverboat(cx, cy, w, c):   # paddle-wheel steamboat centred on (cx, cy), w wide
    s=w/34
    win=''.join(f'<rect x="{x}" y="5.5" width="1.8" height="2.2" fill="#ffffff"/>' for x in (-10, -6.5, -3, 0.5, 4))
    spokes=''.join(f'<path d="M13 7 L{13+5*math.cos(a):.2f} {7+5*math.sin(a):.2f}" stroke="{c}" stroke-width=".8"/>' for a in [i*math.pi/4 for i in range(8)])
    return (f'<g transform="translate({cx} {cy}) scale({s})">'
            f'<rect x="-7.5" y="-14" width="2.6" height="14" fill="{c}"/><rect x="-3.4" y="-14" width="2.6" height="14" fill="{c}"/>'
            f'<rect x="-8.2" y="-15.4" width="4" height="1.8" fill="{c}"/><rect x="-4.1" y="-15.4" width="4" height="1.8" fill="{c}"/>'
            f'<rect x="1" y="-5" width="6" height="4.5" fill="{c}"/><rect x="-10" y="-1" width="19" height="4.5" fill="{c}"/>'
            f'<rect x="-13" y="3.5" width="24" height="6" fill="{c}"/>{win}'
            f'<circle cx="13" cy="7" r="5" fill="none" stroke="{c}" stroke-width="1.4"/>{spokes}'
            f'<path d="M-17 9.5 L11 9.5 L8 14 L-14 14 Z" fill="{c}"/>'
            f'<path d="M-17 16.5 q2.5 -1.6 5 0 t5 0 t5 0 t5 0 t5 0 t5 0 t5 0" stroke="{COPPER}" stroke-width="1.2" fill="none"/></g>')
def pip(kind, cx, cy, s):
    if kind=='hat': return cabin(cx, cy-15*s, 30*s, OX)
    if kind=='boat': return riverboat(cx, cy, 36*s, OX)
    d = SPADE if kind=='s' else HEART
    return f'<path d="{d}" transform="translate({cx} {cy}) scale({s}) translate(-50 -50)" fill="{OX if kind=="s" else "#b3262f"}"/>'
def card(kind, rot, px=50, py=78, w=26, h=36, idx=True, dx=0):
    px=px+dx; x=px-w/2; y=py-h-4
    col = OX if kind!='h' else '#b3262f'
    out = 0 if kind=='hat' else (1 if rot > 0 else -1 if rot < 0 else 0) * w * .2   # back cards: picture toward the visible outer edge
    inner = pip(kind, px + out, y+h/2+1.5, .62 if kind=='hat' else .5 if kind=='boat' else .34)
    if idx:
        inner += f'<text x="{x+3.2}" y="{y+7.4}" font-family="Inter Tight" font-weight="900" font-size="7" fill="{col}">A</text>'
        inner += cabin(x+5.6, y+9.4, 6, OX) if kind=='hat' else riverboat(x+5.6, y+12.4, 7, OX) if kind=='boat' else pip(kind, x+5.4, y+12.6, .15)
    return f'<g transform="rotate({rot} {px} {py})"><rect x="{x}" y="{y}" width="{w}" height="{h}" rx="3" fill="#ffffff" stroke="#e6d9c5" stroke-width=".8"/>{inner}</g>'
FANS = {
 'three': lambda: card('s', -24, dx=-7) + card('boat', 24, dx=7) + card('hat', 0),
 'two':   lambda: card('s', -18, dx=-5) + card('hat', 10, dx=3),
 'big':   lambda: card('s', -22, w=30, h=41, dx=-8) + card('boat', 22, w=30, h=41, dx=8) + card('hat', 0, w=30, h=41),
}
def seal(sz, fan, text=True, inner=False):
    n[0]+=1; k=n[0]
    o = f'<svg width="{sz}" height="{sz}" viewBox="0 0 100 100" role="img" aria-label="Abe&#8217;s Den seal"><defs><radialGradient id="g{k}" cx="50%" cy="45%" r="70%"><stop offset="0" stop-color="{OX}"/><stop offset="1" stop-color="{OX2}"/></radialGradient><path id="t{k}" d="M20 50 A30 30 0 0 1 80 50"/><path id="b{k}" d="M17 52 A33 33 0 0 0 83 52"/><clipPath id="c{k}"><circle cx="50" cy="50" r="36"/></clipPath></defs>'
    o += f'<rect width="100" height="100" rx="22" fill="url(#g{k})"/>'
    if text:
        o += f'<circle cx="50" cy="50" r="41" fill="none" stroke="{COPPER}" stroke-width="2"/>'
        o += ''.join(f'<circle cx="{50+44.5*math.cos(i*math.pi/30):.2f}" cy="{50+44.5*math.sin(i*math.pi/30):.2f}" r="0.9" fill="{COPPER}"/>' for i in range(60))
        o += f'<text font-family="Inter Tight" font-weight="800" font-size="8.5" letter-spacing="1.6" fill="{CREAM}"><textPath href="#t{k}" startOffset="50%" text-anchor="middle">ABE&#8217;S DEN</textPath></text>'
        o += f'<text font-family="Inter Tight" font-weight="700" font-size="4.8" letter-spacing="1.1" fill="{COPPER}"><textPath href="#b{k}" startOffset="50%" text-anchor="middle">IN FAIR PLAY WE TRUST</textPath></text>'
        o += star(13.5, 52, 2.4, COPPER) + star(86.5, 52, 2.4, COPPER)
        o += f'<g transform="translate(50 53) scale({.82 if fan=="big" else .74}) translate(-50 -57)">{FANS[fan]()}</g>'
    else:
        o += f'<g transform="translate(50 50) scale(1.75) translate(-50 -56)">{card("hat", -8, w=26, h=36, idx=False)}</g>'
    return o + '</svg>'
OPTS=[('three','4a · Three-card fan','Ace of spades and the Ace of Riverboats behind, the Ace of Cabins in front: a log cabin where the pip would be.'),
      ('two','4b · Two cards','Just the ace of spades and the Ace of Cabins. Fewer pieces, so it reads quicker.'),
      ('big','4c · Bigger fan','The three-card fan drawn larger, filling more of the seal.')]
def build():
    cols=''.join(f'''<div style="display: flex; flex-direction: column; gap: 14px">{seal(320, f)}<div style="font-family: 'Inter Tight', Inter, sans-serif; font-weight: 700; font-size: 20px">{t}</div><p style="margin: 0; font-size: 15px; line-height: 1.45; color: #3c413d">{d}</p></div>''' for f,t,d in OPTS)
    small=f'<div style="display: flex; align-items: flex-end; gap: 18px">{seal(120, "two", False)}{seal(60, "two", False)}{seal(32, "two", False)}{seal(16, "two", False)}<div style="font-size: 14px; color: #5d625e; max-width: 360px">Small sizes drop the words and show only the Ace of Cabins, so it still reads on a phone.</div></div>'
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Abe&#8217;s hand, refined</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
{FONT}
<style>
body{{margin:0}}
a{{color:#7a1f2b}}a:hover{{color:#5e1720}}
</style>
</helmet>
<div style="width: 1200px; height: 900px; box-sizing: border-box; background: #ffffff; padding: 44px 56px; display: flex; flex-direction: column; gap: 26px; font-family: Inter, sans-serif; color: {INK}">
<div style="font-family: 'Inter Tight', Inter, sans-serif; font-weight: 800; font-size: 36px; letter-spacing: -0.02em">Abe&#8217;s hand: the Ace of Cabins</div>
<div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 40px">{cols}</div>
{small}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":1200,"height":900}}}}'>
class Component extends DCLogic {{
renderVals() {{
return {{}};
}}
}}
</script>
</body>
</html>'''
if __name__=='__main__':
    open('project/SealHand.dc.html','w').write(build())
    # standalone preview of the drawing only (my own check, not the canvas)
    open('preview.html','w').write('<body style="margin:0;background:#fff;display:flex;gap:20px;padding:20px;align-items:flex-end">'+seal(320,'three')+seal(320,'two')+seal(320,'big')+seal(60,'two',False)+seal(32,'two',False)+seal(16,'two',False)+'</body>')
    c=json.load(sys.stdin)
    c['boards']['SealHand.dc.html']={"x":1280,"y":2860,"w":1200,"h":900,"title":"Abe's hand, refined"}
    c['order'].append('SealHand.dc.html')
    json.dump(c,open('project/canvas.json','w'))
