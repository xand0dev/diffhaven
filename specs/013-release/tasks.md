# Tasks: Release 1.0

A box is ticked only after its check has run. All on 2026-12-25, on this laptop.

- [x] T1301 [FR-1301] One sentence on the first page · **Checked**: seen at 1440×900, 1280×640, 390×844 and 360×640, by night and in Sicily
- [x] T1302 [FR-1302] Guide · **Checked**: `trust.spec.ts`; seen in full on a desktop and a phone
- [x] T1303 [FR-1303] Site map, canonical addresses, JSON-LD · **Checked**: `trust.spec.ts`
- [x] T1304 [FR-1304] A click that WebKit lost after a return · **Checked**: `return.spec.ts` in WebKit failed six times out of six before and passes now
- [x] T1305 [FR-1304] All browser tests · **Checked**: 55 of 55 in Chromium, 51 in WebKit 27.2, 51 in Firefox 162, see below
- [x] T1306 [FR-1305] Forms for issues, `CONTRIBUTING.md`
- [x] T1307 [FR-1302, FR-1303] The published page and the topics of the repository · **Checked**: at the live address for commit `b4e7107`: three looks, a repository and a pull request with three requests each, the guide on four sizes of window

## Tests that fail in other browsers

None of them is a fault of the page.

| Test | WebKit | Firefox | Why |
|---|---|---|---|
| Copying the map and the link, two tests | fails | fails | The driver cannot grant the clipboard. Tried by a separate script instead: both buttons copy in both browsers |
| Typing before the scene is ready | fails | fails | The driver waits for a file that the test holds back for ever |
| By keyboard alone | fails | passes | Safari steps to buttons with Tab only when the setting for it is on |
| Imports that cannot be read | passes | fails | Firefox writes the refused requests to the console, and the test wants it empty |

`public/4d7daa6eac37b928be388aae2530f938.txt` is the key of [IndexNow](https://www.indexnow.org), by which Bing and others learn that an address is new. It is public by design.
