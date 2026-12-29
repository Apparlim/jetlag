// Read logins from a file someone already has.
//
//   CSV with a header. Columns are found by name, in any order, so an export can go in as it is.
//   CSV without one: user, time, city, network, radius in km.
//   JSON from Microsoft Entra: https://learn.microsoft.com/graph/api/resources/signin

const COLUMNS = {
  user: ['username', 'user principal name', 'userprincipalname', 'email', 'account', 'actor', 'user'],
  time: ['date (utc)', 'time (utc)', 'createddatetime', 'timestamp', 'date', 'time', 'login time'],
  city: ['city', 'location'],
  state: ['state', 'region', 'state/province'],
  country: ['country', 'country/region', 'countryorregion', 'country code'],
  lat: ['latitude', 'lat'],
  lon: ['longitude', 'lon', 'lng'],
  network: ['network', 'connection'],
  radius: ['radius_km', 'accuracy_radius', 'radius'],
  status: ['status', 'result', 'login successful', 'success'],
  ip: ['ip address', 'ip', 'ipaddress', 'source ip'],
  device: ['device'],
  browser: ['browser'],
  os: ['operating system', 'os'],
};
const POSITIONS = ['user', 'time', 'city', 'network', 'radius'];
const NETWORKS = new Set(['home', 'mobile', 'office', 'vpn', 'hosting', 'tor']);
const WORKED = /^(success|succeeded|successful|true|ok|0)$/i;

export function readTime(text, utc = false) {
  const parts = /^(\d{4}-\d\d-\d\d)[ T](\d\d:\d\d(?::\d\d(?:\.\d+)?)?) ?(z|[+-]\d\d:?\d\d)?$/i.exec(text);
  if (!parts) return NaN;
  const [, day, clock, zone] = parts;
  // JavaScript quietly turns 30 February into 2 March, so check that the day survives.
  const midnight = new Date(`${day}T00:00Z`);
  if (Number.isNaN(midnight.getTime()) || midnight.toISOString().slice(0, 10) !== day) return NaN;
  return Date.parse(`${day}T${clock.replace(/(\.\d{3})\d+/, '$1')}${utc ? 'Z' : (zone ?? 'Z')}`);
}

/** Cells of a CSV file. Values may be quoted, and a quoted one may hold commas and line breaks. */
export function cells(text) {
  const first = text.split('\n').find((l) => l.trim() && !l.startsWith('#')) ?? '';
  const comma = [',', ';', '\t'].reduce((a, b) => (first.split(b).length > first.split(a).length ? b : a));
  const table = [];
  let row = [], cell = '', quoted = false, line = 1, started = 1;
  const endRow = () => {
    row.push(cell);
    if (row.some((c) => c.trim()) && !row[0].startsWith('#')) table.push({ line: started, values: row.map((c) => c.trim()) });
    row = [];
    cell = '';
  };
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (c === '\n') line += 1;
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += '"'; i += 1; } else quoted = false;
    } else if (c === '"' && !cell.trim()) { quoted = true; cell = ''; } else if (c === comma) { row.push(cell); cell = ''; } else if (c === '\n') { endRow(); started = line; } else if (c !== '\r') cell += c;
  }
  endRow();
  return table;
}

function fromCsv(text) {
  const table = cells(text);
  const titles = (table[0]?.values ?? []).map((v) => v.toLowerCase());
  const where = {};
  for (const [field, names] of Object.entries(COLUMNS)) {
    const name = names.find((n) => titles.includes(n));
    if (name) where[field] = titles.indexOf(name);
  }
  const hasHeader = where.user !== undefined && where.time !== undefined;
  if (!hasHeader) POSITIONS.forEach((field, i) => { where[field] = i; });
  const utc = hasHeader && titles[where.time].includes('utc');
  const records = (hasHeader ? table.slice(1) : table).map(({ line, values }) => {
    const get = (field) => (field in where && where[field] < values.length ? values[where[field]] : '');
    const record = Object.fromEntries([...Object.keys(COLUMNS)].filter((f) => hasHeader || POSITIONS.includes(f)).map((f) => [f, get(f)]));
    // "Seoul, Seoul-teukbyeolsi, KR"
    if (record.city.includes(',') && !record.country) {
      const parts = record.city.split(',').map((s) => s.trim());
      record.city = parts[0];
      record.country = parts.at(-1);
      if (parts.length > 2) record.state = parts[1];
    }
    record.device ||= [record.browser, record.os].filter(Boolean).join(', ');
    return { ...record, utc, line: `Line ${line}` };
  });
  return records;
}

