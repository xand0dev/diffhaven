# Feature Specification: Districts

**Status**: Implemented · **Date**: 2026-12-25

## Why

Three complaints after the last feature. A change of look still stopped the page for seconds. The water repeated itself and looked
like a texture, most of all from high above. And a large project became one square block of equal houses, dull to sail around.

## User scenarios

1. **Open a large project.** A visitor sees a town with canals, gardens, a shipyard, docks and a fishing village, and can tell from
   afar which part is which. Sailing past, something new comes every few hundred metres.
2. **Change the look on an ordinary laptop.** The boat sails on while the new city is made, and the edge of the change passes.
3. **Look from high above.** The sea has currents, gusts and smooth lanes. No tile can be seen to repeat.
4. **Open the page on a weak graphics card.** The first seconds are already smooth. The picture is softer, not slower.

## Requirements

- **FR-1101** A folder with many files is divided into quarters along its own folders. Narrow canals run between quarters of one district, wide water between districts.
- **FR-1102** A quarter has a character that follows from its files: source code is a town, documents are gardens, tests a shipyard, resources docks, examples a fishing village; root files stand around a market. A character is given only where such files are more common than in the rest of the project.
- **FR-1103** Characters differ in streets, squares, planting, shore, paving and colours. Neighbours never share a colour family.
- **FR-1104** The main square of a district has a landmark that is seen from afar. It stands for no file, and the legend says so.
- **FR-1105** Every building can be reached from a pier on foot. A quarter without a pier of its own is served by a neighbour, and names on screen say so.
- **FR-1106** The plan is still a pure function of the snapshot. The same commit gives the same city.
- **FR-1107** A new look is built and its shaders are compiled in small steps while the old one is drawn. With reduced motion the change is one cut, made when the new look is ready.
- **FR-1108** Only what is in view is drawn. Far things have fewer triangles.
- **FR-1109** The first quality is guessed from the name of the graphics card and corrected by measuring within seconds.
- **FR-1110** Waves, gusts and currents do not repeat visibly from any height that the camera can reach.

## Success criteria

- **SC-1101** Changing the look of a project of 3,000 files, with shaders that the machine has never seen: no stop longer than 0.4 s on the reference laptop.
- **SC-1102** At most 220 draw calls for a frame in every look.
- **SC-1103** Sicily aboard draws at most a third of the triangles it drew before.

## Out of scope

Districts that mean something about the quality of code; streets for cars; loading parts of a city from a server.
