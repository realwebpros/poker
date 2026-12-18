// The marketing pages (abesden.com/, /friends, /bars, plus /fair /terms /verify /rules from site/pages/), built from ONE source so the header and footer
// never drift. Every picture is drawn in HTML/CSS/SVG. Run: node tools/site.mjs  (tools/deploy.sh runs it too)
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
const PUB = new URL('../public/', import.meta.url).pathname;
const PREVIEW = false; // live since 12-09

// ---------- drawn pieces ----------
const RED = new Set(['♥', '♦']);
const card = (r, s, cls = '') => `<span class="k ${RED.has(s) ? 'red' : ''} ${cls}" data-s="${s}&#xFE0E;"><i>${r}</i><b>${s}&#xFE0E;</b></span>`;
const back = (cls = '') => `<span class="k back ${cls}"></span>`;
const slot = () => '<span class="k slot"></span>';

// A face drawn in SVG: skin, hair colour, shirt colour, hair style.
function face(skin, hair, shirt, style = 'short', bg = '#cfe3d8') {
  const hairs = {
    short: `<path d="M30 46c0-16 10-25 20-25s20 9 20 25c-3-7-9-11-20-11s-17 4-20 11z" fill="${hair}"/>`,
    long: `<path d="M27 70c-3-28 6-49 23-49s26 21 23 49c-4-3-5-10-5-20 0-12-7-17-18-17s-18 5-18 17c0 10-1 17-5 20z" fill="${hair}"/>`,
    bald: `<path d="M31 42c2-12 9-18 19-18s17 6 19 18c-5-5-11-7-19-7s-14 2-19 7z" fill="${hair}" opacity=".5"/>`,
    cap: `<path d="M28 43c0-13 10-21 22-21s22 8 22 21z" fill="${hair}"/><path d="M50 40h28c0 3-3 5-7 5H50z" fill="${hair}"/>`,
  };
  return `<svg viewBox="0 0 100 100" class="face"><rect width="100" height="100" fill="${bg}"/>
    <path d="M14 100c2-20 17-30 36-30s34 10 36 30z" fill="${shirt}"/>
    <rect x="43" y="58" width="14" height="14" rx="5" fill="${skin}"/>
    <ellipse cx="50" cy="46" rx="18" ry="21" fill="${skin}"/>
    ${hairs[style] || ''}
    <circle cx="43" cy="47" r="2.2" fill="#222"/><circle cx="57" cy="47" r="2.2" fill="#222"/>
    <path d="M43 57q7 6 14 0" stroke="#7a3b2e" stroke-width="2.4" fill="none" stroke-linecap="round"/></svg>`;
}
const PEOPLE = {
  maria: () => face('#e8b48f', '#3b2416', '#a32638', 'long', '#f6dcc4'),
  gus: () => face('#c98b62', '#2a1d14', '#1d6b4a', 'cap', '#d6e8de'),
  ann: () => face('#f1c9a8', '#c98a3c', '#2a6fdb', 'long', '#dbe6f7'),
  joe: () => face('#8d5a3b', '#1b1310', '#c97a00', 'short', '#f3e2c4'),
  walt: () => face('#efc19c', '#9aa0a6', '#4d5562', 'bald', '#e6e3dc'),
};

// The phone at a table: felt, board, a big face for whoever's turn it is, your cards, the buttons.
function phoneTable(extra = '') {
  return `<div class="phone"><div class="screen">${extra}
    <div class="ph-top"><b>Friday game</b><span class="ph-fair">✓ Fair</span></div>
    <div class="ph-stage"><div class="ph-felt">
      <div class="ph-seat" style="left:50%;top:2%"><div class="ph-cards">${back()}${back()}</div><div class="ph-plate"><b>Walt</b><span>4,180</span></div></div>
      <div class="ph-seat" style="left:12%;top:24%"><div class="ph-cards">${back()}${back()}</div><div class="ph-plate"><b>Ann</b><span>2,960</span><em class="tg call">Called 60</em></div></div>
      <div class="ph-seat turn" style="left:88%;top:24%"><div class="ph-cards">${back()}${back()}</div><div class="ph-plate"><b>Gus</b><span>3,340</span></div></div>
      <div class="ph-pop">Gus raises to 180</div>
      <div class="ph-board">${card('A', '♠')}${card('K', '♥')}${card('9', '♠')}${card('4', '♦')}${slot()}</div>
      <div class="ph-pot">Pot 420</div>
      <div class="ph-bigface">${PEOPLE.gus()}<span>Gus</span></div>
      <div class="ph-seat me" style="left:50%;top:92%"><div class="ph-cards">${card('A', '♥')}${card('Q', '♥')}</div><div class="ph-plate"><b>You</b><span>3,620</span></div><div class="ph-hand">Pair of Aces</div></div>
    </div></div>
    <div class="ph-actions"><span class="b fold">Fold</span><span class="b call">Call 180</span><span class="b raise">Raise</span></div>
  </div></div>`;
}

