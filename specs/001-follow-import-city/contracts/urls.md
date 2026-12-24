# Contract: addresses

```text
/diffhaven/#/                                            landing
/diffhaven/#/demo/v1[?file=<path>&line=<n>]              bundled demo
/diffhaven/#/repo/<owner>/<name>[?file=…]                resolve the default branch, then replace with the pinned form
/diffhaven/#/repo/<owner>/<name>/<commitSha>[?file=…]    pinned snapshot
```

- Each path component and `file` is percent-encoded with `encodeURIComponent`; decoding failure means "invalid link".
- `commitSha` is 40 hexadecimal characters. `line` is a positive integer, otherwise ignored.
- `sail=1` (since 002) means the visitor is on the boat; `file` is then the destination. It works for both city forms.
- Source text, search text and camera data never appear in the address.
- `history.state` holds `{ dh: 1, depth, scrollTop, pose, route }`; `route` marks the view of a journey from above. A missing or foreign state is valid and means defaults.
- `parse(format(place))` equals `place` for every valid path.
- An unknown file in a valid snapshot opens the overview with a message. A vanished commit shows an error with the
  explicit action `Open current version`.
