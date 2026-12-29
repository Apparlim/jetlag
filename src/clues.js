// What else the list says about an alert. Travel time alone can't tell a thief from a VPN.

import { samePlace } from './words.js';

export function clues(result, all) {
  const { login, previous } = result;
  const theirs = all.filter((r) => r.login.user === login.user && r.login.time < login.time);
  const accepted = theirs.filter((r) => r.verdict === 'possible' || r.verdict === 'first');
  const label = login.place.label ?? login.place.name;
  const found = [];
  if (login.device && accepted.some((r) => r.login.device)) {
    const seen = accepted.some((r) => r.login.device === login.device);
    found.push(seen
      ? { calm: null, text: `Same browser and system as before, ${login.device}. Many people have that one, so it proves little.` }
      : { calm: false, text: `First login with ${login.device}.` });
  }
  if (login.ip && accepted.some((r) => r.login.ip === login.ip)) found.push({ calm: true, text: `The address ${login.ip} was used in an earlier login that made sense.` });
  if (accepted.some((r) => samePlace(r.login.place, login.place))) found.push({ calm: true, text: `${login.user} has been in ${label} before.` });
  else if (accepted.length > 1) found.push({ calm: false, text: `None of the ${accepted.length} accepted logins before this was in ${label}.` });
  const sameAddress = login.ip ? all.filter((r) => r.login.ip === login.ip && r.login.user !== login.user) : [];
  const alsoAlerts = new Set(sameAddress.filter((r) => r.verdict === 'impossible' || r.verdict === 'doubtful').map((r) => r.login.user));
  const others = new Set(sameAddress.map((r) => r.login.user));
  if (alsoAlerts.size) found.push({ calm: false, text: `The address ${login.ip} is also behind an alert for ${[...alsoAlerts].slice(0, 3).join(', ')}${alsoAlerts.size > 3 ? ' and others' : ''}. Look at them together.` });
  else if (others.size) found.push({ calm: null, text: `${others.size + 1} users share the address ${login.ip}. That is often an office or a VPN.` });
  if (!previous?.known || !login.known) found.push({ calm: null, text: 'The list does not say whether a VPN was used.' });
  return found;
}

export function note(result, sentence, found) {
  const { login, previous, verdict } = result;
  const line = (l) => [l.when, `${l.place.label ?? l.place.name}, ${l.place.country}`, l.ip, l.device].filter(Boolean).join(' | ');
  return [
    `${verdict.toUpperCase()} TRAVEL: ${login.user}`,
    previous && `Before: ${line(previous)}`,
    `After:  ${line(login)}`,
    sentence,
    ...found.map((f) => `- ${f.text}`),
  ].filter(Boolean).join('\n');
}
