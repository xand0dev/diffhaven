# Feature Specification: Any Frame

**Status**: Implemented · **Date**: 2026-12-25

## Why

Two complaints from the first weeks. A picture taken at a random moment aboard was often a bad one: the camera went through a
bridge, the boat stood dead in the middle or was cut off, a wall filled the frame. And the page stuttered and looked coarse in a
large window: under load it froze for a second or two at every change of quality, then showed a picture enlarged by the browser.

## User scenarios

1. **Take a picture at any moment.** A visitor aboard presses `P`, or the camera button, and gets a PNG without the interface that
   works as a wallpaper. On a screen narrower than 480 px the button is shown only aboard.
2. **Sail in a large window on a busy machine.** The ride stays smooth. The picture gets a little softer, never blocky, and comes
   back when the machine is free.
3. **Open the page on an ordinary 1080p monitor.** Edges, planks and water look calm, not grainy.

## Requirements

- **FR-1001** Aboard, the eye never passes through a bridge: it follows the way of the boat and goes under the arch.
- **FR-1002** The eye stays over open water. Where it has to pass over a quay or a pier it is above whatever stands there, and no shelter of a pier hides the boat.
- **FR-1003** The boat stands off the middle with room before the bow, and the whole hull is in the picture.
- **FR-1004** The eye moves without jumps.
- **FR-1005** A photo is taken from the scene as it is: at least 3,840 px along the longer side on a desktop, as fine as the screen on a phone, without interface and without a request to any server.
- **FR-1006** Every hour of every look has its own contrast and light.
- **FR-1007** Under load the number of drawn pixels falls first and in small steps, then the mirror, the crowd and the wake. The route and the selection never degrade.
- **FR-1008** A change of quality does not stop the picture. On a graphics card no change makes shaders be built anew.
- **FR-1009** The canvas keeps the resolution of the screen. A picture with fewer pixels is enlarged and sharpened by the page.
- **FR-1010** A browser that limits its own frame rate does not get a poorer picture for it.
- **FR-1011** Patterns finer than a pixel are averaged. They do not turn into dots.

## Success criteria

- **SC-1001** On simulated rides through two plans, on a wide and an upright screen: the eye is never inside a bridge; it is within a metre of a quay for less than 2 % of the time; the hull is cut in less than 1 % of the frames, 5 % on an upright screen.
- **SC-1002** With frames that seem slow, the way down through all steps and back has no frame longer than 60 ms on the reference laptop.
- **SC-1003** Median frame below 16.7 ms at 1728×1000 on a screen with fine pixels, in all looks.

## Out of scope

Temporal anti-aliasing; a gallery; sending a photo anywhere.
