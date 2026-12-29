import { cities, judge, simpleRuleFlags, SIMPLE_RULE_KMH, distanceKm } from './detector.js';
import './logbook.js';
import { drawMap } from './map.js';
import { panda } from './panda.js';
import { clock, explain, span } from './words.js';

const $ = (id) => document.getElementById(id);
const city = (name) => cities.find((c) => c.name === name);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const NINE = Date.parse('2026-03-02T09:00+09:00');
const WORDS = { possible: 'Possible', impossible: 'Impossible', doubtful: 'Doubtful', unknown: 'Unknown', first: 'First login' };

let mode = 'check';
let running = 0;
let lastStamp = '';

$('panda').innerHTML = panda;
const arm = document.querySelector('.p-arm');
arm.addEventListener('animationend', () => arm.classList.remove('down'));
$('panda').querySelectorAll('.p-pupil').forEach((p) => (p.style.transition = 'transform .3s'));

for (const select of [$('from'), $('to')]) {
  for (const [code, label] of [['KR', 'Korea'], ['JP', 'Japan']]) {
    const group = document.createElement('optgroup');
    group.label = label;
    cities.filter((c) => c.country === code).forEach((c) => group.append(new Option(c.name)));
    select.append(group);
  }
}
$('from').value = 'Seoul';
$('to').value = 'Tokyo';

const map = drawMap($('map'), (name) => {
  stopClock();
  if (mode === 'check' && $('to').value === name) $('from').value = name;
  else $('to').value = name;
  update();
});

function current() {
  const wait = Number($('wait').value);
  return judge(
    { place: city($('from').value), time: NINE, network: 'home' },
    { place: city($('to').value), time: NINE + wait * 60000, network: $('network').value, user: 'mina' },
  );
}

function stamp(verdict, always = false) {
  const text = `<span class="${verdict}">${WORDS[verdict]}<small>${$('from').value} – ${$('to').value}</small></span>`;
  if (text === lastStamp && !always) return;
  const changed = !lastStamp.includes(`"${verdict}"`) || always;
  lastStamp = text;
  $('stamp').innerHTML = text;
  if (!changed || calm) return;
  $('stamp').classList.remove('hit');
  arm.classList.remove('down');
  void arm.getBoundingClientRect(); // restart the animation
  $('stamp').classList.add('hit');
  arm.classList.add('down');
}

function look(place) {
  const dx = place.lon > 137 ? 1.5 : -2.6;
  const dy = place.lat > 36 ? -2.8 : -0.5;
  $('panda').querySelectorAll('.p-pupil').forEach((p) => (p.style.transform = `translate(${dx}px, ${dy}px)`));
}

// A small ruler: when the simple rule lets go, and when a person could arrive.
function ruler(result) {
  const canvas = $('ruler');
  const width = canvas.clientWidth, height = 66, ratio = devicePixelRatio || 1;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  const g = canvas.getContext('2d');
  g.scale(ratio, ratio);
  const max = Number($('wait').max), pad = 8;
  const at = (m) => pad + (Math.min(m, max) / max) * (width - 2 * pad);
  const simple = (distanceKm(city($('from').value), city($('to').value)) / SIMPLE_RULE_KMH) * 60;
  const real = result.trip.minutes;
  g.fillStyle = '#dfe7e0';
  g.fillRect(pad, 24, width - 2 * pad, 10);
  g.fillStyle = '#f4b62c';
  g.fillRect(at(real), 24, at(max) - at(real), 10);
  g.fillStyle = '#1e2a35';
  g.fillRect(at(result.minutes) - 1.5, 16, 3, 26);
  g.font = '500 13px Maru, sans-serif';
  const mark = (m, text, y, color) => {
    if (m < 1) return;
    g.fillStyle = color;
    g.fillRect(at(m) - 0.75, 20, 1.5, 18);
    const w = g.measureText(text).width;
    g.fillText(text, Math.max(0, Math.min(at(m) - 4, width - w)), y);
  };
  mark(simple, `simple rule gives up, ${span(simple)}`, 13, '#55636b');
  mark(real, `someone could arrive, ${span(real)}`, 56, '#1e2a35');
}

function update() {
  const from = city($('from').value), to = city($('to').value);
  const result = current();
  if (map.from !== from) { map.setStart(from); map.from = from; }
  map.showReach(result.minutes);
  map.showTrip(from, to, result.verdict);
  $('wait-text').textContent = span(result.minutes);
  $('wait').setAttribute('aria-valuetext', span(result.minutes));
  ruler(result);
  look(to);
  if (mode === 'sneak') {
    // The old stamp was for the old attempt.
    $('stamp').innerHTML = lastStamp = '';
    return;
  }
  stamp(result.verdict);
  const simple = simpleRuleFlags(from, to, result.minutes) ? 'flags it' : 'lets it through';
  const agree = simpleRuleFlags(from, to, result.minutes) === (result.verdict === 'impossible' || result.verdict === 'doubtful');
  const aside = from === to ? '' : `<p class="simple">The simple 1,000 km/h rule ${simple}${agree || result.verdict === 'unknown' ? '.' : ', and gets it wrong.'}</p>`;
  $('answer').innerHTML = `<strong class="${result.verdict}">${WORDS[result.verdict]}</strong><p>${explain({ ...result, previous: { place: from }, login: { place: to } })}</p>${aside}`;
}

const PLAY = 'When could they arrive?';
let chosen = null; // the time that was set before the clock ran

