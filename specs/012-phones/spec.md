# Feature Specification: Phones

**Status**: Implemented, waiting for numbers from real devices · **Date**: 2026-12-25

## Why

On a Poco X8 Pro, a fast phone (Mali-G720, 120 Hz), the page stutters badly. Fewer pixels did not help it.

## Requirements

- **FR-1201** On phones and weak graphics cards a frame begins at most half as many pictures as before. Their number does not depend on the size of the screen, so the steps of quality could not lower it.
- **FR-1202** On a screen of 120 Hz a phone draws 60 even frames a second.
- **FR-1203** A phone keeps some room below what it can just manage, and does not test its limit again and again.
- **FR-1204** The boat, its wake and the sea look the same as before at the size of a phone.
- **FR-1205** `?stats` before the `#` shows frames a second, the longest frame, the time of the script, the quality and the name of the graphics card. Nothing leaves the page.
- **FR-1206** A strong desktop card draws what it drew before.

## Success criteria

- **SC-1201** 60 frames a second aboard on the phone of the report. **Not measured yet.**