// Live video at the table: a wall of friends' faces, whoever's turn it is big, someone talking.
const facesSection = (o = {}) => `<section class="faces" id="faces">
  <div class="fc-copy"><span class="pill">Live video, built in</span>
    <h2>${o.h2 || 'See their faces.<br><span class="accent">Hear the trash talk.</span>'}</h2>
    <p class="lead">${o.lead || 'Turn on your camera and everyone at the table sees you, right in the browser: no app, no meeting link, no extra account. Whoever’s turn it is shows up big, so you can watch them sweat.'}</p>
    <ul class="ticks">
      <li><b>You choose when you’re seen:</b> only on your turn, the whole time you’re in the hand, or always.</li>
      <li><b>Hold Talk to speak</b>, like a walkie-talkie. Nobody hears your kitchen.</li>
      <li><b>Camera is optional.</b> Play with or without it.</li>
    </ul>
    <p><a class="btn big primary" href="${o.href || '/play'}">${o.cta || 'Try it with friends'}</a></p></div>
  <div class="fc-art" aria-hidden="true">
    <div class="fc-big">${PEOPLE.maria().replace('class="face"', 'class="face" preserveAspectRatio="xMidYMid slice"')}<span class="fc-live"><i></i>LIVE</span><span class="fc-name">Maria · her turn</span><span class="fc-think">Thinking… 0:14</span></div>
    <div class="fc-row">
      <div class="fc-tile talk">${PEOPLE.gus()}<span class="fc-name">Gus</span><span class="fc-wave"><i></i><i></i><i></i><i></i></span></div>
      <div class="fc-tile">${PEOPLE.ann()}<span class="fc-name">Ann</span></div>
      <div class="fc-tile">${PEOPLE.walt()}<span class="fc-name">Walt</span></div>
      <div class="fc-tile me">${PEOPLE.joe()}<span class="fc-name">You</span></div>
    </div>
    <div class="fc-bubble">${o.bubble || '“Maria, you’ve got nothing!”'}<small>Gus, holding Talk</small></div>
    <div class="fc-talk"><span>🎙</span>Hold to talk</div>
  </div>
</section>`;

// A phone showing a text from a friend with the table link.
function phoneInvite() {
  return `<div class="phone small"><div class="screen msg">
    <div class="msg-top"><span class="av">${PEOPLE.maria()}</span><b>Maria</b></div>
    <div class="bub them">Poker at 8? Same crew.</div>
    <div class="bub them link"><b>abesden.com/t/K7Q2MX</b><span>Friday game · Abe’s Den</span></div>
    <div class="bub me">In. Dealing you out of my money 😄</div>
    <div class="bub them">Play chips only, you’re safe</div>
  </div></div>`;
}

// A bar wall with the TV showing tonight's game, a real QR, and a phone in front.
function barScene() {
  return `<div class="bar">
    <div class="bar-wall"></div>
    <div class="tv"><div class="tv-screen">
      <div class="tv-left">
        <div class="tv-head"><b>Tuesday Night Hold’em</b><span>Blinds 100/200 · next level 6:12</span></div>
        <div class="tv-felt">
          <div class="tv-board">${card('J', '♣')}${card('J', '♦')}${card('7', '♠')}${slot()}${slot()}</div>
          <div class="tv-pot">Pot 2,400</div>
        </div>
        <div class="tv-lead"><span>1 <b>Dee</b> 18,400</span><span>2 <b>Marco</b> 12,950</span><span>3 <b>Lynn</b> 9,300</span></div>
      </div>
      <div class="tv-right">
        <div class="tv-sp"><span class="tv-logo">HB</span><div><small>Tonight’s prize from</small><b>Hometown Brewing</b></div></div>
        <div class="tv-qr" id="tvqr"></div>
        <b class="tv-scan">Scan to play free</b>
        <small>abesden.com</small>
      </div>
    </div></div>
    <div class="bar-counter"></div>
    <div class="pint" style="left:14%"></div><div class="pint" style="left:24%;transform:scale(.9)"></div><div class="pint stout" style="left:78%"></div>
  </div>`;
}

// A laptop at a team game: the table with a ring of coworkers' faces, one big because it's their turn,
// and a team-chat window in front with the invite.
function laptopTeam() {
  const ring = [['ann', 'Priya', 8, 30], ['joe', 'Marcus', 8, 70], ['walt', 'Dave', 92, 30], ['maria', 'Rosa', 92, 70]];
  return `<div class="laptop"><div class="lid"><div class="lscreen">
      <div class="lt-top"><b>Friday Hold’em · Northwind Supply</b><span>Only @northwind.com · 7 playing</span></div>
      <div class="lt-stage"><div class="lt-felt">
        <div class="lt-board">${card('Q', '♠')}${card('Q', '♦')}${card('5', '♣')}${card('2', '♥')}${slot()}</div>
        <div class="lt-pot">Pot 1,250</div>
      </div>
      ${ring.map(([who, name, x, y]) => `<div class="lt-face" style="left:${x}%;top:${y}%">${PEOPLE[who]()}<span>${name}</span></div>`).join('')}
      <div class="lt-face big" style="left:50%;top:6%">${PEOPLE.gus()}<span>Tom · his turn</span></div>
      <div class="lt-pop">Tom raises to 400</div>
      </div>
    </div></div><div class="base"></div>
    <div class="chat"><div class="chat-head"># team-fun</div>
      <div class="chat-msg"><span class="av">${PEOPLE.maria()}</span><div><b>Rosa</b><p>Poker at 4:30, last hour of the week. It starts when 6 of us sit down 🙂</p><em>abesden.com/m/NW4PKR</em></div></div>
      <div class="chat-msg"><span class="av">${PEOPLE.joe()}</span><div><b>Marcus</b><p>In from home. Bringing my poker face.</p></div></div>
    </div>
  </div>`;
}

// ---------- shared chrome ----------
const NAV = [['/', 'Home'], ['/friends/', 'Game night'], ['/teams/', 'For teams'], ['/bars/', 'For bars'], ['/sponsors/', 'Sponsors'], ['/fair', 'Fair shuffle'], ['/contact/', 'Contact']];
function page({ path, title, desc, body, script = '', head = '' }) {
  return `<!DOCTYPE html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${title}</title>
<meta name="description" content="${desc}">
${PREVIEW ? '<meta name="robots" content="noindex">' : ''}
<meta property="og:title" content="${title}"><meta property="og:description" content="${desc}">
<meta property="og:image" content="https://abesden.com/og-site.png?v=2"><link rel="canonical" href="https://abesden.com${path}"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/icons/icon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Inter+Tight:wght@700;800;900&display=swap">
<link rel="stylesheet" href="/site.css?v=${Date.now().toString(36)}">
${head}</head><body>
<header class="nav"><a class="logo" href="/"><img src="/logo.svg" alt="">Abe’s Den</a>
  <nav>${NAV.map(([h, l]) => `<a href="${h}" class="${h === path ? 'on' : ''}">${l}</a>`).join('')}</nav>
  <a class="btn play" href="/play">Play free</a></header>
<main>${body}</main>
<footer class="foot"><div><b>Abe’s Den</b> · Texas Hold’em with play chips only. No money, ever: no buy-ins, no chip sales, no cash prizes from players.</div>
  <div><a href="/contact/">Contact us</a> · <a href="/terms">Terms</a> · <a href="/fair">Fair shuffle</a> · <a href="/verify">Check a hand</a> · A <a href="https://webpros.net">Web Pros</a> product</div></footer>
${script}
</body></html>`;
}

