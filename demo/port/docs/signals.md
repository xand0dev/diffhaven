# Lights and sounds

A light is known by its rhythm, not by its colour. Every beacon in the harbour is described in
`src/signals/beacons.ts` in the form a chart uses.

- **Harbour Light**, `Fl(2) W 10s`: two flashes, then a long dark.
- **Outer Mole**, `Fl(1) W 4s`: short and steady. Turn before it, not after.
- **Skerry North**, `Fl(3) W 15s`: three flashes. There is rock on both sides.

## Horn

| Visibility | Horn | Sailings |
|---|---|---|
| over 2000 m | silent | all |
| 400 to 2000 m | one long blast a minute | all, slowly |
| under 400 m | two long blasts a minute | none |

The limits are constants in `src/signals/fog.ts`. Change them only with the harbour master in the room.
