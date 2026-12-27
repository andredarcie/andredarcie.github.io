const root = document.documentElement;
const theme = document.querySelector('#theme');
const themeColor = document.querySelector('meta[name="theme-color"]');

function syncTheme() {
  theme.setAttribute('aria-pressed', root.classList.contains('night'));
  themeColor.content = getComputedStyle(root).getPropertyValue('--paper').trim();
}

syncTheme();
theme.addEventListener('click', () => {
  const night = root.classList.toggle('night');
  syncTheme();
  try { localStorage.setItem('darcie-night', night ? '1' : '0'); } catch {}
});

const menu = document.querySelector('.menu');
const nav = document.querySelector('#nav');
function showNav(open) {
  menu.setAttribute('aria-expanded', open);
  nav.classList.toggle('open', open);
}
menu.addEventListener('click', event => {
  showNav(!nav.classList.contains('open'));
  if (!event.detail && nav.classList.contains('open')) nav.querySelector('a').focus();
});
document.addEventListener('click', event => {
  if (!menu.contains(event.target)) showNav(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && nav.classList.contains('open')) {
    showNav(false);
    menu.focus();
  }
});
document.querySelector('.bar').addEventListener('focusout', event => {
  if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) showNav(false);
});

// Axonometric drawing. (u,v) are coordinates on a layer, z is height above it.
function drawFigures() {
  const svg = document.querySelector('#system');
  const surface = 'var(--surface)';
  const paper = 'var(--paper)';
  const shadow = 'var(--side)';
  const ink = 'var(--ink)';
  const orange = 'var(--accent)';
  const hatch = 'url(#hatching)';
  const dark = 'url(#fine-lines)';
  const grid = 'url(#mesh)';
  const point = (u, v, z = 0) => [270 + u - v, +(0.38 * (u + v) - z).toFixed(2)];
  const edges = (points, fill, stroke = ink) =>
    '<polygon points="' + points.join(' ') + '" fill="' + fill + '" stroke="' + stroke + '"/>';
  const line = (points, stroke = ink, width = 1) =>
    '<polyline points="' + points.join(' ') + '" stroke="' + stroke + '" fill="none" stroke-width="' + width + '"/>';
  function block(x, y, w, d, height, top = surface, left = shadow, right = hatch) {
    const p = (u,v,h) => point(x + u, y + v, h);
    return edges([p(0,d), p(w,d), p(w,d,height), p(0,d,height)], left)
      + edges([p(w,d), p(w,0), p(w,0,height), p(w,d,height)], right)
      + edges([p(0,0,height), p(w,0,height), p(w,d,height), p(0,d,height)], top);
  }
  function plate(size, depth, color = surface) {
    const s = size / 2;
    let result = block(-s,-s,size,size,depth,color,shadow,hatch);
    result += block(-s+6,-s+6,size-12,size-12,depth,grid,shadow,hatch);
    for (const u of [8, size-8]) {
      for (const v of [8, size-8]) {
        const [cx,cy] = point(u-s, v-s, depth);
        result += '<ellipse cx="' + cx + '" cy="' + cy + '" rx="3" ry="1.4" fill="' + ink + '"/>';
      }
    }
    return result;
  }
  function layer(y, content) {
    return '<g transform="translate(0 ' + y + ')">' + content + '</g>';
  }
  function rack(x,y,w,d,h,slots) {
    let result = block(x,y,w,d,h);
    for (let i = 4; i < h; i+=5) {
      result += line([point(x,y+d,i),point(x+w,y+d,i)],ink,.8);
    }
    for (let i = 0; i < slots; i++) {
      const dx = x+5+i*5;
      result += line([point(dx,y+5,h), point(dx,y+d-5,h)], ink,1.6);
    }
    return result;
  }
  function cylinder(u,v) {
    const [cx,cy] = point(u,v);
    let result = '';
    for (let n=0; n<3; n++) {
      result += '<g transform="translate(' + cx + ' ' + (cy - 11*n) + ')">'
        + '<path d="M-26 -10v8a26 10 0 0 0 52 0v-8" fill="' + hatch + '"/>'
        + '<ellipse cy="-10" rx="26" ry="10" fill="' + surface + '"/></g>';
    }
    return result;
  }
  const defs = `
    <defs>
      <pattern id="hatching" width="4" height="4" patternUnits="userSpaceOnUse">
        <rect width="4" height="4" fill="var(--paper)"/>
        <path d="M-1 1l2-2M0 4l4-4M3 5l2-2" stroke="var(--ink)" stroke-width=".9"/>
      </pattern>
      <pattern id="fine-lines" width="3" height="3" patternUnits="userSpaceOnUse">
        <rect width="3" height="3" fill="var(--ink)"/>
        <path d="M0 0v3" stroke="var(--paper)" stroke-width="1.3"/>
      </pattern>
      <pattern id="mesh" width="24" height="9.12" patternUnits="userSpaceOnUse">
        <rect width="24" height="9.12" fill="var(--surface)"/>
        <path d="M0 0l24 9.12M0 9.12L24 0" stroke="var(--hair)" stroke-width=".55"/>
      </pattern>
    </defs>`;
  // Construction lines, registration marks and the four corner projections.
  const guides = `
    <g fill="none" stroke="var(--ruler)" stroke-width=".8">
      <path d="M78 20V508M462 20V508M270 0V532M20 102H610M20 432H610" stroke-dasharray="3 5"/>
      <path d="M41 345L506 522M37 519L502 342M41 16L506 193M37 191L502 14"/>
      <path stroke="var(--ink)" d="M71 102h14m-7 -7v14m377 -7h14m-7 -7v14M71 432h14m-7 -7v14m377 -7h14m-7 -7v14M263 505h14m-7 -7v14M263 29h14m-7 -7v14"/>
    </g>
    <path d="M94 102V432M446 102V432M270 35V375" stroke="var(--muted)" stroke-dasharray="4 5" stroke-width="1" fill="none"/>`;
  let base = block(-96,-96,192,192,17,paper,hatch,dark);
  base += layer(-17, plate(192,7));
  base += layer(-24, rack(-66,6,44,61,31,6) + rack(-17,6,44,61,31,6)
    + cylinder(54,38) + cylinder(57,-18));
  let domain = plate(176,7);
  domain += layer(-7, block(-56,-56,112,112,54,orange,'var(--ember)','var(--oxide)'));
  domain += line([point(-56,56,60),point(56,56,60),point(56,-56,60)],'var(--flare)',1.2);
  for (let i=0;i<11;i++) {
    domain += line([point(56, 4+i*4, 13),point(56,4+i*4,38)], 'var(--oxide-line)',1.1);
  }
  let app = plate(176,7);
  for (const u of [-71,-22,27]) {
    app += layer(-7, block(u,-56,43,122,24,surface,shadow,hatch));
    app += line([point(u+5,48,31),point(u+38,48,31)],ink,.9);
    app += line([point(u+7,66,19),point(u+16,66,19)], ink,2);
  }
  let api = plate(176,8);
  // One entry point routes requests to a row of application endpoints.
  api += layer(-8, block(-68,-67,136,25,15));
  for (let i=-55;i<64;i+=8) api += line([point(i,-42,13),point(i,-42,18)],ink,1.5);
  for (const center of [-49,0,49]) {
    api += line([point(center,-42,9),point(center,-16,9)],ink,1.6);
    api += layer(-8, block(center-20,-16,40,44,19));
    api += line([point(center-12,28,17),point(center-6,28,17)],orange,2.5);
    api += line([point(center,28,8),point(center,42,8),point(0,42,8),point(0,56,8)], ink,1.2);
  }
  api += layer(-8,block(-26,53,52,16,7,surface,shadow,ink));
  const labels = [
    [384, 85, 52, 'API','API'],
    [386, 187, 153, 'Aplicação','Application'],
    [359, 301, 266, 'Domínio','Domain'],
    [407, 430, 383, 'Infraestrutura','Infrastructure']
  ].map(([x,y,level,name,en],i) => `
    <g class="callout" data-layer="${i}">
      <path d="M${x} ${y}h32 L490 ${level}H510" stroke="currentColor" fill="none"/>
      <circle cx="${x}" cy="${y}" r="3.6" fill="currentColor"/>
      <text x="521" y="${level+5}" data-en="${en}">${name}</text>
    </g>`).join('');
  svg.innerHTML = defs + guides + '<g class="plates" stroke="var(--ink)" stroke-width="1.2" stroke-linejoin="round">'
    + layer(440,base) + layer(327,domain) + layer(205,app) + layer(102,api)
    + '<path d="M270 168V507" fill="none" stroke-dasharray="2 5" stroke="var(--ruler)"/>'
    + '</g>' + labels;

  function drawProjects() {
    // Details drawn on the top or front face of the same projection as the layers.
    const top = (z, shape) => `<g transform="matrix(1 .38 -1 .38 270 ${-z})">${shape}</g>`;
    const front = (v, shape) => `<g transform="matrix(1 .38 0 1 ${270-v} ${.38*v})">${shape}</g>`;
    const orangeFaces = [orange,'var(--ember)','var(--oxide)'];
    const guides = `<path d="M77 -73.34 463 73.34M77 73.34 463 -73.34M270 -110V110"
      stroke="var(--ruler)" stroke-dasharray="4 5" stroke-width=".85"/>`;
    function illustration(id, art) {
      document.getElementById(id).innerHTML = guides + art;
    }

    const card = '<rect x="-91" y="-57" width="182" height="114" rx="10"/>';
    let cards = '';
    for (const z of [-34, 0, 34]) {
      const fill = z === 0 ? orange : surface;
      cards += top(z-5, `<g fill="${ink}">${card}</g>`)
        + top(z, `<g fill="${fill}" stroke-width="2">${card}</g>`);
    }
    cards += top(34, `
      <rect x="-74" y="-14" width="32" height="24" rx="5" fill="${orange}"/>
      <path d="M-64 -7h12V3h-12zM-74 -7h10l-4 -7M-74 3h10l-4 7M-42 -7h-10l4 -7M-42 3h-10l-4 7"/>
      <path d="M-74 26h144" stroke-dasharray="6 3" stroke-width="7"/>
      <path d="M-74 41h43m5 0h14" stroke-width="4"/>
      <circle cx="53" cy="-30" r="12" fill="${ink}"/><circle cx="66" cy="-30" r="12" fill="${orange}"/>
    `);
    illustration('cards', cards);

    const book = block(-63,-85,126,170,5, surface, ink, ink)
      + layer(-5,block(-61,-81,120,162,35,surface, paper, surface))
      + layer(-40,block(-63,-85,126,170,5,surface,ink,shadow));
    let pages = '';
    for (let z=9; z<39; z+=5) {
      pages += line([point(-53,81,z),point(59,81,z),point(59,-81,z)],'var(--muted)',.8);
    }
    const binding = front(85, `<rect x="-65" y="-45" width="11" height="45" fill="${ink}"/>`)
      + top(45, `
        <rect x="-65" y="-85" width="11" height="170" fill="${ink}"/>
        <path d="M-48 -84V84M-37 68H0M8 68H25" stroke-width="2"/>
        <path d="M-37 -62H40M-37 -52H18" stroke-width="5"/>
        <path d="M-28 22 5 7 38 22 5 37Z" fill="${shadow}"/>
        <path d="M-28 12 5 -3 38 12 5 27Z" fill="${paper}"/>
        <path d="M-28 2 5 -13 38 2 5 17Z" fill="${orange}"/>`)
      + top(22, `<path d="M15 81h18v33l-9 -8 -9 8Z" fill="${orange}"/>`);
    illustration('codex', layer(25, book + pages + binding));

    const node = (u,v) => block(u-20,v-20,40,40,8)
      + layer(-8,block(u-16,v-16,32,32,22))
      + line([point(u-10,v+16,23),point(u-2,v+16,23)],ink,3);
    const network = top(0, `
      <path d="M-72 -72H72V72H-72ZM-72 72V-72" stroke-dasharray="4 4"/>
      <path d="M-72 -72V0H72V72M-72 72V0M72 0V-72" stroke-width="3"/>
      <circle cx="-72" r="4" fill="${orange}"/><circle cx="72" r="4" fill="${orange}"/>`)
      + node(-72,-72) + node(72,-72) + node(-72,72)
      + plate(62,7) + layer(-7,block(-24,-24,48,48,36,...orangeFaces))
      + node(72,72);
    illustration('network', layer(15,network));

    const monitor = block(-30,-40,60,50,5) + block(-12,-26,24,12,48)
      + layer(-33,block(-77,-32,154,12,96,surface,ink,hatch))
      + front(-20, `<rect x="-71" y="-123" width="142" height="84" rx="2" fill="${paper}"/>
        <path d="M-71 -110H71M-41 -110V-39"/>
        <path d="M-65 -116h17" stroke-dasharray="3 3" stroke-width="3"/>
        <path d="M-64 -101h15m-15 7h10m-10 7h15m-15 7h11m-11 7h14" stroke-width="2"/>
        <path d="M-33 -100H3m-28 9H-6m7 0H37m-54 18H26m-51 9H3m-36 9h11" stroke-width="4"/>
        <path d="M10 -100H28m-45 18H13m6 0H50M8 -64h14" stroke="${orange}" stroke-width="5"/>`);
    const keyboard = block(-68,25,106,34,5)
      + top(5,`<path d="M-63 31H34M-63 38H34M-63 45H34M-63 52H-42M10 52H34" stroke-dasharray="5 2" stroke-width="4"/>
         <path d="M-39 52H7" stroke-width="4"/>`)
      + top(0,`<rect x="56" y="21" width="19" height="32" rx="9" fill="${hatch}"/>`)
      + top(4,`<rect x="56" y="21" width="19" height="32" rx="9" fill="${surface}"/><path d="M65 23v8"/>`);
    illustration('desk',`<g transform="translate(43.2 51) scale(.84)">${monitor}${keyboard}</g>`);
  }
  drawProjects();
}
drawFigures();