// ---------- pages ----------
const home = page({
  path: '/', title: 'Abe’s Den · Poker night, anywhere',
  desc: 'Texas Hold’em with friends on your phones. See their faces, check every shuffle. Free, play chips only.',
  body: `
<section class="hero">
  <div class="hero-copy">
    <span class="pill">Free · live video with friends · play chips only</span>
    <h1>Poker night,<br><span class="accent">anywhere.</span></h1>
    <p class="lead">Texas Hold’em with your crew on your phones. See their faces when it’s their turn, hear the table talk, and know every shuffle is honest.</p>
    <div class="ctas"><a class="btn big primary" href="/play">Deal me in</a><a class="btn big ghost" href="#faces">See the faces ↓</a></div>
  </div>
  <div class="hero-art">${phoneTable()}<div class="fan">${card('A', '♠', 'f1')}${card('A', '♥', 'f2')}${card('A', '♦', 'f3')}</div></div>
</section>
${facesSection()}
<section class="doors">
  <a class="door" href="/friends/"><span class="num">1</span><h3>Game night with friends</h3><p>Make a table, text the code, and it starts when everyone sits down. Faces and voices at the table.</p><span class="go">How it works →</span></a>
  <a class="door" href="/bars/"><span class="num">2</span><h3>A busy night at your bar</h3><p>Your TV runs the tournament, players join from their phones, a sponsor puts up the prize.</p><span class="go">For bars →</span></a>
  <a class="door" href="/teams/"><span class="num">3</span><h3>Your team, off the clock</h3><p>A private game only your coworkers can join. From their desk or couch, about an hour, faces at the table.</p><span class="go">For teams →</span></a>
  <a class="door" href="/fair"><span class="num">4</span><h3>Every shuffle, checked</h3><p>Each hand is locked before the deal and your phone proves it afterwards. No trust needed.</p><span class="go">See how →</span></a>
</section>`,
  // Apps installed before 12-09 open / (their start_url): send them, and old /?play=1 links, to the game.
  head: `<script>if (matchMedia('(display-mode: standalone)').matches || navigator.standalone || /[?&]play/.test(location.search)) location.replace('/play');</script>`,
  script: `<script>try { if (localStorage.getItem('sd.member')) { const b = document.querySelector('.btn.play'); b.textContent = 'Open the game'; } } catch {}</script>`,
});

const friends = page({
  path: '/friends/', title: 'Game night · Abe’s Den',
  desc: 'Make a table, text the code, play Hold’em with friends and see their faces. Free, play chips only.',
  body: `
<section class="hero">
  <div class="hero-copy">
    <span class="pill">For friends and family</span>
    <h1>Your table.<br><span class="accent">Their faces.</span></h1>
    <p class="lead">The old Friday game, back together from wherever everyone lives. Nobody installs anything: it opens in the phone’s browser.</p>
    <div class="ctas"><a class="btn big primary" href="/play">Make a table</a></div>
  </div>
  <div class="hero-art two">${phoneInvite()}${phoneTable()}</div>
</section>
${facesSection()}
<section class="beats">
  <div class="beat"><span class="num">1</span><h3>Make a table, text the code</h3><p>Cash game or tournament, blinds, chips and the clock. Share one link.</p></div>
  <div class="beat"><span class="num">2</span><h3>It starts when they sit</h3><p>Pick “start when 6 sit down” and go get a drink. The first hand deals itself.</p></div>
  <div class="beat"><span class="num">3</span><h3>See them, hear them</h3><p>Whoever’s turn it is shows up big. Hold Talk to needle your brother-in-law.</p></div>
  <div class="beat"><span class="num">4</span><h3>Big, clear cards</h3><p>Made for phones and older eyes: large cards, plain words for every move, a four-colour deck if you like.</p></div>
</section>
<section class="price">
  <div><h2>Free.</h2><p>Play chips only. No money changes hands in the game, ever, so it is just a game night.</p></div>
  <a class="btn big primary" href="/play">Deal me in</a>
</section>`,
});

