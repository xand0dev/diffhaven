# Port

The software of a small northern harbour: four piers, three ferries and one departure board.

It answers three questions every morning. Is it safe to sail? Which boat is next? Where should people stand?

## Where things are

| Folder | What happens there |
|---|---|
| `src/harbor` | dispatch, berths, tide and quay work |
| `src/transit` | ferries, timetable, routes, seats and delays |
| `src/signals` | lights, fog and the horn |
| `src/board` | the split-flap board in the hall |
| `src/shared` | time and small arithmetic |
| `data` | timetable, vessels and berths |
| `docs` | for people on the pier |
| `tests` | small checks, no framework |

## A good first walk

Open `src/harbor/dispatch.ts`. It decides what the voice on the pier says. Follow `nextFerry` across the water to see
how a boat is chosen.

There are no accounts, no network and no dates. A timetable only needs minutes after midnight.