const portfolio = document.querySelector('#portfolio');
const views = document.querySelectorAll('.views button');
views.forEach(button => button.addEventListener('click', () => {
  portfolio.classList.toggle('list', button.value === 'list');
  views.forEach(view => view.setAttribute('aria-pressed', view === button));
}));

const diagram = document.querySelector('.blueprint');
const dialog = document.querySelector('#layers');
const panels = dialog.querySelectorAll('.choice button');
function showPanel(id) {
  for (const button of panels) {
    const section = document.getElementById(button.getAttribute('aria-controls'));
    const active = section.id === id;
    section.hidden = !active;
    button.setAttribute('aria-pressed', active);
  }
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
panels.forEach(button => button.addEventListener('click', () => showPanel(button.getAttribute('aria-controls'))));
diagram.addEventListener('click', () => showPanel('walkthrough'));
document.querySelector('#simulate').addEventListener('click', () => showPanel('failure'));

// One accepted order, at most one publisher crash. Direct sends have no durable retry.
const crash = document.querySelector('#crash');
function simulate() {
  const result = dialog.querySelector('tbody');
  for (const [i, row] of [...result.rows].entries()) {
    const outbox = i > 0;
    const inbox = i === 2;
    let sends = crash.value === 'before' ? 0 : 1;
    if (outbox && crash.value !== 'never') sends++;
    const invoices = inbox ? Math.min(1, sends) : sends;
    [1, sends, invoices].forEach((value, column) => {
      const cell = row.cells[column+1] || row.insertCell();
      cell.textContent = value;
      cell.classList.toggle('exception', value !== 1);
    });
  }
  dialog.querySelectorAll('[data-result]').forEach(p => {
    p.hidden = p.dataset.result !== crash.value;
  });
}
crash.addEventListener('change', simulate);
simulate();
dialog.addEventListener('click', event => {
  if (event.target !== dialog || !event.detail) return;
  const rect = dialog.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right ||
      event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
});

const languageButton = document.querySelector('#language');
const portugueseTitle = document.title;
const url = new URL(location.href);
const translations = [...document.querySelectorAll('[data-en], [data-hint], [data-label]')].map(node => ({
  node,
  original: node.innerHTML,
  hint: node.getAttribute('placeholder'),
  label: node.getAttribute('aria-label')
}));
function translate(english) {
  root.lang = english ? 'en' : 'pt-BR';
  document.title = english ? 'André Darcie — Software engineering and .NET architecture' : portugueseTitle;
  languageButton.textContent = english ? 'PT' : 'EN';
  languageButton.lang = english ? 'pt-BR' : 'en';
  languageButton.setAttribute('aria-label', english ? 'Ler em português' : 'Read in English');
  translations.forEach(({node, original, hint, label}) => {
    if (node.dataset.en) node.innerHTML = english ? node.dataset.en : original;
    if (hint) node.placeholder = english ? node.dataset.hint : hint;
    if (label) node.setAttribute('aria-label', english ? node.dataset.label : label);
  });
}
translate(url.searchParams.get('lang') === 'en');

function setupSearch(section) {
  const query = section.querySelector('input');
  const filter = section.querySelector('select');
  const output = section.querySelector('output');
  const entries = [...section.querySelectorAll('li')];
  const normalize = value => value.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  function update() {
    const words = normalize(query.value).split(/\s+/);
    let matches = 0;
    for (const item of entries) {
      const kind = item.dataset.kind || item.lang;
      const text = normalize(item.textContent);
      item.hidden = (!!filter.value && kind !== filter.value) || !words.every(word => text.includes(word));
      if (!item.hidden) matches++;
    }
    output.textContent = matches === entries.length ? '' : root.lang === 'en'
      ? matches + ' of ' + entries.length : matches + ' de ' + entries.length;
  }
  query.addEventListener('input', update);
  filter.addEventListener('change', update);
  update();
  return update;
}
const searches = [...document.querySelectorAll('.archive')].map(setupSearch);
languageButton.addEventListener('click', () => {
  const english = root.lang !== 'en';
  translate(english);
  searches.forEach(update => update());
  const next = new URL(location.href);
  if (english) next.searchParams.set('lang', 'en');
  else next.searchParams.delete('lang');
  try { history.replaceState(null, '', next); } catch {}
});

function openDeepLink() {
  const target = document.getElementById(location.hash.slice(1));
  if (target instanceof HTMLDetailsElement) target.open = true;
}
openDeepLink();
window.addEventListener('hashchange', openDeepLink);
