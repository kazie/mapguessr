# Question rules

Every question in the pool follows these rules, whoever wrote it. Players read a question, then drop a pin on a map
without names. Points fall with distance, so a question works when a room full of people can argue about where to put
the pin, and then groan or cheer at the reveal.

The players are a team of office colleagues in Sweden, 25 to 60 years old, playing in English. They aren't quiz
champions.

Scripts check the mechanical parts (sources, coordinates, frames, duplicates). The rest is for writers and verifiers.

**No coordinates, ever.** Name the place by its Wikidata item. A script fetches where it is. Never write a latitude,
longitude or map reference in any field.

## 1. What makes a good question

- **Nobody is simply wrong.** A pin 300 km off still earns something. Ask for a spot people can be close to.
- **People can reason towards it.** Most players don't know the answer, but the question gives them something to work
  with: a climate, a trade route, a border, an empire, a date. "I have no idea" should turn into "well, it must have
  been near a coast, so…".
- **The reveal surprises.** The best answers are somewhere other than the first guess, or explain something people
  half knew. If everybody's first thought is right, there is no game.
- **A stranger understands it.** Someone who has never heard of the subject must know what happened and what is asked.
  Say who or what an unfamiliar thing is, in a few words. No jargon, no unexplained names.
- **One unambiguous place.** Exactly one spot answers it. "Where did it start?" needs a source that names the start.
- **One question, one sentence or two short ones.** 60 to 130 characters: it is read aloud at a party.
  One fact is enough. Keep the second one for the explanation.
- **At least one honest clue.** An empire, a ruler, a climate, a sea, a neighbour, a trade. A date alone isn't a clue,
  and neither is "a king" or "a town". On the map of a country or a city, naming it is no clue: say something
  about where in it, such as a coast, hills, the far north or a harbour.
- **The hook comes first.** Lead with the odd, dramatic or human detail, not with a date or an official name.
- **Say what to find**: the house, the finish line, the first shop. A bare "Where?" at the end is fine when the story
  makes it plain.
- **Not another amazing fact.** Food, music, film, sport, brands, inventions and places Swedes travel to are welcome, and
  best is what the players haven't read in a list yet.
- **Not a memorial service.** Many deaths need a good reason to be in a party game.

A weak question usually asks for plain recall ("Where is the headquarters of X?"), has a place nobody can reason about
(a random village), or is only interesting to a specialist. A famous building with nothing odd about it is dull too.

### The wording never gives the answer away

- Leave out the place's name, its obvious variants, and names built on it. A battle, treaty or festival named after its
  town can't be asked about by name.
- Naming the subject is fine when that doesn't tell where it is. A ship, a statue or a ruin may be named.
- Leave out the municipality, county or sea it lies in. Leave out the nationality when it settles the matter, and keep
  it when it misleads honestly or gives a fair clue.
- No false trails that a careful reader couldn't see through.

## 2. The frame

The frame is what the map opens on. It may show exactly what the text already says, no less and no more.

| Frame     | Use it when                                                                                   |
| --------- | --------------------------------------------------------------------------------------------- |
| city      | The text names that city, by the frame's name. The answer is a spot inside it                 |
| country   | The text names that country itself: "Norway", not "Norwegian". The answer is a spot inside it |
| continent | The text says which continent or region, or makes it plain. "In Africa" or "in the Nordics"   |
| world     | Everything else                                                                               |

**If most players would name the country at once, name it in the text and use its frame.** On a wide map such a question
is over when the country is found: everybody gets nearly all the points. On the closer map they start to argue. Use the
world only when the country itself is the surprise.

Antarctica and the open sea have no frame of their own: use the world.

A country the text mentions for another reason (whose explorer, whose army) doesn't set the frame.

## 3. Tags

**Category**

| Category        | Covers                                                             |
| --------------- | ------------------------------------------------------------------ |
| `history`       | Events, battles, discoveries, disasters, politics, science history |
| `landmarks`     | Buildings, monuments, ruins and natural sights with a story        |
| `culture-sport` | Music, film, books, art, food, games, sport, festivals             |
| `odd`           | Strange facts, records, blunders, coincidences, unusual places     |

When two categories fit, the planned one wins. An event that mattered is `history`; if only its strangeness is
remembered, it is `odd`.

**Region** is where the answer is, not who was involved.

| Region          | Covers                                                                          |
| --------------- | ------------------------------------------------------------------------------- |
| `nordics`       | Denmark, Finland, Iceland, Norway, Sweden, the Faroe Islands and Åland          |
| `europe`        | The rest of Europe, never the Nordics                                           |
| `africa`        | Africa and its islands                                                          |
| `asia`          | Asia, including the Middle East                                                 |
| `north-america` | Canada, the United States, Mexico, Central America, the Caribbean and Greenland |
| `south-america` | South America and its islands                                                   |
| `oceania`       | Australia, New Zealand and the Pacific islands                                  |
| `oceans`        | Open sea far from land, the Arctic Ocean and Antarctica                         |

**Difficulty** is about how far off a mixed group of adults from Europe would be, measured against the frame.