const bars = page({
  path: '/bars/', title: 'For bars · Abe’s Den',
  desc: 'A free-to-enter Hold’em tournament on your TV fills a slow night. Players join from their phones; a sponsor puts up the prize.',
  body: `
<section class="hero">
  <div class="hero-copy">
    <span class="pill">For bars, pubs and breweries</span>
    <h1>Fill your<br><span class="accent">Tuesday.</span></h1>
    <p class="lead">A Hold’em tournament on the TV you already have. No dealer, no tables, no chips to count: players join from their phones and stay for the whole game.</p>
    <div class="ctas"><a class="btn big primary" href="#pilot">Join the free pilot</a><a class="btn big ghost" href="#roi">Run your numbers ↓</a></div>
  </div>
  <div class="hero-art wide">${barScene()}</div>
</section>
<section class="beats">
  <div class="beat"><span class="num">1</span><h3>Pick your night</h3><p>We set up a weekly tournament with your bar’s name and a fixed TV address like abesden.com/tv/joes-pub.</p></div>
  <div class="beat"><span class="num">2</span><h3>Your TV runs it</h3><p>Sign-ups with a QR code, the live table, the blind clock, then the winner. Any browser, a Fire Stick, or a Simpleshow slide.</p></div>
  <div class="beat"><span class="num">3</span><h3>Players use their phones</h3><p>Free, nothing to install. A game runs a couple of hours: that is two hours of orders.</p></div>
  <div class="beat"><span class="num">4</span><h3>A sponsor puts up the prize</h3><p>A brewery or local business gets its logo on the TV and every phone. Free to enter, always.</p></div>
</section>
<section class="dark" id="roi">
  <div class="roi-copy"><span class="pill ondark">Your numbers, not ours</span><h2>What a poker night is worth to you</h2>
    <p>Move the sliders to match your bar. Only count people who would not have come in otherwise.</p>
    <p class="fine">For comparison: hosted trivia usually costs a bar about $175 to $200 a night.</p></div>
  <div class="calc">
    <label>Extra people each poker night <output id="o-p"></output><input type="range" id="p" min="4" max="60" value="12"></label>
    <label>What each spends <output id="o-s"></output><input type="range" id="s" min="10" max="60" value="25" step="1"></label>
    <label>Your profit on that spend <output id="o-m"></output><input type="range" id="m" min="40" max="85" value="70"></label>
    <label>Poker nights a month <output id="o-n"></output><input type="range" id="n" min="1" max="12" value="4"></label>
    <div class="calc-out"><div><small>Extra profit a month</small><b id="out">$0</b></div><div><small>A year</small><b id="year">$0</b></div></div>
  </div>
</section>
<section class="report-show" id="report">
  <div class="rs-copy"><span class="pill">The morning after</span><h2>Proof it <span class="accent">paid off.</span></h2>
    <p>After every poker night you get a private link: how many came, how many were new faces, how many came back, and how long they stayed. Type in the night’s sales and a typical night’s, and it shows you the difference, week after week.</p>
    <p><a class="btn big primary" href="/report/sample" target="_blank">Open the sample report</a></p>
    <p class="fine">Made-up numbers for a made-up bar. No player names or emails ever reach the bar or the sponsor without the player saying yes.</p></div>
  <div class="rs-frame"><div class="rs-bar"><i></i><i></i><i></i><span>abesden.com/report/your-bar</span></div><iframe src="/report/sample" loading="lazy" title="A sample poker-night report" tabindex="-1"></iframe></div>
</section>
<section class="sponsor">
  <div><h2>What a sponsor gets</h2><p>Sponsors pay for being seen by a room full of locals for two hours. After every game they get a report.</p><p><a class="btn ghost" href="/sponsors/">Sponsors wanted →</a></p></div>
  <ul class="ticks">
    <li><b>Their logo on the TV</b> all game long, and on the winner screen.</li>
    <li><b>A card on every player’s phone</b> at each blind level.</li>
    <li><b>A list of players who asked</b> to hear from them (opt-in only).</li>
    <li><b>The numbers:</b> players, minutes played, times their message was seen.</li>
  </ul>
</section>
<section class="price" id="pilot">
  <div><h2>Free pilot for the first bars.</h2><p>Six weeks, one night a week, set up for you. We count players and return visits, you type in how the night’s sales compared, and <a href="/report/sample">the report</a> keeps score. Then we set a fair monthly price together.</p></div>
  <a class="btn big primary" href="/contact/?about=bar">Ask about the pilot</a>
</section>
<p class="legal">Free to enter, no purchase necessary. Play chips only: Abe’s Den is not gambling. Prizes come only from a sponsor, under official rules for each game.</p>`,
  script: `<script type="module">
import qrcode from '/js/vendor/qrcode.js';
const q = qrcode(0, 'M'); q.addData('https://abesden.com/'); q.make();
const n = q.getModuleCount(); let d = '';
for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += 'M' + c + ',' + r + 'h1v1h-1z';
document.getElementById('tvqr').innerHTML = '<svg viewBox="-2 -2 ' + (n + 4) + ' ' + (n + 4) + '" shape-rendering="crispEdges"><rect x="-2" y="-2" width="' + (n + 4) + '" height="' + (n + 4) + '" fill="#fff"/><path d="' + d + '" fill="#111"/></svg>';
const $ = (id) => document.getElementById(id);
const money = (v) => '$' + Math.round(v).toLocaleString('en-US');
function calc() {
  const p = +$('p').value, s = +$('s').value, m = +$('m').value, n = +$('n').value;
  $('o-p').textContent = p; $('o-s').textContent = money(s); $('o-m').textContent = m + '%'; $('o-n').textContent = n;
  const month = p * s * (m / 100) * n;
  $('out').textContent = money(month); $('year').textContent = money(month * 12);
}
['p', 's', 'm', 'n'].forEach((id) => $(id).addEventListener('input', calc)); calc();
</script>`,
});

