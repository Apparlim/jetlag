// Turn a verdict into a sentence. Shared by the website and the command line.

export function span(minutes) {
  const m = Math.floor(minutes); // 33 min 50 s is not yet 34 min
  if (m < 60) return `${m} min`;
  return m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m / 60} h`;
}

export const clock = (time) => new Date(time + 9 * 3600e3).toISOString().slice(11, 16);

const nameOf = (place) => place.label ?? place.name;
export const samePlace = (a, b) => a.name === b.name && a.country === b.country && a.state === b.state;

export function explain({ verdict, previous, login, minutes, trip }) {
  if (verdict === 'first') return `First login we know of, in ${nameOf(login.place)}.`;
  if (!previous) return 'The connection hides the location, and there is no earlier login to compare with.';
  const route = `${nameOf(previous.place)} to ${nameOf(login.place)}`;
  if (verdict === 'unknown') return `${route}, but the connection hides the real location. Distance can't tell us anything.`;
  if (samePlace(previous.place, login.place)) return `${nameOf(login.place)} again.`;
  if (verdict === 'possible' && trip.minutes < 1) return `${route}. Close enough to be the same place on an IP map.`;
  const how = trip.by === 'air' ? `by plane from ${trip.via.join(' to ')}` : 'by land';
  const facts = `${route} in ${span(minutes)}. At best it takes ${span(trip.minutes)}, ${how}.`;
  return verdict === 'doubtful' ? `${facts} Same country, so the IP location may simply be wrong.` : facts;
}
