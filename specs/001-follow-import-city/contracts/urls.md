# Contract: addresses

```text
/diffhaven/#/                                            landing
/diffhaven/#/demo/v1[?file=<path>&line=<n>]              bundled demo
/diffhaven/#/repo/<owner>/<name>[?file=…]                resolve the default branch, then replace with the pinned form
/diffhaven/#/repo/<owner>/<name>/<commitSha>[?file=…]    pinned snapshot
/diffhaven/#/<owner>/<name>[/pull/<n>[/…]]               what follows github.com in an address; replaced with the pinned form
```

- Each path component and `file` is percent-encoded with `encodeURIComponent`; decoding failure means "invalid link".
- `commitSha` is 40 hexadecimal characters. `line` is a positive integer, otherwise ignored.
- `sail=1` (since 002) means the visitor is on the boat; `file` is then the destination. It works for both city forms.
- `pull=<n>` (since 006) means that the snapshot is the head of this pull request. In the demo it is `1`.
- `view=users` (with `file`) shows who uses the file, `view=start` a first walk. Without them the place is as before.
- Source text, search text and camera data never appear in the address.
- `history.state` holds `{ dh: 1, depth, scrollTop, pose, route }`; `route` marks the view of a journey from above. A missing or foreign state is valid and means defaults.
- `parse(format(place))` equals `place` for every valid path.
- An unknown file in a valid snapshot opens the overview with a message. A vanished commit shows an error with the
  explicit action `Open current version`.