const teams = page({
  path: '/teams/', title: 'For teams · Abe’s Den',
  desc: 'A private poker game only your coworkers can join. Play from anywhere, about an hour, faces at the table. Play chips only.',
  body: `
<section class="hero">
  <div class="hero-copy">
    <span class="pill">For teams and companies</span>
    <h1>Hang out.<br><span class="accent">Off the clock.</span></h1>
    <p class="lead">A private Hold’em game only your coworkers can join. No venue, no carpool, no late night: they play from their desk or their couch, see each other’s faces, and are done in about an hour.</p>
    <div class="ctas"><a class="btn big primary" href="#pilot">Set up a team game</a></div>
  </div>
  <div class="hero-art wide">${laptopTeam()}</div>
</section>
${facesSection({ h2: 'See your team.<br><span class="accent">Hear the banter.</span>',
  lead: 'Remote, hybrid and office folks at one table, face to face. Cameras run right in the browser: no meeting link, nothing to install. Whoever’s turn it is shows up big, so even the quiet ones get their moment.',
  bubble: '“Maria, bluffing the boss again?”', cta: 'Set up a team game', href: '/contact/?about=team' })}
<section class="beats">
  <div class="beat"><span class="num">1</span><h3>We set it up for your company</h3><p>Only people who sign in with your company email can join. Remote, hybrid and office folks at one table.</p></div>
  <div class="beat"><span class="num">2</span><h3>Post one link in team chat</h3><p>It starts by itself when enough people sit down. Nobody has to organize, nobody installs anything.</p></div>
  <div class="beat"><span class="num">3</span><h3>Faces and table talk</h3><p>Whoever’s turn it is shows up big. Hold Talk to rib your manager. New players get plain words for every move.</p></div>
  <div class="beat"><span class="num">4</span><h3>Bragging rights</h3><p>Standings on the screen, a winner at the end. Put up a prize if you like: a parking spot, lunch, a trophy.</p></div>
</section>
<section class="dark">
  <div><span class="pill ondark">Low commitment, on purpose</span><h2>Easier to say yes to than happy hour</h2></div>
  <ul class="ticks light">
    <li><b>No money in the game.</b> Play chips only, nothing to buy, so it is a game, not gambling.</li>
    <li><b>Short.</b> About an hour, or a come-and-go table over lunch.</li>
    <li><b>From anywhere.</b> A laptop or a phone. Camera optional.</li>
    <li><b>Fair for everyone.</b> Every shuffle can be checked, so nobody wonders.</li>
  </ul>
</section>
<section class="sponsor">
  <div><h2>Customer nights, too</h2><p>Vendors and sales teams: host a poker night for your customers, with your logo on every table and the screen. A friendly hour together does more than another lunch-and-learn.</p></div>
  <ul class="ticks">
    <li><b>Invite-only</b>, with your branding.</li>
    <li><b>Prizes you choose</b>, under official rules we write for each game.</li>
    <li><b>A list of who came</b> and who asked to hear from you.</li>
  </ul>
</section>
<section class="price" id="pilot">
  <div><h2>Free for the first teams.</h2><p>Tell us your company and a day. We set up the game and the email lock, and you post the link. After the pilot, a simple price per event.</p></div>
  <a class="btn big primary" href="/contact/?about=team">Set up a team game</a>
</section>
<p class="legal">Play chips only: Abe’s Den is not gambling. Prizes come from the company, never from players. A prize an employer gives an employee may count as pay; your HR or payroll team will know how to handle it.</p>`,
});

// A sponsor's card popping up on a player's phone, the way the real game shows it at each blind level.
const spCard = `<div class="ph-sp"><span class="tv-logo">HB</span><div><small>Blinds are up to 100/200 · brought to you by</small><b>Hometown Brewing</b><em>Show this screen: $2 off a pint tonight</em></div></div>`;

const sponsors = page({
  path: '/sponsors/', title: 'Sponsors wanted · Abe’s Den',
  desc: 'Put your business on game night: your logo on the bar TV and every player’s phone, for a prize you choose.',
  body: `
<section class="hero">
  <div class="hero-copy">
    <span class="pill">Sponsors wanted</span>
    <h1>Put your name<br>on <span class="accent">game night.</span></h1>
    <p class="lead">Local businesses put up a prize for a free tournament at a bar, a company team night or a charity game. In return, a room full of people sees your name for two hours, on the big screen and on their own phones.</p>
    <div class="ctas"><a class="btn big primary" href="/sponsors/start/">Sponsor a game</a><a class="btn big ghost" href="/bars/">See the bar side →</a></div>
  </div>
  <div class="hero-art">${phoneTable(spCard)}</div>
</section>
<section class="beats">
  <div class="beat"><span class="num">1</span><h3>Pick a game</h3><p>A weekly bar night near your shop, a company’s team game, or a charity night. We match you up.</p></div>
  <div class="beat"><span class="num">2</span><h3>Choose the prize</h3><p>A gift card, a growler, a dinner, or money given to a charity in the winner’s name. Your call.</p></div>
  <div class="beat"><span class="num">3</span><h3>Be seen all night</h3><p>Your logo on the TV and the winner screen, and a card on every phone at each blind level with your offer.</p></div>
  <div class="beat"><span class="num">4</span><h3>Get the numbers</h3><p>After the game: players, minutes played, how many times your message was seen, and who asked to hear from you.</p></div>
</section>
<section class="dark">
  <div><span class="pill ondark">Who sponsors</span><h2>Good fits</h2><p>Anyone who wants locals, or a certain crowd, to remember their name.</p></div>
  <ul class="ticks light">
    <li><b>Breweries and distributors</b> at the bars that pour them.</li>
    <li><b>Shops and restaurants</b> near the bar: an offer people can use tonight.</li>
    <li><b>Banks, dealers, insurance and real-estate agents</b> who sponsor local teams already.</li>
    <li><b>Charities and causes</b>: a game where the prize is a donation.</li>
  </ul>
</section>
<section class="price" id="ask">
  <div><h2>Set it up in five minutes.</h2><p>Pick a night, name the prizes, pay by card. Your game, its TV address and your private report link arrive by email right away. Prizes are vouchers used at your place, so every winner comes back through your door. Something bigger in mind? <a href="/contact/?about=sponsor">Talk to us.</a></p></div>
  <a class="btn big primary" href="/sponsors/start/">Sponsor a game</a>
</section>
<p class="legal">Every sponsored game is free to enter with no purchase necessary, and runs under official rules. Play chips only: Abe’s Den is not gambling. Winners must be 18 or older; some states are excluded where the rules require it.</p>`,
});