function stopClock() {
  cancelAnimationFrame(running);
  running = 0;
  chosen = null;
  $('play').textContent = PLAY;
}

// Say what happened to the time, or the stamp seems to change by itself.
function finishClock(before) {
  cancelAnimationFrame(running);
  running = 0;
  $('play').textContent = `Back to ${span(chosen)}`;
  const now = current();
  const note = document.createElement('p');
  note.className = 'moved';
  note.textContent = now.verdict === 'possible' && before !== 'possible'
    ? `You chose ${span(chosen)}, and that was ${WORDS[before].toLowerCase()}. The clock moved on, and at ${span(now.minutes)} the first plane or train could be there.`
    : `The clock moved from ${span(chosen)} to ${span(now.minutes)}.`;
  $('answer').prepend(note);
}

$('play').addEventListener('click', () => {
  if (running) return finishClock('possible'); // stopped halfway, so only say how far it got
  if (chosen !== null) {
    $('wait').value = chosen;
    stopClock();
    return update();
  }
  const { minutes: set, verdict: before, trip } = current();
  if (trip.minutes < 1) {
    update();
    $('answer').insertAdjacentHTML('afterbegin', '<p class="moved">No need to wait. On an IP map these two are the same place.</p>');
    return;
  }
  chosen = set;
  $('play').textContent = 'Stop';
  const from = set < trip.minutes ? set : 0; // already there? then show it from the start
  const started = performance.now();
  const tick = (now) => {
    const minutes = Math.min(trip.minutes, from + Math.floor(((now - started) / 1000) * 22));
    $('wait').value = minutes;
    update();
    if (minutes >= trip.minutes) return finishClock(before);
    running = requestAnimationFrame(tick);
  };
  running = requestAnimationFrame(tick);
});

for (const id of ['from', 'to', 'network']) $(id).addEventListener('change', () => { stopClock(); update(); });
$('wait').addEventListener('input', () => { stopClock(); update(); });

const BRIEFS = {
  check: 'Pick two cities, or tap them on the map. Yellow is everywhere the first person could be by now.',
  sneak: 'You are the thief. Mina logged in from home in Seoul at 09:00, and you have her password. Choose where you are, how long you wait and how you connect. Then try.',
};
const ways = new Set();

function setMode(next) {
  stopClock();
  mode = next;
  const sneak = mode === 'sneak';
  document.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === mode));
  $('brief').textContent = BRIEFS[mode];
  $('to-label').textContent = sneak ? 'You are in' : 'Next login';
  $('from').disabled = sneak;
  $('from').value = 'Seoul';
  $('play').hidden = sneak;
  $('try').hidden = !sneak;
  $('ruler').hidden = sneak; // it would give the answer away
  $('attempts').hidden = !sneak || !$('attempts').children.length;
  $('answer').innerHTML = '';
  $('stamp').innerHTML = '';
  lastStamp = '';
  if (sneak) { $('to').value = 'Fukuoka'; $('wait').value = 20; $('network').value = 'home'; }
  update();
}
document.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));

function lesson(result, to, from) {
  if (result.verdict === 'impossible') return ['caught', `Caught. You were ${span(result.trip.minutes - result.minutes)} too early.`];
  if (result.verdict === 'doubtful') return ['caught', `Held for a second look. ${to.name} is too far, but in Korea the IP map could be wrong, so nobody gets locked out over this alone.`];
  if (result.verdict === 'unknown') return ['vpn', 'Distance has nothing to say, but a VPN on an account that never used one is a clue of its own. A careful team would ask for a second factor here.'];
  if (to === from) return ['near', 'You are in. To the panda you look like Mina at home. Only her device or your behaviour could give you away.'];
  if (result.trip.minutes < 1) return ['near', `You are in. ${to.name} and Seoul are the same place on an IP map.`];
  return ['wait', 'You are in. You waited long enough for Mina to have made the trip herself.'];
}

$('slip').addEventListener('submit', (event) => {
  event.preventDefault();
  if (mode !== 'sneak') return;
  const from = city('Seoul'), to = city($('to').value);
  const result = current();
  const [way, text] = lesson(result, to, from);
  if (way !== 'caught') ways.add(way);
  stamp(result.verdict, true);
  const found = `You have found ${ways.size} of 3 ways to avoid the red stamp.`;
  $('answer').innerHTML = `<strong class="${result.verdict}">${WORDS[result.verdict]}</strong><p>${text}</p><p class="simple">${ways.size === 3 ? 'That is all three: be nearby, wait, or hide. This is why the check never works alone.' : found}</p>`;
  const item = document.createElement('li');
  item.innerHTML = `<b class="${result.verdict}">${WORDS[result.verdict]}</b> ${to.name} at ${clock(NINE + result.minutes * 60000)}, ${$('network').selectedOptions[0].text.toLowerCase()}`;
  $('attempts').prepend(item);
  $('attempts').hidden = false;
  while ($('attempts').children.length > 6) $('attempts').lastChild.remove();
});

fetch('data/compare.json').then((r) => r.json()).then((c) => {
  $('compare-text').textContent = `Counted over all ${c.pairs} pairs of a Korean and a Japanese city. With ${c.worst.minutes} minutes between the logins, ${c.worst.tooFast} of those trips are too fast for anyone, and the simple rule lets ${c.worst.missed} of them through.`;
  $('compare').alt = $('compare-text').textContent;
});

setMode('check');
document.fonts.ready.then(() => update());
addEventListener('resize', () => ruler(current()));
