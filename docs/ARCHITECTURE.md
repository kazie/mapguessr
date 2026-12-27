# How the parts fit together

| Part                                            | Owns                                                                                        |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `packages/shared`                               | The contract: message schemas and types, settings, scoring, the reveal's timing. No I/O     |
| `apps/server`                                   | Rooms, the round flow, the question database, the HTTP and WebSocket API, serving map files |
| `apps/client/src/map`, `apps/client/src/themes` | The map, pins, the reveal animation, the three themes                                       |
| `apps/client` (the rest)                        | Screens, connection, routing                                                                |
| `scripts`                                       | Cutting map files, generating and checking questions                                        |
| `content`                                       | `frames.json` (the frame catalogue), `fake-questions.json`, `QUESTION_RULES.md`             |

## A message, from tap to screen

1. A client sends a `ClientMessage` over its WebSocket. `sockets.ts` validates it and passes it to the `Room`.
2. `Room` hands it to `reduce` in `game.ts`, a pure function from a state and an event to a new state and effects. All
   rules live there and in the files it uses: `flow.ts` (the stages of a round), `settle.ts` (what must hold after every
   event), `host.ts` (who has the controls) and `results.ts` (scores).
3. `Room` carries out the effects (deal questions, save the game, turn someone away) and sets a timer for `dueAt`.
4. Every client gets its whole view, made by `viewFor` in `view.ts`. Clients keep no game state besides their own pin.

A round goes `read` → `guess` → `reveal`, and the last one leads to `final`. While nobody is connected its clock stands
still. The server sends `alive` at least every `ALIVE_EVERY_MS`, so that a page can notice a dead connection.

## Keeping the answers secret

- `viewFor` is the only way from a room's state to a client. The frame is sent when the map opens, and the place, the
  explanation, the sources and other people's pins at the reveal.
- A question's id can give its place away, so clients get a random token instead until the reveal.
- `apps/server/test/secrecy.test.ts` plays whole games, records every message to every client, and looks for leaks.
- The map files do hold place names. Someone who digs in the browser's tools can find them.

A browser has a secret key that marks which questions it has seen. The server stores a hash of it, never
the key itself, and no names in that table. "Seen" means sent: leaving before the answer doesn't make it new again.

## HTTP and WebSocket API

| Route                              | What                                                                         |
| ---------------------------------- | ---------------------------------------------------------------------------- |
| `POST /api/rooms`                  | New room → `{ code }`, or 503 when there are too many, in all or per address |
| `GET /api/rooms/:code`             | `{ exists: boolean }`. Rate limited, so that nobody can try all codes        |
| `GET /api/games/:id`               | `Recap` of a finished game, or 404                                           |
| `POST /api/questions/:id/disputes` | `DisputeSchema` body. Only counts from a browser that got the question       |
| `GET /api/health`                  | `{ ok: true }`                                                               |
| `GET /tiles/:name.pmtiles`         | Map files with HTTP range support                                            |
| `/ws?room=CODE`                    | `ClientMessage` in, `ServerMessage` out (`packages/shared/src/protocol.ts`)  |
| everything else                    | The built client, with `index.html` for unknown paths                        |

Client routes: `/` home, `/room/:code` play or host, `/screen/:code` TV, `/game/:id` recap. With `pnpm dev`, `/dev` and
`/map-lab.html` also show every screen and the map with made-up data.

## Questions

The database is one SQLite file with the questions, what has been seen, players' reports and finished games. `scripts`
uses the server's own modules for it (`@mapguessr/server/questions.ts`), so a rule about questions exists once.
A question is `active`, `disputed` (two browsers reported it, so it is out of play until someone looks) or `retired`.
One whose frame has no map file is never asked.

## Maps

`content/frames.json` lists what a map can open on. World and continent frames are drawn from `world.pmtiles`, and each
country or city has its own file. While guessing, the style leaves all names out; at the reveal it adds them.

Every theme sets the same CSS variables (`apps/client/src/themes`), and the map style is made from the same colours.
`RevealMap` and the text beside it follow one clock, the server's, and `revealTimeline` in shared says what happens when.
Someone who joins during a reveal therefore sees the same moment as everyone else.

All Zod schemas are in `packages/shared/src/schemas.ts`, because the client's bundle leaves that module out.