// ---------- sponsor a game, self-serve (src/sponsor.js): form -> Stripe Checkout -> /sponsors/thanks/ ----------
const sponsorStart = page({
  path: '/sponsors/start/', title: 'Sponsor a game · Abe’s Den',
  desc: 'Sponsor a free Hold’em game night: pick a night, name the prizes, pay by card. Your game is ready in minutes.',
  body: `
<section class="contact spx">
  <div class="ct-copy"><span class="pill">Sponsor a game</span><h1>Your name on <span class="accent">game night.</span></h1>
    <p class="lead">Pick a night, name the prizes, pay by card. The game sets itself up and the links land in your inbox right away.</p>
    <ul class="ticks">
      <li><b>Free for players, always.</b> You pay for the game night, never for a chance to win.</li>
      <li><b>Prizes are vouchers at your place.</b> The winner shows it on their phone, your staff hold a button to mark it used. Every winner walks back in.</li>
      <li><b>Your logo and offer</b> on the bar TV, the winner screen and every player’s phone at each blind level.</li>
      <li><b>A private report:</b> players, hours played, times your name was seen, vouchers used.</li>
    </ul>
    <p class="fine">Players sign in and play on their phones from anywhere in the US. Put your TV address on a screen at your place and the room plays together.</p></div>
  <form class="ct-form" id="sf" novalidate>
    <div class="sp-test" id="sptest" hidden>Test mode: use card 4242 4242 4242 4242, any future date, any CVC. No real money moves, and the game is a hidden test run.</div>
    <fieldset class="sp-plans" id="plans"><legend>Package</legend><p class="muted">Loading prices…</p></fieldset>
    <div class="ct-two"><label>Business name<input name="business" maxlength="60" autocomplete="organization" required></label>
      <label>Your email<input name="email" type="email" maxlength="120" autocomplete="email" required></label></div>
    <div class="ct-two"><label><span>Website <small>(optional)</small></span><input name="url" maxlength="200" placeholder="https://"></label>
      <label><span>Phone <small>(optional)</small></span><input name="phone" type="tel" maxlength="30" autocomplete="tel"></label></div>
    <div class="ct-two"><label>First game starts<input name="start" type="datetime-local" required></label>
      <label><span>Game name <small>(optional)</small></span><input name="game" maxlength="60" placeholder="e.g. Tuesday Poker Night"></label></div>
    <label><span>Your logo <small>(square works best, optional)</small></span><input name="logo" type="file" accept="image/*"></label>
    <div class="sp-prizes"><b>Prizes</b> <small>(what winners get at your place, e.g. a $50 bar tab)</small>
      <div class="ct-two three"><input name="p1" maxlength="120" placeholder="1st place" required><input name="p2" maxlength="120" placeholder="2nd (optional)"><input name="p3" maxlength="120" placeholder="3rd (optional)"></div></div>
    <div class="ct-two"><label>Winners use their voucher at<input name="redeemAt" maxlength="80" placeholder="e.g. Joe’s Pub, 12 Main St" required></label>
      <label><span>Total prize value ($) <small>(for the rules)</small></span><input name="value" type="number" min="0" max="100000" step="1" required></label></div>
    <label><span>If only one player shows up <small>(we wait 15 minutes past the start for a second)</small></span><select name="alone"><option value="cancel">Cancel that night, no prize</option><option value="win">That player wins 1st prize</option></select></label>
    <label><span>Your offer <small>(shown to every player when they go out, optional)</small></span><input name="offer" maxlength="240" placeholder="e.g. Half-price wings until 9pm with this screen"></label>
    <label class="hp" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off"></label>
    <label class="sp-agree"><input type="checkbox" name="agree"> <span>I’ll honor the vouchers for 30 days, and I agree to the <a href="/terms#sponsors" target="_blank">sponsor terms</a>.</span></label>
    <p class="ct-err" id="serr" hidden></p>
    <button class="btn big primary" type="submit" id="sbtn">Continue to payment</button>
    <p class="fine">Payment by card through Stripe. Your statement says WEB PROS ABES DEN.</p>
  </form>
</section>`,
  script: `<script>
const f = document.getElementById('sf'), err = document.getElementById('serr'), btn = document.getElementById('sbtn');
const pad = (n) => String(n).padStart(2, '0');
const d = new Date(Date.now() + 2 * 86400000); d.setHours(19, 0, 0, 0);
f.start.value = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T19:00';
f.business.addEventListener('input', () => { if (!f.redeemAt.dataset.touched) f.redeemAt.value = f.business.value; });
f.redeemAt.addEventListener('input', () => { f.redeemAt.dataset.touched = 1; });
fetch('/api/sponsor/plans').then((r) => r.json()).then((j) => {
  document.getElementById('plans').innerHTML = '<legend>Package</legend>' + Object.entries(j.plans).map(([k, p], i) =>
    '<label class="sp-plan"><input type="radio" name="plan" value="' + k + '"' + (i === 0 ? ' checked' : '') + '><span><b>' + p.label + '</b><em>$' + (p.cents / 100).toFixed(0) + '</em><small>' + (p.nights > 1 ? '$' + (p.cents / 100 / p.nights).toFixed(2).replace('.00', '') + ' a night, same time each week' : 'One tournament, as many as 90 players') + '</small></span></label>').join('');
  document.getElementById('sptest').hidden = !j.test;
  if (!j.ready) { err.innerHTML = 'Card payments are not switched on yet. <a href="/contact/?about=sponsor">Write to us</a> and we will set your game up by hand.'; err.hidden = false; btn.disabled = true; }
});
async function shrink(file) {
  if (!file || !file.size) return null;
  const img = await createImageBitmap(file);
  const k = Math.min(1, 256 / Math.max(img.width, img.height));
  const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  let u = c.toDataURL('image/png'); if (u.length > 190000) u = c.toDataURL('image/jpeg', 0.85);
  return u;
}
f.onsubmit = async (e) => {
  e.preventDefault();
  err.hidden = true; btn.disabled = true; btn.textContent = 'One moment…';
  try {
    const fd = new FormData(f), body = Object.fromEntries(fd);
    delete body.logo;
    body.logo = await shrink(fd.get('logo')).catch(() => null);
    body.startAt = new Date(fd.get('start')).getTime();
    body.agree = !!fd.get('agree');
    body.tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const r = await fetch('/api/sponsor/checkout', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.url) throw new Error(j.error || 'Could not start the payment. Please try again.');
    location.href = j.url;
  } catch (x) { err.textContent = x.message; err.hidden = false; btn.disabled = false; btn.textContent = 'Continue to payment'; }
};
</script>`,
});