function fromJson(text) {
  const data = JSON.parse(text);
  return (Array.isArray(data) ? data : (data.value ?? [])).map((s, i) => ({
    line: `Entry ${i + 1}`,
    user: s.userPrincipalName || s.userDisplayName || '',
    time: s.createdDateTime ?? '',
    city: s.location?.city ?? '',
    state: s.location?.state ?? '',
    country: s.location?.countryOrRegion ?? '',
    lat: s.location?.geoCoordinates?.latitude ?? '',
    lon: s.location?.geoCoordinates?.longitude ?? '',
    status: s.status?.errorCode ?? '',
    ip: s.ipAddress ?? '',
    device: [s.deviceDetail?.browser, s.deviceDetail?.operatingSystem].filter(Boolean).join(', '),
    network: '',
    radius: '',
    utc: true,
  }));
}

/**
 * Returns the logins it could read, what was wrong with the rest, and the cities it had to guess.
 * Failed logins are left out: a wrong password in Tokyo doesn't put anyone in Tokyo.
 */
export function readLogins(input, world) {
  const text = input.replace(/^\uFEFF/, '');
  const result = { logins: [], problems: [], guesses: [], failed: 0 };
  let records;
  try {
    records = /^\s*[[{]/.test(text) ? fromJson(text) : fromCsv(text);
  } catch (error) {
    result.problems.push(`This looks like JSON, but it can't be read: ${error.message}`);
    return result;
  }
  const guessed = new Set();
  for (const r of records) {
    const problem = (why) => result.problems.push(`${r.line}: ${why}`);
    if (r.status !== undefined && String(r.status) !== '' && !WORKED.test(String(r.status))) { result.failed += 1; continue; }
    const time = readTime(String(r.time), r.utc);
    const network = r.network.toLowerCase();
    if (!r.user) { problem('no user'); continue; }
    if (Number.isNaN(time)) { problem(`"${r.time}" is not a time, use 2026-03-02 09:00`); continue; }
    if (network && !NETWORKS.has(network)) { problem(`"${r.network}" is not a network, use ${[...NETWORKS].join(', ')}`); continue; }
    if (r.radius && !(Number(r.radius) >= 0)) { problem(`"${r.radius}" is not a radius in km`); continue; }

    let place;
    const [lat, lon] = [r.lat, r.lon].map((v) => (v === '' || v === undefined ? NaN : Number(v)));
    if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && (lat || lon)) {
      place = world.at(lat, lon, r.city);
    } else if (!r.city) {
      problem('no city or coordinates');
      continue;
    } else {
      const found = world.find(r.city, r.country, r.state);
      if (found.problem) { problem(found.problem); continue; }
      place = found.place;
      const key = `${r.city}|${r.country}|${r.state}`;
      if (found.others && !(r.country && place.country !== 'US') && !(place.state && r.state) && !guessed.has(key)) {
        guessed.add(key);
        result.guesses.push(`${r.city} as ${place.label}, ${place.country}`);
      }
    }
    result.logins.push({
      user: r.user, time, place, network: network || 'home', known: Boolean(network),
      radius: r.radius ? Number(r.radius) : undefined, ip: r.ip ?? '', device: r.device ?? '',
      when: String(r.time).replace('T', ' ').slice(0, 16),
    });
  }
  return result;
}
