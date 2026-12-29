// "Check your own logins": reads a list and opens a case for every login that needs a look.
// Names and addresses come from other people's files, so they only ever go in as text.

import { clues, note } from './clues.js';
import { distanceKm, review } from './detector.js';
import { readLogins } from './logins.js';
import { explain, span } from './words.js';
import { makeWorld } from './world.js';

const $ = (id) => document.getElementById(id);
const WORDS = { impossible: 'Impossible', doubtful: 'Doubtful', unknown: 'Unknown', possible: 'Possible' };
const MOST_ROWS = 200;
const MOST_TEXT = 200_000; // a text box gets slow long before the check does
let world;
let bigFile = ''; // a file too long for the box
let results = [];

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter(Boolean));
  return node;
}

/** The shortest way round the globe between two places, on a map cut to fit it. */
function routeMap(from, to, outline) {
  const NS = 'http://www.w3.org/2000/svg';
  const rad = Math.PI / 180;
  const unit = (p) => [Math.cos(p.lat * rad) * Math.cos(p.lon * rad), Math.cos(p.lat * rad) * Math.sin(p.lon * rad), Math.sin(p.lat * rad)];
  const [a, b] = [unit(from), unit(to)];
  const angle = distanceKm(from, to) / 6371;
  const points = [];
  for (let i = 0; i <= 60; i += 1) {
    const t = i / 60;
    const [p, q] = angle < 1e-6 ? [1, 0] : [Math.sin((1 - t) * angle) / Math.sin(angle), Math.sin(t * angle) / Math.sin(angle)];
    const v = a.map((x, k) => p * x + q * b[k]);
    let lon = Math.atan2(v[1], v[0]) / rad;
    // carry on over the date line instead of jumping back to the other side
    while (points.length && lon - points.at(-1)[0] > 180) lon -= 360;
    while (points.length && lon - points.at(-1)[0] < -180) lon += 360;
    points.push([lon, -Math.asin(Math.max(-1, Math.min(1, v[2]))) / rad]);
  }
  const range = (k) => [Math.min(...points.map((p) => p[k])), Math.max(...points.map((p) => p[k]))];
  const [[left, right], [top, bottom]] = [range(0), range(1)];
  const letters = innerWidth < 600 ? 19 : 36; // the map is this many letter sizes wide
  // leave room for the names at both sides
  const side = Math.min(0.34, 0.04 + (0.6 * Math.max(from.name.length, to.name.length)) / letters);
  const width = Math.max((right - left) / (1 - 2 * side), (bottom - top) * 1.5 * 2.4, 11);
  const height = width / 2.4;
  const [x, y] = [(left + right) / 2 - width / 2, (top + bottom) / 2 - height / 2];

  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `${x} ${y} ${width} ${height}`);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', `Map from ${from.label} to ${to.label}`);
  const add = (tag, attributes, text) => {
    const node = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attributes)) node.setAttribute(k, v);
    if (text) node.textContent = text;
    svg.append(node);
  };
  for (const turn of [-360, 0, 360]) {
    if (x + width > turn - 180 && x < turn + 180) add('path', { d: outline, transform: `translate(${turn} 0)`, fill: '#fbfcf7', stroke: '#1e2a35', 'stroke-width': width / 700 });
  }
  add('path', { d: `M${points.map((p) => p.join(' ')).join('L')}`, fill: 'none', stroke: '#c42f26', 'stroke-width': width / 260, 'stroke-dasharray': `${width / 90} ${width / 120}` });
  for (const [place, [px, py], other] of [[from, points[0], points.at(-1)], [to, points.at(-1), points[0]]]) {
    add('circle', { cx: px, cy: py, r: width / 110, fill: '#1e2a35' });
    const onLeft = px < other[0] || (px === other[0] && place === from);
    add('text', { x: px + (onLeft ? -1 : 1) * width / 70, y: py + width / 110, 'text-anchor': onLeft ? 'end' : 'start', 'font-size': width / letters, 'font-weight': 900, fill: '#1e2a35', stroke: '#fbfcf7', 'stroke-width': width / 130, 'paint-order': 'stroke', 'font-family': 'Maru, sans-serif' }, place.name);
  }
  return svg;
}

const FIRST = {
  impossible: 'Ask the person whether both logins were theirs. Call them or walk over. If someone has the account, they may be reading its mail.',
  doubtful: 'Look up both addresses in a second IP location service. If they agree, treat this as impossible.',
  unknown: 'Find out whose VPN it is. The company\'s own is fine. One nobody recognises deserves a question.',
};

