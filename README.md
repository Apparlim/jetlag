<img src="images/panda.svg" width="130" alt="A panda in a passport officer's cap, blinking">

# Jetlag

An account logs in from Seoul. Half an hour later it logs in from Tokyo. Jetlag works out whether one person could have done both.

**[Try it in your browser](https://apparlim.github.io/jetlag/)**

[![The site: a map of Korea and Japan, with everywhere reachable from Seoul in 80 minutes in yellow and a red "Impossible" stamp for a login in Tokyo](images/screenshot.png)](https://apparlim.github.io/jetlag/)

Security teams call this impossible travel. It's one of the first checks people build to catch stolen passwords, and nearly every example does it the same way: divide distance by time, complain above 1,000 km/h. I wanted to know how well that works, so I tried it on two countries with a sea between them.

## The simple rule has a hole

Busan and Fukuoka are 211 km apart. At 1,000 km/h that takes 13 minutes, so a login in Busan and another in Fukuoka 20 minutes later looks fine. But you would still be in the queue at the airport.

I paired every Korean city on the map with every Japanese one, 77 pairs, and counted.

![Bar chart. With 60 minutes between logins, 56 of 77 trips are too fast for anyone, and the simple rule misses 27 of them.](images/compare.svg)

With an hour between the logins, 56 of those trips are too fast for any traveller. The simple rule misses 27 of them.

It's wrong in the other direction too. Your phone and your laptop can be on the same table while one IP address says Seoul and the other says Incheon. That's 33 km in a minute, and an alarm.

## What Jetlag does

It asks for the fastest trip a person could make: get to an airport, fly, get to the city. If a login beats that, it wasn't a traveller.

| | Allowed | For comparison |
|---|---|---|
| On land | 250 km/h, straight line, door to door | Tokyo to Osaka is about 170 on the [fastest Nozomi](https://www.nippon.com/en/japan-data/h02151/) |
| In the air | 1,000 km/h plus 20 minutes | Seoul to Tokyo comes out at 1 h 31 min, [timetables say 2 h 20](https://www.flightsfrom.com/GMP-HND) |
| Location | up to 50 km off, at both ends | |

All of it is kinder than real life. It even pretends a plane is waiting between any two airports. I would sooner miss a fast thief than lock out someone on a business trip.

There are four answers:

- `possible`: a person could have made the trip.
- `impossible`: too fast, and in another country.
- `doubtful`: too fast, but inside one country. MaxMind, a large IP location company, places [77% of South Korean and 53% of Japanese addresses](https://www.maxmind.com/en/geoip-accuracy-comparison) within 50 km. With odds like that I won't call anyone a thief for "moving" from Tokyo to Osaka.
- `unknown`: a VPN. It shows where the VPN is, so distance means nothing.

The easy mistake comes after an alert. If the thief's login in Tokyo becomes the new "last seen" place, then the real owner, still in Seoul, is the next one to look impossible. So Jetlag always compares with the last login it trusts.

## Use it on your own logins

![A case: Seoul to Tokyo in 30 minutes, with a map, both logins side by side, what else the list says and what to do](images/case.png)

On [the site](https://apparlim.github.io/jetlag/#logbook), open a sign-in log or type in what your Google or Microsoft account page shows. It works for any city with 15,000 people or more. Every login that needs a look gets a case with:

- both logins side by side, on a map
- what else the list says, such as a new browser, or one address behind alerts for two people
- what to do next, and a note to copy into a ticket

It reads JSON from Microsoft Entra ID, and CSV with a header. Columns are found by name, so their order doesn't matter. Nothing is uploaded, the check runs in your browser.

The same thing works in a terminal. You need Node 20 or newer, and there is nothing to install.

```bash
git clone https://github.com/Apparlim/jetlag
cd jetlag
node cli.js data/sample.csv
```

```
impossible  2026-03-02 03:30  sita     Denton, TX to Kathmandu in 2 h 20 min. At best it takes 13 h 37 min, by plane from DFW to KTM.
impossible  2026-03-02 09:25  mina     Seoul to Tokyo in 30 min. At best it takes 1 h 31 min, by plane from GMP to HND.
impossible  2026-03-02 10:25  jiwoo    Busan to Fukuoka in 25 min. At best it takes 34 min, by plane from PUS to FUK.
doubtful    2026-03-02 11:04  sora     Tokyo to Osaka in 4 min. At best it takes 45 min, by plane from HND to ITM. Same country, so the IP location may simply be wrong.
unknown     2026-03-02 12:10  daniel   London to Amsterdam, but the connection hides the real location. Distance can't tell us anything.
14 logins, 5 to look at.
```

`--all` shows the possible ones too, and `--json` is for other programs. The exit code is 1 if something was impossible. 50,000 logins from 900 people take about a second.

| Column | Other names it knows | |
|---|---|---|
| user | username, email, account | needed |
| time | date, timestamp, date (utc) | needed, like `2026-03-02 09:00`. UTC unless it says otherwise |
| city | location, as in `Seoul, Seoul-teukbyeolsi, KR` | needed, unless there is a latitude and longitude |
| country, state | | tells the Portlands apart |
| status | result, success | failed logins are left out |
| network | connection | `home`, `office`, `mobile`, `vpn`, `hosting` or `tor` |
| radius_km | accuracy_radius | how far off the location may be, 50 if missing |
| ip address, browser, operating system | ip, device, os | used for the clues |

To change how strict it is, edit `limits` at the top of [`src/detector.js`](src/detector.js). To run the site yourself, use `npm start` and open http://localhost:8000.

## How well does it work on real attacks?

I don't know, and I'd rather say so. The best public login data I found is the [RBA dataset](https://github.com/das-group/rba-dataset), with 33 million logins and marked account takeovers. Its authors assigned the countries at random to protect people's privacy, so distances in it mean nothing. Any accuracy I got from it would be made up.

So the chart above is about geography and nothing else, and the people in `data/sample.csv` are invented. The Entra ID reader is built and tested against [Microsoft's documentation](https://learn.microsoft.com/graph/api/resources/signin), not against a real company's export. If yours doesn't load, open an issue with the header line.

## What it misses

- A thief in the same city, or one using a connection there. To this check they are the owner.
- A thief who waits. After an hour and a half, Tokyo is possible.
- Wi-Fi on a plane, which can show up as somewhere else entirely.
- Places. It needs a city or coordinates. If your log only has IP addresses, look them up first.
- VPNs that nobody told it about. Most logs don't say, and then a VPN in another country looks exactly like a thief. That's why every case starts with asking the person.

The "Sneak past the panda" tab on the site lets you try the first two. A real team would put this next to other questions: is the device new, is the network known, what did the account do next?

[BuffaLogs](https://github.com/certego/BuffaLogs) is a full open-source system for this if you need one at work.

## Files

```
src/detector.js        the check itself, start here
src/logins.js          reads CSV and JSON
src/world.js           finds cities by name or coordinates
src/clues.js           what else the list says about an alert
src/words.js           turns answers into sentences
src/map.js, app.js     the panda's map
src/logbook.js         the list and the cases
tools/                 make the maps, the city list and the chart
test/                  npm test
```

Cities are from [GeoNames](https://www.geonames.org/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Airports are from [OurAirports](https://github.com/davidmegginson/ourairports-data) and coastlines from [Natural Earth](https://www.naturalearthdata.com/), both public domain. The fonts are Zen Maru Gothic, Klee One and Gowun Dodum, under the Open Font License.

My code is [MIT](LICENSE).
