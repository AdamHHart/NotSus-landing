#!/usr/bin/env node
// scripts/build-landing.js
//
// Builds landing/index.html: the NotSus marketing landing page (the redesign).
//
// This is a PARENT-facing front page. It says what NotSus is, how it differs
// from parental controls, what is kept out and built in, shows the browser's
// home as a scrollable demo (the real tiles, from the same catalogue the home
// page uses), lists the values, and ends in a download call to action. The
// founder video is the same YouTube embed the classic page uses, and it is a
// placeholder until a new "Meet the founder" video is ready.
//
// It is NOT yet the default home. server.js serves it only when
// HOME_PAGE=landing, so this can ship and be reviewed without changing what
// notsus.net shows. The default stays the browser-home replica.
//
// Reuses the real systems rather than a parallel copy:
//   - the browser-demo tiles come from data/catalog.json + data/home-picks.json,
//     exactly as scripts/build-home.js builds them (same icons, same links);
//   - the footer is the site-wide dock (home/footer-dock.css + scripts/footer-dock.js),
//     with its nav and socials read from scripts/site-chrome.js;
//   - styling is landing/landing.css, whose tokens match home/home.css.
//
// Run: npm run build:landing   (prestart runs it on every boot)

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'catalog.json'), 'utf8'));
const homePicks = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'home-picks.json'), 'utf8'));
// The blog, baked into the page so the footer's Blog widget needs no request,
// the same as build-home.js does.
const articles = JSON.parse(fs.readFileSync(path.join(ROOT, 'blog', 'articles.json'), 'utf8'))
  .map(({ slug, title }) => ({ slug, title }));

// The founder intro video. PLACEHOLDER: Adam is editing a new "Meet the
// founder" video to swap in. One id, so swapping is a one-line change.
const VIDEO_ID = 'mtlJAzD6NkI';

const esc = (s) => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

// Ask for each asset by a name that carries a hash of its contents, so a
// changed file is a new address and the year-long immutable cache is safe.
// Same scheme as build-home.js.
const stampCache = new Map();
function stamp(rel) {
  if (stampCache.has(rel)) return stampCache.get(rel);
  const hash = crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, rel))).digest('hex').slice(0, 10);
  const out = `/${rel}?v=${hash}`;
  stampCache.set(rel, out);
  return out;
}

// The nav and socials belong to the whole site; read them from site-chrome.js
// so the footer here cannot drift from every other page. Same reader as
// build-home.js.
function siteChrome() {
  const src = fs.readFileSync(path.join(ROOT, 'scripts', 'site-chrome.js'), 'utf8');
  const grab = (name) => {
    const m = new RegExp(`const ${name} = (\\[[\\s\\S]*?\\n    \\]);`).exec(src);
    if (!m) throw new Error(`Could not read ${name} from scripts/site-chrome.js`);
    // eslint-disable-next-line no-new-func
    return new Function(`return ${m[1]}`)();
  };
  const grabOne = (name) => {
    const m = new RegExp(`const ${name} = (\\{[^;]*\\});`).exec(src);
    if (!m) throw new Error(`Could not read ${name} from scripts/site-chrome.js`);
    // eslint-disable-next-line no-new-func
    return new Function(`return ${m[1]}`)();
  };
  return { nav: grab('NAV_LINKS'), social: grab('SOCIAL_LINKS'), footerExtra: grabOne('FOOTER_EXTRA') };
}

// Each site's own icon, downloaded into home/icons by scripts/fetch-icons.js,
// so the demo loads from one origin. Same lookup as build-home.js.
const iconFiles = fs.existsSync(path.join(ROOT, 'home', 'icons'))
  ? fs.readdirSync(path.join(ROOT, 'home', 'icons'))
  : [];
function logoFor(app) {
  const slug = app.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const file = iconFiles.find((f) => f.replace(/\.[^.]+$/, '') === slug);
  return file ? stamp(`home/icons/${file}`) : null;
}

// A demo tile: the real link, the site's own icon (or its emoji), the name and
// the short line. No search data: the demo window is for looking, not filtering.
function demoTile(app) {
  const logo = logoFor(app);
  const mark = logo
    ? `<img class="app-logo" src="${esc(logo)}" alt="" width="34" height="34" loading="lazy" decoding="async">`
    : `<span class="app-logo app-logo-emoji" aria-hidden="true">${esc(app.icon || '•')}</span>`;
  return `              <a class="app-button" href="${esc(app.url)}" target="_blank" rel="noopener noreferrer">
                ${mark}
                <span class="app-name">${esc(app.label || app.name)}</span>
                <span class="app-description">${esc(app.short || app.description)}</span>
              </a>`;
}

