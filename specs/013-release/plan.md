# Plan: Release 1.0

- `guide/index.html` and `guide/guide.css` are a second entry of the build, so the page gets the policy, the fonts and hashed pictures from the same place as the first. Pictures come from `docs/media`, which the readme uses as well.
- On screens up to 480 px wide the link to the source leaves the first page, because a second row of links would touch the boat. The guide has it.
- **WebKit loses a click.** `.source__chunk` has `content-visibility: auto`. After a return the focus is on "Follow import". WebKit does not focus a button when it is pressed, so the focus moves to the scroller, the chunk is skipped for a moment, and the button is released over nothing. A chunk under the pointer is now always `visible`.
