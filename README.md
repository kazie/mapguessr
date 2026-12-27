# Mapguessr

A party game about where things happened. Everyone reads the same question ("Where did the Titanic sink?"), then a map
without names opens and each player drops a pin. The closer the pin, the more points. At the reveal the names appear, the
pins drop from furthest to closest, and lines grow to the true place.

Play on your own device over a video call, or put the game on a TV and use phones to place the pins. One person can play
alone, and a room holds up to 30.

## Quick start

```bash
pnpm install
pnpm tiles     # once: fetches the map files, about 1.7 GB (needs the pmtiles tool, see below)
pnpm dev       # server on :3000, client on :5173
```

Open <http://localhost:5173> and choose **Host a new game**. `pnpm dev:lan` does the same for phones on your network.

The game needs questions in its database, see [Questions](#questions). To try it with 24 made-up ones, set
`MAPGUESSR_FAKE=1`.

You need Node 26, pnpm 12 and [`pmtiles`](https://github.com/protomaps/go-pmtiles). With Nix, `direnv allow` or
`nix develop` provides all three. The server runs TypeScript directly, so only the client has a build step.

## Playing

**Everyone plays (battle).** Nobody knows the questions, not even the host. The game moves on by itself, or waits until the
host taps Next.

**All but the host play (hosted).** The host reads the questions aloud, opens the map, can hurry people along and decides
when to go on. The host sees the answer when everyone else does.

**On a TV.** Open the TV screen from the lobby. It shows how to join, the question, who has locked in and the reveal, never
a pin before its time.

A round goes like this:

1. **Read.** The question appears alone, without a map.
2. **Guess.** The map opens on what the question already tells you: a city, a country, a continent or the whole globe. Once
   more than half have locked in, or all but one, the rest get 10 seconds. A pin that isn't locked in still counts.
3. **Reveal.** The answer, everyone's distance and points, and the story behind it with sources.

If the host disappears, another player gets the controls after 15 seconds. A page reload keeps your seat and your pin.

### Points

A perfect pin gives 5,000 points. The score falls smoothly with distance, scaled to the map: 2 km off is worth about 1,300
points on a map of Paris, and nearly everything on the globe. The host can also turn on:

| Extra             | Effect                                                                                                 | Default |
| ----------------- | ------------------------------------------------------------------------------------------------------ | ------- |
| Double final      | The last question counts double                                                                        | On      |
| Speed bonus       | Up to 500 more for locking in early, less the further off you are                                      | Off     |
| Confidence circle | Draw a circle around your pin: 1,000, 500 or 200 more if a small, medium or large one holds the answer | Off     |

The host also chooses where the questions are from, how hard they are and how dark they may get, from family friendly to
recent tragedies. The lobby shows how many matching questions the group hasn't seen yet.

**Seen questions.** Each browser keeps a random key, and the server remembers which questions that key has seen, so new
ones come first. There are no accounts. A different browser counts as a new person.

## Questions

Questions are written and checked by Claude, in the terminal of someone who also plays. The commands therefore never show a
question or an answer, only numbers. [`content/QUESTION_RULES.md`](content/QUESTION_RULES.md) says what makes a good one.

```bash
pnpm grow 30            # write about 30 new questions for the thinnest parts of the pool
pnpm grow --resume      # go on after an interruption or a usage limit, without paying twice
pnpm q gate 30          # let a fresh reviewer score the newest 30; --apply takes the weak ones out
pnpm q stats            # the pool by region, tone, difficulty and category
pnpm q check            # check every question against its sources again
pnpm q disputes         # what players reported
```

No language model ever supplies a coordinate. The writer names a Wikidata item, and a script fetches its position, compares
it with Wikipedia's, checks that the source page really contains the quote, and looks for duplicates. A second model then
checks the facts, the wording and whether the question is any fun.

Players can report a question at the reveal. Two reports from different players who were asked it take it out of play.

`pnpm grow` uses the Claude account in `CLAUDE_CONFIG_DIR`. Wikimedia allows only a few lookups a minute to tools that give
no contact details, so large runs take hours.

## Maps

`pnpm tiles` cuts the areas in [`content/frames.json`](content/frames.json) out of the
[Protomaps](https://protomaps.com) build of [OpenStreetMap](https://www.openstreetmap.org/copyright) and stores them in
`data/tiles`. To add a city or country, add it to that file and run `pnpm tiles <id>`. The game loads nothing from other
hosts while you play.

There are three looks: expedition atlas, mission control and clean. Each device picks its own on the start page. In
development, <http://localhost:5173/map-lab.html> compares them on any map, and <http://localhost:5173/dev> shows every
screen in every state.

## Self-hosting

```bash
docker run -d --name mapguessr -p 3000:3000 -v mapguessr-data:/data ghcr.io/kazie/mapguessr
docker cp data/tiles mapguessr:/data/
docker restart mapguessr
```

Every change on `master` that passes the checks becomes a new image (amd64), tagged `latest` and with a version such as
`2026.12.27-9de0f1a`. To build one yourself, run `docker build -t mapguessr .`.

Then add the questions, now and whenever you have made new ones. Ones that are already there are
skipped, except that a question you have retired since is retired there too:

```bash
pnpm q export questions.json        # on your own machine; the file holds spoilers
docker cp questions.json mapguessr:/data/
docker exec mapguessr node scripts/questions-cli.ts import /data/questions.json
```

Don't copy the database itself: the one in the container also remembers who has seen what, what players reported and
finished games. `docker exec mapguessr node scripts/questions-cli.ts disputes` shows how many reports there are and writes
them to `/data/work`.

[`.env.example`](.env.example) lists the settings. Behind a reverse proxy, set `MAPGUESSR_TRUST_PROXY=1` and let it pass
WebSockets on `/ws`.

## Development

```bash
pnpm check                      # formatting, lint, types and unit tests
pnpm build && pnpm test:e2e     # whole games in a browser, with the made-up questions
```

The end-to-end tests need map files, and a GPU because the maps need WebGL 2. With `CI=1` Chromium draws them in software
instead, which is slower and doesn't work on NixOS.
[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) explains how the parts fit together.

Map data © OpenStreetMap contributors, available under the [Open Database License](https://opendatacommons.org/licenses/odbl/).
Fonts and their licences are in
[`apps/client/public/map-assets/LICENSES.md`](apps/client/public/map-assets/LICENSES.md).