const sponsorThanks = page({
  path: '/sponsors/thanks/', title: 'You’re set up · Abe’s Den', desc: 'Your sponsored game night on Abe’s Den.',
  head: '<meta name="robots" content="noindex">',
  body: `
<section class="spdone"><div class="ct-done" id="td"><h2>Setting up your game…</h2><p>This takes a few seconds.</p></div></section>`,
  script: `<script>
const q = new URLSearchParams(location.search), box = document.getElementById('td');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const when = (t) => new Date(t).toLocaleString('en-US', { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
async function go(tries) {
  const r = await fetch('/api/sponsor/confirm', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ o: q.get('o'), s: q.get('s') }) });
  const j = await r.json().catch(() => ({}));
  if (r.status === 409 && tries < 10) return setTimeout(() => go(tries + 1), 2000);
  if (!r.ok) { box.innerHTML = '<h2>Almost.</h2><p>' + esc(j.error || 'Something went wrong.') + '</p><p>We have your payment. <a href="/contact/?about=sponsor">Write to us</a> if the email doesn’t arrive in a few minutes.</p>'; return; }
  const o = location.origin, rep = o + '/report/' + j.venue + '#k=' + j.key;
  box.innerHTML = (j.test ? '<div class="sp-test">TEST RUN: hidden from the public list.</div>' : '') +
    '<h2>You’re set up.</h2><p>We emailed you all of this too. Keep that email: the report link is private.</p>' +
    '<div class="sp-links">' + j.codes.map((c, i) => '<a href="/m/' + c.code + '" target="_blank"><small>' + (j.codes.length > 1 ? 'Night ' + (i + 1) : 'Your game') + '</small><b>' + when(c.startAt) + '</b><span>' + o.replace('https://', '') + '/m/' + c.code + '</span></a>').join('') +
    '<a href="/tv/' + j.venue + '" target="_blank"><small>TV address (put it on a screen at your place)</small><b>' + o.replace('https://', '') + '/tv/' + j.venue + '</b><span>Always shows your current or next game</span></a>' +
    '<a href="' + esc(rep) + '" target="_blank"><small>Your private report</small><b>Players, hours, vouchers used</b><span>Fills in after each night</span></a></div>' +
    '<p class="fine">Share the game link with your customers. Winners get a voucher to show your staff; they hold the button on it to mark it used.</p>';
}
if (q.get('o') && q.get('s')) go(0); else box.innerHTML = '<h2>Nothing to show.</h2><p>This page opens after a payment.</p>';
</script>`,
});

// Free re-run: a paid night cancelled for want of players; the sponsor picks a new date (link in their email).
const sponsorRerun = page({
  path: '/sponsors/rerun/', title: 'Your free re-run · Abe’s Den', desc: 'Pick a new date for your free game night.',
  head: '<meta name="robots" content="noindex">',
  body: `
<section class="spdone"><div class="ct-done" id="rr"><h2>One moment…</h2></div></section>`,
  script: `<script>
const q = new URLSearchParams(location.search), box = document.getElementById('rr');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const when = (t) => new Date(t).toLocaleString('en-US', { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const post = async (b) => { const r = await fetch('/api/sponsor/rerun', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ o: q.get('o'), k: q.get('k'), ...b }) }); return { ok: r.ok, j: await r.json().catch(() => ({})) }; };
function booked(j) {
  const o = location.origin.replace('https://', '');
  box.innerHTML = '<h2>You’re booked.</h2><p>We emailed you this too.</p><div class="sp-links">' +
    j.codes.map((c) => '<a href="/m/' + c.code + '" target="_blank"><small>Your free night</small><b>' + when(c.startAt) + '</b><span>' + o + '/m/' + c.code + '</span></a>').join('') +
    '<a href="/tv/' + esc(j.venue) + '" target="_blank"><small>Your TV address (unchanged)</small><b>' + o + '/tv/' + esc(j.venue) + '</b><span>Shows this night when it comes up</span></a></div>' +
    '<p class="fine">Share the game link with your customers so more people sign up this time.</p>';
}
(async () => {
  const { j } = await post({});
  if (j.error) { box.innerHTML = '<h2>Hmm.</h2><p>' + esc(j.error) + '</p><p><a href="/contact/?about=sponsor">Write to us</a> and a person will sort it out.</p>'; return; }
  if (j.left < 1) { box.innerHTML = '<h2>Already booked.</h2><p>' + (j.reruns || []).map((n) => 'Your free night: <a href="/m/' + n.code + '">' + when(n.startAt) + '</a>').join('<br>') + '</p>'; return; }
  box.innerHTML = (j.test ? '<div class="sp-test">TEST RUN: hidden from the public list.</div>' : '') +
    '<h2>Your next night is on us.</h2><p>Not enough players signed up last time, so ' + esc(j.business) + ' gets a free game night. Same prizes, same TV address. Pick when:</p>' +
    '<form class="ct-form" id="rf"><label><span>New date and time</span><input type="datetime-local" name="start" required></label>' +
    '<p class="ct-err" id="re" hidden></p><button class="btn big primary" id="rb">Book my free night</button></form>';
  const f = document.getElementById('rf');
  f.onsubmit = async (e) => {
    e.preventDefault();
    const b = document.getElementById('rb'), er = document.getElementById('re');
    b.disabled = true; b.textContent = 'Setting it up…'; er.hidden = true;
    const r = await post({ startAt: new Date(f.start.value).getTime() });
    if (r.ok) return booked(r.j);
    er.textContent = r.j.error || 'Could not book it. Please try again.'; er.hidden = false; b.disabled = false; b.textContent = 'Book my free night';
  };
})();
</script>`,
});

