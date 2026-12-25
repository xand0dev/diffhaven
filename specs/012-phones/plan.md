# Plan: Phones

A phone draws in tiles. For every picture that a frame begins, it fetches the old content from memory, and writes the new one back,
however small the picture is. Aboard in Sicily a frame had 47 pictures on the lowest step: 20 for the wake, 12 for the waves,
11 for the glow. A laptop does not notice.

| Change | Where |
|---|---|
| Sixteen pieces of a Fourier transform are put together in one pass, not four | `harbour/fourier.ts` |
| Waves and wake are summed up over two frames. The hull is pressed into the water where the boat will be when the picture is shown | `harbour/ocean.ts`, `harbour/wake.ts` |
| The light on the bottom of the sea rests in every other frame | `sicily/caustics.ts` |
| The glow begins with a quarter of the picture | `picture.ts` |
| Old content and finished samples are given up, so that no memory is read or written for them | `screen.ts`, `picture.ts` |
| No picture of the city for the varnish, one picture of shadows, a coarser mesh of the sea | `THRIFTY` in `quality.ts` |
| Frames that come sooner than 10.5 ms after the last one are left out | `stage.ts` |

`THRIFTY` holds for every phone and for weak cards in computers. Others keep `LADDER`.
