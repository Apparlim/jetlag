// Draws the map, and the land a person could have reached after some minutes.

import coast from './coast.js';
import { cities, airportArrivals, limits } from './detector.js';

const WEST = 123.6, NORTH = 46.2, SCALE = 40;
const SQUEEZE = Math.cos((36 * Math.PI) / 180); // keeps shapes right around 36° north
const WIDTH = 763, HEIGHT = 832;
const KM_PER_DEGREE = 111.2;

const x = (lon) => (lon - WEST) * SQUEEZE * SCALE;
const y = (lat) => (NORTH - lat) * SCALE;
const outline = (flat) => {
  let d = '';
  for (let i = 0; i < flat.length; i += 2) d += `${i ? 'L' : 'M'}${x(flat[i]).toFixed(1)} ${y(flat[i + 1]).toFixed(1)}`;
  return d + 'Z';
};
const ellipse = (place, km) => {
  const ry = (km / KM_PER_DEGREE) * SCALE;
  return { rx: (ry * SQUEEZE) / Math.cos((place.lat * Math.PI) / 180), ry };
};

// Names go where they don't sit on each other: [dx, dy, anchor]
const LABELS = {
  Seoul: [10, -8, 'start'], Incheon: [-10, 6, 'end'], Daejeon: [-10, 4, 'end'], Daegu: [11, -4, 'start'], Gwangju: [-10, 5, 'end'],
  Busan: [11, 1, 'start'], Jeju: [-10, 5, 'end'], Hiroshima: [2, -13, 'middle'], Fukuoka: [-11, 10, 'end'], Kagoshima: [-11, 5, 'end'],
  Osaka: [2, 23, 'middle'], Kanazawa: [-10, -5, 'end'], Niigata: [-11, 0, 'end'], Nagoya: [9, 20, 'start'],
};
const MINOR = new Set(['Incheon', 'Daejeon', 'Daegu', 'Gwangju', 'Kanazawa', 'Nagoya', 'Niigata', 'Kagoshima', 'Hiroshima']);
const WAVES = [[165, 215], [250, 330], [40, 560], [610, 470], [520, 590], [330, 640], [690, 380], [230, 700], [600, 90], [120, 660], [450, 705], [40, 420]];

export function drawMap(svg, onPick) {
  svg.setAttribute('viewBox', `0 0 ${WIDTH} ${HEIGHT}`);
  const lands = Object.entries(coast.land);
  svg.innerHTML = `
    <defs>
      ${lands.map(([name, rings]) => `<clipPath id="clip-${name}"><path d="${rings.map(outline).join('')}"/></clipPath>`).join('')}
      <pattern id="hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(-38)">
        <rect width="7" height="7" fill="#fbe3a1"/><path d="M0 2.2h7" stroke="#f4b62c" stroke-width="3.4"/>
      </pattern>
      <filter id="wobble" x="-2%" y="-2%" width="104%" height="104%"><feTurbulence baseFrequency="0.035" numOctaves="2" seed="4"/><feDisplacementMap in="SourceGraphic" scale="3.2"/></filter>
    </defs>
    ${WAVES.map(([a, b]) => `<path class="wave" d="M${a} ${b}q6-7 12 0t12 0 12 0"/>`).join('')}
    <text class="sea-name" x="318" y="292" transform="rotate(-32 318 292)">East Sea / Sea of Japan</text>
    <path class="others" d="${coast.others.map(outline).join('')}"/>
    <path class="land" d="${lands.flatMap(([, r]) => r.map(outline)).join('')}"/>
    <g id="reach" fill="url(#hatch)"></g>
    <path class="coast" filter="url(#wobble)" d="${lands.flatMap(([, r]) => r.map(outline)).join('')}"/>
    <path class="trip" id="trip"/>
    <ellipse class="blur-ring" id="ring"/>
    <g id="cities"></g>`;

  svg.querySelector('#cities').innerHTML = cities
    .map((c) => {
      const [dx, dy, anchor] = LABELS[c.name] ?? [11, 5, 'start'];
      return `<g class="city${MINOR.has(c.name) ? ' minor' : ''}" data-city="${c.name}" tabindex="0" role="button" aria-label="${c.name}" transform="translate(${x(c.lon).toFixed(1)} ${y(c.lat).toFixed(1)})">
        <circle class="hit" r="17"/><circle class="dot" r="4.6"/>
        <text x="${dx}" y="${dy}" text-anchor="${anchor}">${c.name}</text>
        <text class="local" x="${dx}" y="${dy + 14}" text-anchor="${anchor}">${c.local}</text></g>`;
    })
    .join('');
  const pick = (event) => {
    const city = event.target.closest('.city');
    if (city) onPick(city.dataset.city);
  };
  svg.addEventListener('click', pick);
  svg.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); pick(event); }
  });

  let spread = []; // one spot per place where the reach grows from
  const $ = (id) => svg.querySelector(id);

  return {
    setStart(from) {
      const spots = [{ place: from, land: from.land, starts: 0, extra: limits.radiusKm }];
      for (const { airport, minutes } of airportArrivals(from)) {
        if (Number.isFinite(minutes)) spots.push({ place: airport, land: airport.land, starts: minutes, extra: 0 });
      }
      const groups = Map.groupBy ? Map.groupBy(spots, (s) => s.land) : spots.reduce((m, s) => m.set(s.land, [...(m.get(s.land) ?? []), s]), new Map());
      $('#reach').innerHTML = [...groups]
        .map(([land, list]) => `<g clip-path="url(#clip-${land})">${list.map((s) => `<ellipse cx="${x(s.place.lon).toFixed(1)}" cy="${y(s.place.lat).toFixed(1)}" rx="0" ry="0"/>`).join('')}</g>`)
        .join('');
      const shapes = $('#reach').querySelectorAll('ellipse');
      spread = [...groups.values()].flat().map((s, i) => ({ ...s, shape: shapes[i] }));
    },
    showReach(minutes) {
      for (const { place, starts, extra, shape } of spread) {
        const km = minutes < starts ? 0 : extra + ((minutes - starts) / 60) * limits.groundKmh;
        const { rx, ry } = ellipse(place, km);
        shape.setAttribute('rx', rx.toFixed(1));
        shape.setAttribute('ry', ry.toFixed(1));
      }
    },
    showTrip(from, to, verdict) {
      svg.querySelectorAll('.city').forEach((c) => c.classList.toggle('end', c.dataset.city === from.name || c.dataset.city === to.name));
      const [ax, ay, bx, by] = [x(from.lon), y(from.lat), x(to.lon), y(to.lat)];
      $('#trip').setAttribute('d', from === to ? '' : `M${ax} ${ay}Q${(ax + bx) / 2 + (by - ay) * 0.14} ${(ay + by) / 2 - Math.abs(bx - ax) * 0.2} ${bx} ${by}`);
      const { rx, ry } = ellipse(to, limits.radiusKm);
      for (const [k, v] of Object.entries({ cx: bx, cy: by, rx, ry })) $('#ring').setAttribute(k, v.toFixed(1));
      $('#ring').classList.toggle('ok', verdict === 'possible');
    },
  };
}