function steps(result) {
  const { login } = result;
  const list = el('ol', {}, el('li', { textContent: FIRST[result.verdict] }));
  if (result.verdict !== 'unknown') list.append(el('li', { textContent: 'Ask about VPNs, remote desktops and phone apps. They are the usual innocent reasons.' }));
  const last = el('li', { textContent: `If it wasn't them: block the account or reset the password, sign out every session, then remove unknown sign-in methods, inbox rules and mail forwarding for ${login.user}. ` });
  last.append(el('a', { href: 'https://learn.microsoft.com/defender-office-365/responding-to-a-compromised-email-account', textContent: 'Microsoft\'s full list' }));
  list.append(last);
  return list;
}

function openCase(result) {
  const { login, previous } = result;
  const found = clues(result, results);
  const end = (title, l) => el('div', {}, el('b', { textContent: title }), el('span', { textContent: l.when }), el('span', { textContent: `${l.place.label}, ${l.place.country}` }), l.ip && el('span', { textContent: l.ip }), l.device && el('span', { textContent: l.device }));
  const copy = el('button', { type: 'button', textContent: 'Copy a note for the ticket' });
  copy.addEventListener('click', async () => {
    const text = note(result, explain(result), found);
    try {
      await navigator.clipboard.writeText(text);
      copy.textContent = 'Copied';
    } catch {
      // no permission, so let the person copy it by hand
      copy.replaceWith(el('textarea', { value: text, readOnly: true }));
    }
    setTimeout(() => { copy.textContent = 'Copy a note for the ticket'; }, 1800);
  });
  const map = previous && el('div', { className: 'route' });
  // a big file, so only fetched when someone opens a case
  if (map) import('./world-outline.js').then((m) => map.append(routeMap(previous.place, login.place, m.default)));
  return el('div', { className: 'file' },
    map,
    previous && el('div', { className: 'ends' }, end('Last login that made sense', previous), end('This login', login)),
    el('h4', { textContent: 'What else the list says' }),
    el('ul', {}, ...found.map((f) => el('li', { className: f.calm === false ? 'odd' : f.calm ? 'calm' : '', textContent: f.text }))),
    result.verdict !== 'possible' && el('h4', { textContent: 'What to do' }),
    result.verdict !== 'possible' && steps(result),
    el('div', { className: 'row' }, copy));
}

function row(result) {
  const text = el('span', { className: 'text' }, el('span', { className: 'who', textContent: result.login.user }), ' ', el('time', { textContent: result.login.when }), el('br'), explain(result));
  const details = el('details', { className: 'case' }, el('summary', {}, el('span', { className: `word ${result.verdict}`, textContent: WORDS[result.verdict] }), text));
  details.addEventListener('toggle', () => { if (details.open && !details.querySelector('.file')) details.append(openCase(result)); });
  return details;
}

function show() {
  if (!world) return;
  const { logins, problems, guesses, failed } = readLogins(bigFile || $('csv').value, world);
  results = review(logins, world.airports);
  const order = ['impossible', 'doubtful', 'unknown'];
  const alerts = results.filter((r) => order.includes(r.verdict)).sort((a, b) => order.indexOf(a.verdict) - order.indexOf(b.verdict));
  const fine = results.filter((r) => r.verdict === 'possible');
  const users = new Set(logins.map((l) => l.user)).size;
  const count = (n, word) => `${n.toLocaleString('en')} ${word}${n === 1 ? '' : 's'}`;

  $('summary').textContent = !logins.length ? 'No logins yet'
    : logins.length === users ? 'Nothing to compare yet. Each account needs at least two logins.'
      : alerts.length ? `${alerts.length.toLocaleString('en')} of ${count(logins.length, 'login')} to look at`
        : `Nothing odd in ${count(logins.length, 'login')}`;
  const lines = problems.slice(0, 4).map((text) => el('p', { className: 'bad', textContent: text }));
  if (problems.length > 4) lines.push(el('p', { className: 'bad', textContent: `and ${count(problems.length - 4, 'more line')} that can't be read` }));
  if (guesses.length) lines.push(el('p', { textContent: `Read ${guesses.slice(0, 4).join('; ')}. Add a country to be sure.` }));
  if (failed) lines.push(el('p', { textContent: `Left out ${count(failed, 'failed login')}. A wrong password in Tokyo doesn't put anyone in Tokyo.` }));
  $('problems').replaceChildren(...lines);

  $('results').replaceChildren(...alerts.slice(0, MOST_ROWS).map(row));
  if (alerts.length > MOST_ROWS) $('results').append(el('p', { textContent: `Showing the first ${MOST_ROWS}. Save the alerts to get all of them.` }));
  $('save').hidden = !alerts.length;
  $('fine').hidden = !fine.length;
  $('fine').open = false;
  $('fine').firstElementChild.textContent = `${count(fine.length, 'login')} a person could have made`;
  $('fine').lastElementChild.replaceChildren();
  $('fine').ontoggle = () => { if ($('fine').open && !$('fine').lastElementChild.children.length) $('fine').lastElementChild.replaceChildren(...fine.slice(0, MOST_ROWS).map(row)); };
}