function demoSection(row) {
  const apps = row.apps.map((name) => {
    const app = catalog.apps.find((a) => a.name === name);
    if (!app) {
      console.error(`home-picks.json names "${name}", which is not in the catalogue.`);
      process.exit(1);
    }
    return app;
  });
  return `          <section class="app-section">
            <h3 class="section-title"><span aria-hidden="true">${esc(row.emoji)}</span> ${esc(row.label)}</h3>
            <div class="app-grid">
${apps.map(demoTile).join('\n')}
            </div>
          </section>`;
}

const demoSections = homePicks.rows.map(demoSection).join('\n');

const { nav, social, footerExtra } = siteChrome();
const footerNav = [footerExtra, ...nav, { href: '/faq', label: 'FAQ' }]
  .map(({ href, label }) => `      <a href="${esc(href)}">${esc(label)}</a>`)
  .join('\n');
const footerSocial = social
  .map(({ name, url, label }) => `      <a href="${esc(url)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(label)}">${esc(name)}</a>`).join('\n');

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
<title>A better browser for kids, free | NotSus</title>
<meta name="description" content="NotSus is a free browser for kids 6 to 12. No feeds, ads, or algorithms. Hand-picked tools for learning and building, a locked safe search, and screen time limits you set.">
<link rel="icon" type="image/png" href="/favicon.png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<meta property="og:title" content="A better browser for kids, free | NotSus">
<meta property="og:description" content="No feeds, ads, or algorithms. Tools for learning and building, a locked safe search, and screen time limits you set.">
<meta property="og:type" content="website">
<meta property="og:url" content="https://www.notsus.net/">
<link rel="stylesheet" href="${stamp('landing/landing.css')}">
<link rel="stylesheet" href="${stamp('home/footer-dock.css')}" data-ns-dock>
</head>
<body>

<header class="site">
  <div class="wrap">
    <a class="brand" href="/"><img src="${stamp('public/logo-120.png')}" width="28" height="28" alt=""> NotSus.net</a>
    <span class="spacer"></span>
    <a class="btn btn-ghost btn-sm" href="/downloads" data-panel="download">Download</a>
  </div>
</header>

<!-- HERO -->
<section class="hero">
  <div class="wrap">
    <div class="copy">
      <span class="eyebrow"><span class="d"></span> Free browser &middot; Kids 6&ndash;12</span>
      <h1>What our kids do online will shape who they become.</h1>
      <p class="sub">Say goodbye to feeds, ads, and algorithms. The NotSus browser gives kids tools for learning and building. You choose what's on, and set the time limits.</p>
      <div class="cta-row">
        <a class="btn btn-primary" href="/downloads" data-panel="download">Download The NotSus Browser</a>
        <span class="micro">Free. Mac, Windows, iPad, Android.</span>
      </div>
    </div>
    <div class="media">
      <div class="video">
        <iframe src="https://www.youtube.com/embed/${VIDEO_ID}"
          title="NotSus Browser Introduction" loading="lazy"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowfullscreen></iframe>
      </div>
      <p class="vcap"><b>Meet the founder</b> &middot; Why I built NotSus</p>
    </div>
  </div>
</section>

<!-- DIFFERENT FROM PARENTAL CONTROLS -->
<section class="section">
  <div class="wrap">
    <div class="sec-head">
      <h2>How is this different from parental controls?</h2>
      <p>Parental controls sit on top of the same internet and try to block the bad parts, and kids get around them. <b>NotSus is a better environment entirely.</b></p>
    </div>
    <div class="cards">
      <div class="card">
        <span class="num">01</span>
        <h3>Nothing to get around</h3>
        <p>The feeds, the ads, and the autoplay aren't filtered out. They were never there. There is nothing to bypass.</p>
      </div>
      <div class="card">
        <span class="num">02</span>
        <h3>A workshop and a library</h3>
        <p>Your kid opens to dozens of hand-picked tools for reading, writing, drawing, coding, and building.</p>
      </div>
      <div class="card">
        <span class="num">03</span>
        <h3>You hold the dial</h3>
        <p>Turn any tool on or off, and set daily time limits. Your kid explores freely inside what you allow.</p>
      </div>
    </div>
  </div>
</section>

<!-- WHAT'S OUT / WHAT'S IN -->
<section class="section">
  <div class="wrap">
    <div class="sec-head">
      <h2>All the tools, none of the garbage.</h2>
      <p>We want our kids to grow up capable of living a good life. That means keeping some things out, and building the good things in.</p>
    </div>
    <div class="panels">
      <div class="panel out">
        <h3><span class="lab" style="color:var(--danger)">Kept out</span></h3>
        <ul>
          <li><span class="mk x">&#10005;</span> Distraction and overconsumption</li>
          <li><span class="mk x">&#10005;</span> Polarization and extremism</li>
          <li><span class="mk x">&#10005;</span> Bad role models</li>
          <li><span class="mk x">&#10005;</span> Propaganda and advertisement</li>
          <li><span class="mk x">&#10005;</span> Gambling, addiction, and algorithms</li>
        </ul>
      </div>
      <div class="panel inp">
        <h3><span class="lab" style="color:var(--primary-emphasis)">Built in</span></h3>
        <ul>
          <li><span class="mk c">&#10003;</span> Hand-picked tools that engage curiosity and creativity</li>
          <li><span class="mk c">&#10003;</span> A locked, safe search</li>
          <li><span class="mk c">&#10003;</span> Daily time limits you set</li>
          <li><span class="mk c">&#10003;</span> A home screen with no feed</li>
          <li><span class="mk c">&#10003;</span> A web your kid can explore safely</li>
        </ul>
      </div>
    </div>
  </div>