// ---------- contact: every message becomes a ticket (kept in /admin) and is emailed on ----------
const contact = page({
  path: '/contact/', title: 'Contact · Abe’s Den',
  desc: 'Questions about a bar night, sponsoring a game, a team game or playing? Write to a person at Abe’s Den.',
  body: `
<section class="contact">
  <div class="ct-copy"><span class="pill">Talk to a person</span><h1>Say <span class="accent">hello.</span></h1>
    <p class="lead">A bar night, a sponsor prize, a team game, or help at the table. A person reads every message and answers by email, usually within a day.</p>
    <ul class="ticks"><li><b>You get a ticket number</b> and a copy of your message by email.</li><li><b>Bars and sponsors:</b> the pilot is free. Tell us your town and the night you have in mind.</li></ul></div>
  <form class="ct-form" id="cf" novalidate>
    <label>What is it about?<select name="about">
      <option value="bar">A bar or venue</option><option value="sponsor">Sponsoring a game</option><option value="team">A team or company game</option>
      <option value="player">Help with playing</option><option value="other">Something else</option></select></label>
    <div class="ct-two"><label>Your name<input name="name" maxlength="80" autocomplete="name" required></label>
      <label>Email<input name="email" type="email" maxlength="120" autocomplete="email" required></label></div>
    <div class="ct-two"><label><span>Business <small>(if any)</small></span><input name="business" maxlength="120" autocomplete="organization"></label>
      <label><span>Phone <small>(optional)</small></span><input name="phone" type="tel" maxlength="30" autocomplete="tel"></label></div>
    <label>Message<textarea name="message" rows="6" maxlength="5000" required></textarea></label>
    <label class="hp" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off"></label>
    <p class="ct-err" id="cerr" hidden></p>
    <button class="btn big primary" type="submit">Send message</button>
  </form>
  <div class="ct-done" id="cdone" hidden><h2>Got it.</h2><p>Your ticket is <b id="cno"></b>. We emailed you a copy, and a person will answer soon.</p><a class="btn ghost" href="/">Back to the home page</a></div>
</section>`,
  script: `<script>
const f = document.getElementById('cf');
const q = new URLSearchParams(location.search);
if (q.get('about') && f.about.querySelector('option[value="' + q.get('about') + '"]')) f.about.value = q.get('about');
f.onsubmit = async (e) => {
  e.preventDefault();
  const err = document.getElementById('cerr'), btn = f.querySelector('button');
  const body = Object.fromEntries(new FormData(f)); body.page = document.referrer || location.href;
  btn.disabled = true; btn.textContent = 'Sending…'; err.hidden = true;
  try {
    const r = await fetch('/api/contact', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Could not send. Please try again.');
    f.hidden = true; document.getElementById('cno').textContent = '#' + j.no; document.getElementById('cdone').hidden = false;
  } catch (x) { err.textContent = x.message; err.hidden = false; btn.disabled = false; btn.textContent = 'Send message'; }
};
</script>`,
});

// ---------- the plain pages (shuffle explainer, checker, terms, official rules): same header and footer ----------
const DOCS = [
  ['fair', '/fair', 'How every Abe’s Den shuffle is locked before the deal and checked by your own phone.'],
  ['verify', '/verify', 'Check any Abe’s Den hand yourself: the shuffle is re-done in your browser, card by card.'],
  ['terms', '/terms', 'Abe’s Den terms: play chips only, no money, what we keep and why.'],
  ['rules', '/rules', 'Official rules for a sponsored Abe’s Den tournament: free to enter, no purchase necessary.'],
];
const docs = DOCS.map(([file, path, desc]) => {
  const src = readFileSync(new URL(`../site/pages/${file}.html`, import.meta.url), 'utf8');
  const title = src.match(/<title>([^<]*)<\/title>/)[1];
  let inner = src.slice(src.indexOf('<body>') + 6, src.lastIndexOf('</body>'));
  const before = inner.length;
  inner = inner.replace(/\s*<div class="brand">.*?<\/div>\n/, '\n'); // the site header replaces the old one-line brand
  if (inner.length === before) throw new Error(`site/pages/${file}.html: no brand line to replace`);
  return [file, page({ path, title, desc, body: `<section class="doc">${inner}</section>`, head: '<link rel="stylesheet" href="/doc.css">' })];
});

// The share picture for these pages (1200x630, rendered by tools/share-site.mjs into public/og-site.png).
const share = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="robots" content="noindex">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Inter+Tight:wght@700;800;900&display=swap">
<link rel="stylesheet" href="/site.css"></head><body class="sharecard">
<div class="sc"><div><div class="logo"><img src="/logo.svg" alt="">Abe’s Den</div><h1>Poker night,<br><span class="accent">anywhere.</span></h1><p>Hold’em with friends, teams and bars. Free, play chips only.</p></div>
<div class="sc-art">${phoneTable()}</div></div></body></html>`;
mkdirSync(PUB + 'share', { recursive: true });
writeFileSync(PUB + 'share/index.html', share);

writeFileSync(PUB + 'index.html', home);
for (const [file, html] of docs) writeFileSync(PUB + file + '.html', html);
// Old address: /welcome/ was the home page until 12-09.
mkdirSync(PUB + 'welcome', { recursive: true });
writeFileSync(PUB + 'welcome/index.html', '<!DOCTYPE html><meta charset="utf-8"><link rel="canonical" href="https://abesden.com/"><meta http-equiv="refresh" content="0; url=/"><script>location.replace(\'/\' + location.hash)</script><a href="/">Abe’s Den</a>');
mkdirSync(PUB + 'sponsors/start', { recursive: true }); mkdirSync(PUB + 'sponsors/thanks', { recursive: true }); mkdirSync(PUB + 'sponsors/rerun', { recursive: true });
writeFileSync(PUB + 'sponsors/start/index.html', sponsorStart); writeFileSync(PUB + 'sponsors/thanks/index.html', sponsorThanks); writeFileSync(PUB + 'sponsors/rerun/index.html', sponsorRerun);
for (const [dir, html] of [['contact', contact], ['friends', friends], ['teams', teams], ['bars', bars], ['sponsors', sponsors]]) {
  mkdirSync(PUB + dir, { recursive: true });
  writeFileSync(PUB + dir + '/index.html', html);
}
writeFileSync(PUB + 'sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${['', 'contact/', 'friends/', 'teams/', 'bars/', 'sponsors/', 'sponsors/start/', 'fair'].map((p) => `  <url><loc>https://abesden.com/${p}</loc></url>`).join('\n')}\n</urlset>\n`);
console.log('site: home, contact, friends, teams, bars, sponsors, fair, verify, terms, rules, share, sitemap');