let timer = 0;
const later = () => { clearTimeout(timer); timer = setTimeout(show, 250); };
$('csv').addEventListener('input', later);

// Files
async function load(file) {
  if (!file) return;
  fill(await file.text(), file.name);
}

function fill(text, name) {
  bigFile = text.length > MOST_TEXT ? text : '';
  $('csv').readOnly = Boolean(bigFile);
  $('csv').value = bigFile ? `${text.split('\n', 15).map((l) => l.slice(0, 300)).join('\n')}\n\n(the start of ${name}, all of it is checked)` : text;
  show();
}
$('open').addEventListener('click', () => $('file').click());
$('file').addEventListener('change', () => { load($('file').files[0]); $('file').value = ''; });
$('csv').addEventListener('dragover', (event) => { event.preventDefault(); $('csv').classList.add('over'); });
$('csv').addEventListener('dragleave', () => $('csv').classList.remove('over'));
$('csv').addEventListener('drop', (event) => {
  $('csv').classList.remove('over');
  if (!event.dataTransfer.files.length) return;
  event.preventDefault();
  load(event.dataTransfer.files[0]);
});
$('clear').addEventListener('click', () => { fill(''); });
const sample = () => fetch('data/sample.csv').then((r) => r.text()).then((text) => fill(text));
$('sample').addEventListener('click', sample);

// One login at a time, for people who read them off a website
const form = $('add');
form.elements.city.addEventListener('input', () => {
  const typed = form.elements.city.value.toLowerCase();
  if (!world || typed.length < 2) return;
  const fits = world.cities.filter((c) => c.name.toLowerCase().startsWith(typed)).slice(0, 8);
  $('city-names').replaceChildren(...fits.map((c) => el('option', { value: [c.name, c.state, c.country].filter(Boolean).join(', ') })));
});
const HEADER = 'user,time,city,country,state,network';
const quote = (v) => (/[",\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v);
form.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!world) return;
  const { user, time, city, network } = Object.fromEntries(new FormData(form));
  const parts = city.split(',').map((s) => s.trim()).filter(Boolean);
  const found = world.find(parts[0] ?? '', parts.length > 1 ? parts.at(-1) : '', parts.length > 2 ? parts[1] : '');
  $('add-problem').textContent = found.problem ?? '';
  if (found.problem) return;
  const { name, country, state } = found.place;
  // The sample and other people's logs have their own columns, so start a new list.
  const list = $('csv').value.startsWith(HEADER) ? $('csv').value : HEADER;
  fill(`${list}\n${[user, time.replace('T', ' '), name, country, state, network].map(quote).join(',')}`);
  form.elements.city.value = '';
  form.elements.city.focus();
});

$('save').addEventListener('click', () => {
  // A cell that starts with = or @ would run as a formula when the file is opened in Excel.
  const safe = (v) => quote(/^[=+\-@\t]/.test(String(v)) ? `'${v}` : String(v));
  const alerts = results.filter((r) => ['impossible', 'doubtful', 'unknown'].includes(r.verdict));
  const lines = alerts.map((r) => [r.verdict, r.login.user, r.login.when, r.previous?.place.label ?? '', r.login.place.label, r.trip ? span(r.trip.minutes) : '', r.login.ip, r.login.device, explain(r)].map(safe).join(','));
  const url = URL.createObjectURL(new Blob([['verdict,user,time,from,to,fastest trip,ip address,device,reason', ...lines].join('\n')], { type: 'text/csv' }));
  el('a', { href: url, download: 'jetlag-alerts.csv' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
});

Promise.all(['cities.txt', 'airports.txt'].map((name) => fetch(`data/${name}`).then((r) => { if (!r.ok) throw new Error(name); return r.text(); })))
  .then(([cities, airports]) => { world = makeWorld(cities, airports); return $('csv').value ? show() : sample(); })
  .catch(() => { $('summary').textContent = 'The list of cities didn\'t load. Refresh the page to try again.'; });