</section>

<!-- BROWSER DEMO -->
<section class="section">
  <div class="wrap">
    <div class="sec-head">
      <h2>A home screen, not a feed.</h2>
      <p>This is what your kid opens to. Scroll around inside it.</p>
    </div>
    <div class="window" aria-label="The NotSus browser home, scrollable demo">
      <div class="bar">
        <div class="dots"><i></i><i></i><i></i></div>
        <span class="navbtn dim" aria-hidden="true">&#8249;</span>
        <span class="navbtn dim" aria-hidden="true">&#8250;</span>
        <div class="adr">
          <img class="fav" src="${stamp('public/logo-120.png')}" alt="">
          <span class="lock">&#128274;</span>
          <span class="u">notsus.net</span>
        </div>
      </div>
      <div class="viewport">
        <div class="screen">
          <div class="search-row">
            <div class="search">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
              Search...
            </div>
            <span class="filter">Everything</span>
            <span class="filter">Any age</span>
          </div>
${demoSections}
        </div>
      </div>
      <div class="scrollhint" aria-hidden="true"></div>
    </div>
  </div>
</section>

<!-- VALUES -->
<section class="section values">
  <div class="wrap">
    <div class="sec-head"><h2>Our Values</h2></div>
    <div class="values-grid">
      <div class="value-card"><div class="vb"></div><h3>Curiosity</h3><p>Encouraging endless exploration and a passion for discovery.</p></div>
      <div class="value-card"><div class="vb"></div><h3>Creativity</h3><p>Inspiring imagination through access to innovative tools.</p></div>
      <div class="value-card"><div class="vb"></div><h3>Productivity</h3><p>Promoting active engagement over passive consumption.</p></div>
      <div class="value-card"><div class="vb"></div><h3>Skepticism</h3><p>Cultivating critical thinking to question and understand the world.</p></div>
      <div class="value-card"><div class="vb"></div><h3>Safety</h3><p>Ensuring a secure environment devoid of inappropriate content.</p></div>
      <div class="value-card"><div class="vb"></div><h3>Empowerment</h3><p>Returning control to users to make healthy, value-driven choices.</p></div>
    </div>
  </div>
</section>

<!-- CLOSING CTA -->
<section class="section final" id="get">
  <div class="wrap">
    <div class="cta-card">
      <h2>Give your kids a better environment, designed to drive curiosity and creativity.</h2>
      <a class="btn btn-primary" href="/downloads" data-panel="download">Download The NotSus Browser</a>
      <span class="micro">Free &middot; Mac, Windows, iPad, Android</span>
    </div>
  </div>
</section>

<!-- The footer a crawler reads, and the footer a visitor with no JavaScript
     gets. On screen it is replaced by the widget in the bottom right corner,
     which scripts/footer-dock.js builds and home/footer-dock.css hides this
     one for. The same footer every page carries. -->
<footer class="site-footer">
  <div class="footer-top">
    <img src="${stamp('public/logo-120.png')}" width="44" height="44" alt="" loading="lazy">
    <p class="footer-brand">NotSus.net</p>
    <p class="footer-tagline">The better browser for kids.</p>
  </div>

  <nav class="footer-links" aria-label="Site">
${footerNav}
  </nav>

  <nav class="footer-links footer-legal" aria-label="Legal">
    <a href="/privacy">Privacy Policy</a>
    <a href="/terms">Terms of Service</a>
    <a href="/delete-account/">Delete your account</a>
  </nav>

  <nav class="footer-social" aria-label="Social media">
${footerSocial}
  </nav>

  <p class="footer-copy">&copy; 2026 NotSus Education Inc. All rights reserved. 2015 Main Street, Vancouver, BC, Canada.</p>
</footer>

<script id="ns-articles" type="application/json">${JSON.stringify(articles)}</script>
<script src="${stamp('scripts/footer-dock.js')}" defer data-ns-dock></script>
</body>
</html>
`;

fs.mkdirSync(path.join(ROOT, 'landing'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'landing', 'index.html'), html);

const demoCount = homePicks.rows.reduce((n, r) => n + r.apps.length, 0);
console.log(`landing/index.html  ${(Buffer.byteLength(html) / 1024).toFixed(0)} KB, ${demoCount} demo tiles across ${homePicks.rows.length} rows`);
console.log('  served at / only when HOME_PAGE=landing; the default stays the replica');
