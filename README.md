# makefun-racing-game

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/atu098/makefun-racing-game/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/atu098/makefun-racing-game/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

Aurora Ring GP is a top-down circuit racer that runs entirely in the browser from static files: three laps of a hand-drawn sunset coastal circuit, six cars with distinct pace and grip, corners that reward braking early, a handbrake for the hairpin, live position / lap / speed readouts, a minimap, and a chequered-flag finish with full results. Drive with the arrow keys or WASD (Space is the handbrake); on-screen pedals appear on touch devices. No build step, no network requests, no libraries — the game is plain HTML, CSS and ES modules under `game/`, and `main.ts` hands it in with the vendored make.fun dossier library.

## Run it

```sh
node serve.ts
# then open http://localhost:8080 in a desktop browser
# (hand-in check: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts)
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=pnktmp6s&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