| Difficulty | Meaning                                                                              |
| ---------- | ------------------------------------------------------------------------------------ |
| `easy`     | Most know roughly where: the right country on a world map, the right part of a city  |
| `normal`   | Many get the wider region right, but few get close                                   |
| `hard`     | Most are far off, yet the clues let a sharp group reason its way to the right region |

Hard never means obscure. A question nobody can reason about is a bad question, not a hard one.

**Tone**

| Tone           | Meaning                                                  |
| -------------- | -------------------------------------------------------- |
| `light`        | Nobody's death or suffering is the point                 |
| `dark-history` | Death, disaster, war or crime about 50 or more years ago |
| `dark-recent`  | The same, less than about 50 years ago                   |

Dark questions are factual and respectful. Pick events of public importance: accidents, wars, crimes that changed
something. Never gratuitous detail, never a private individual as the victim, never sexual violence, never a joke about
the dead. Public figures killed in office or in public are fine.

**Playful.** Some questions should make people laugh: absurd wars, failed inventions, animals with jobs, towns that
did something silly. Any category can be playful.

## 4. The place

- **Pick the item for the spot itself**, not for the person, the country or the organisation. For an event, use the
  event's own item if it has a position; otherwise the exact site, building or town the source names.
- **Not the area around it.** The item of a municipality or district has its position somewhere in the middle, often far
  from the town. Take the town or the site.
- **It has a position in Wikidata and in Wikipedia**, and the two agree. The lookup tool tells you.
- **Nothing that moved.** Skip ships still afloat, relocated monuments, travelling exhibitions and clubs that changed
  ground, unless the question is about one fixed spot and the item is that spot.
- **Nothing disputed.** Skip places whose location historians argue about, and spots where naming the country is a
  political statement.
- **Large areas make poor targets.** Skip countries, long rivers and mountain ranges.

Never widen `radiusKm` to cover a position that may be wrong. Find a better item or drop the idea.

`radiusKm` is how far from the centre a pin still counts as spot on. Take it from the place's real extent:

| Place                                | radiusKm       |
| ------------------------------------ | -------------- |
| Building, statue, grave, crash site  | 0 to 0.1       |
| Square, castle, stadium, small ruin  | 0.1 to 0.3     |
| Campus, park, airport, large ruin    | 0.3 to 2       |
| Village or small town                | 1 to 2         |
| City                                 | 5 to 15        |
| Battlefield, island, lake            | half its width |
| A position at sea known only roughly | 10 to 50       |

## 5. The source

- One credible page that says this happened at this place: a museum, a university, a public body, an encyclopedia, a
  serious newspaper or magazine. Wikipedia is fine when the article is solid. Never forums, social media, listicles,
  content farms, AI-written pages or travel agencies.
- **The quote is verbatim**, copied character for character from the page, one or two sentences. It names the place and
  backs the fact in the question. Don't join separate passages or shorten with dots.
- Everything in the question and the explanation must be true and supported, not only the place.

## 6. The explanation

Shown at the reveal, at most 320 characters. Name the place first, then the one fact that makes someone laugh or say
"really?". Every explanation has one: a punchline, a strange detail, what happened next. Numbers alone aren't one.
Don't repeat the question. No facts the source doesn't support.

## 7. Language

Plain international English. Metric units. Use a place's or person's English name when there is one. No US-only
references without explanation.

## 8. Duplicates

Two questions about the same event or the same fact are duplicates, however they are worded. Two different facts about
one city are fine.

## 9. Examples

These famous cases are used as examples, so **they are banned from the pool**: the Titanic, the Eiffel Tower, Waterloo,
the Berlin Wall, Pompeii, Chernobyl, the first Olympic Games, Machu Picchu, the Vasa, Alcatraz, the Hindenburg, the
Wright brothers' first flight, Stonehenge, Napoleon's exile and the assassination of Franz Ferdinand.

**Good**

| Question                                                                               | Frame  | Why it works                                                                       |
| -------------------------------------------------------------------------------------- | ------ | ---------------------------------------------------------------------------------- |
| Where did the Titanic sink?                                                            | world  | Everybody knows the story, few know how close to Canada it was                     |
| Two bicycle makers wanted steady wind for the first powered flight. Where did they go? | world  | The makers are known, the place is not, and "steady wind" is a clue to reason with |
| After losing Europe, Napoleon was shipped to an island to live out his days. Where?    | world  | Most think of the Mediterranean. The point was to put him out of reach             |
| Where in Sweden did the warship Vasa tip over and sink on its first trip?              | Sweden | Funny, fair, and the country is named so the frame gives nothing away              |

**Bad**

| Question                                               | What is wrong                                                   |
| ------------------------------------------------------ | --------------------------------------------------------------- |
| Where was the Battle of Waterloo fought?               | The name is the answer                                          |
| Where is the Eiffel Tower?                             | Pure recall: everyone pins it, nobody talks                     |
| Where in Paris is the Eiffel Tower? (world frame)      | The text says Paris, so the frame must be Paris                 |
| Where did the 1937 airship disaster happen? (US frame) | The frame tells what the text doesn't                           |
| Where was the archduke killed?                         | A stranger can't tell which archduke, or why it matters         |
| Where did the Berlin Wall stand?                       | Named after the place, and a line through a city isn't one spot |
| Where were the first Olympic Games held?               | Ancient or modern? Two places answer it                         |
