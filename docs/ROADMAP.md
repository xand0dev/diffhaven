# Roadmap

Built so far: [the city](../specs/001-follow-import-city/spec.md), [the boat](../specs/002-sail-the-harbour/spec.md),
[the detail](../specs/003-detail-the-harbour/spec.md), [the water](../specs/004-real-water/spec.md),
[the blocks](../specs/005-rebuild-in-blocks/spec.md), [the pull request map](../specs/006-pull-request-map/spec.md),
[Sicily](../specs/008-sicily-by-day/spec.md), and a badge that leads into the project's own city. The [status](STATUS.md) says what is
live. Everything below is open. "Requests" counts GitHub API calls.

## P0, most useful next

| Item | Value | Requests | Risk | Acceptance test |
|---|---|---|---|---|
| A link in every pull request | An action writes the map's link and the forgotten places under each pull request | 0 in the browser | noise in reviews | Says nothing when nothing was forgotten; one comment, updated |
| Imports of more languages | Python and Go have the same need | 0 | invented relations | Fixture projects resolve with zero false links; doubtful ones stay unresolved |

## P1

| Item | Value | Requests | Risk | Acceptance test |
|---|---|---|---|---|
| Drafting table | The same view as an architectural drawing; explains the plan and prints well | 0 | two looks drift apart | Toggle in any state: pose and selection unchanged, no new geometry |
| Daylight for those who like it light | The look that opens first follows the light or dark setting of the system | 0 | two first impressions to keep good | Decides the first visit only; a choice of the visitor and `?theme` win |
| Ferry with a timetable | A queue gathers and thins; gives the harbour a clock. Today's ferry only passes by | 0 | reads as real activity | Queue length follows the timetable from a seed; legend calls it simulation |
| One change | Paths of one commit lit, each opens its source | 1 per commit | the file list may be cut | Marked set equals the API list; partial lists are labelled |
| Vertical tour | A short automatic pass for 9:16 video | 0 | fights with manual control | Any input stops it without a jump; same path every run |
| No interface | Clean frames for recording | 0 | visitor gets stuck | Escape always restores the interface |
| Open a grouped building | Its files get their own plots | 0 | plots move | Other plots keep their positions |

## P2

| Item | Value | Requests | Risk | Acceptance test |
|---|---|---|---|---|
| Snapshot scrubbing | Watch a project grow | 2 per snapshot, on demand | unstable plots, quota | Unchanged paths keep plots across two snapshots |
| Compare two branches | The map before a pull request is opened | 2 | renames | Added, removed and changed match the compare answer |
| Authors on request | Who to ask about a file | 1 per file | mistaken for activity | Shown only after a click, with the range it covers |
| More transport | Trams for very long routes | 0 | decoration | Shorter median journey on a 1,200-building city |

Not planned: accounts, private repositories, OAuth, multiplayer, a paid backend.
