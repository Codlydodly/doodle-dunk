# Doodle Dunk

A floppy-man battle royale for phones. A cardboard wall is coming, and you have four awkward keys (Q, W, O, P) to bend your man into the shape of the hole. In battle royale everyone gets the same wall and starts on 100 health. Every point your fit is below 100% costs one health, zero means you are dunked, and the last one standing wins. Up to 12 players, joining with a four-letter code. Bots can fill the gaps.

Run it with `node server.js` (Node 16 or newer, nothing to install), or host it free:

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/Codlydodly/doodle-dunk)

- `public/index.html`: the game each phone runs
- `public/body.js`: the man's skeleton, the poses and the scoring
- `public/room.js`: the rules of a battle royale room, and the bots
- `server.js`: serves the page and connects the phones

Games live in memory, so restarting the server ends any game in progress.
