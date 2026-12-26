# Chess Trainer

Chess training for climbing in Chess.com rapid. The first goal is 800, and the app keeps going after that.

**Open it:** https://bryantuwagbale.github.io/chess/

## What's in it

- **Train**: five positions at a time, built around four questions: Safe? Free? Force? Plan? After each answer you can step through what happens next, move by move. Every move gets a short note and a material count.
- **Plans**: what to do after development in the London, King's Indian and Pirc.
- **Play**: an untimed practice bot, from 500 to 1600, that saves every move.
- **Review**: your Chess.com games of the last 7 days are reviewed in the background, newest first, and a game you just finished goes to the front. Older games load when you ask, and the app says first how long that takes. A review looks like Chess.com's: a graph with a dot on every key move, accuracy for both players, and a count for every label, from Brilliant to Blunder. Then every move in plain words: what it did, what it cost, and a picture from daily life to remember it by. The turning points come back as exercises. You can also paste a PGN.
- **Climb**: enter your Chess.com username to fill in your rapid rating, rating chart and last 10 games. Also your goal, how often the clock decides your games, your level for each of the four questions, and accuracy and blunders per game from your reviews.

Once it has loaded, the app works offline, and you can add it to your home screen. It opens with a small pawn that casts a queen's shadow. Motion follows one set of curves (`js/motion.js` and the `--e-*` properties in `index.html`) and turns off with Reduce Motion. Progress is saved in your browser. To move it to another device, use **Climb → Backup**.

Each move you play sounds and feels like what it did: a quiet move, a capture, castling, a promotion, a check, a pin or skewer, a fork, or mate (`js/motif.js` reads it off the board, `js/feel.js` plays it). Sounds are made in the browser with Web Audio and follow the iPhone's silent switch. On Android, each kind vibrates its own pattern. On iPhone, Safari plays its tap feel only when a finger taps a switch control, so the board, the main buttons, the tabs and the question chips each carry an invisible one; the rest of a pattern follows as extra taps, which only some iOS versions allow. Climb → Settings has a row to try each one, and switches to turn Sounds and Haptics off. In Review and in the step-through, swipe across the board to move through the game. The screen stays on during a Play game.

## How a move gets its label

The rules are the ones [Chess.com publishes](https://support.chess.com/en/articles/8572705-how-are-moves-classified-what-is-a-blunder-or-brilliant-etc), as far as they are public. Stockfish reads every position, and what counts is how much of a player's winning chance a move gave away: nothing is Best, up to 2% Excellent, 5% Good, 10% Inaccuracy, 20% Mistake, more is a Blunder. A mistake right after the opponent's own is a Miss. Opening moves are Book as long as the position has a name.

- **Brilliant** is strict on purpose. The move has to be (nearly) the best one and give up a knight or more on purpose, in a way that the next move doesn't simply win back. It may not leave its player worse off, and the game must not be won already without it. When in doubt, it isn't one.
- **Great** is the only good move: every other one would have been a mistake, and taking back doesn't count.
- **Tricky** is a sound move with a threat to which only one answer is good.

Chess.com doesn't publish everything, so a label can differ from theirs now and then. Where Chess.com has its own accuracy for a game, the app shows that one.

## Run it locally

Serve the folder, then open http://localhost:8000:

    python3 -m http.server 8000

## Working on it

The repo root is the app that GitHub Pages serves. How to build, test and ship is in [CLAUDE.md](CLAUDE.md). In short: `python3 tools/build.py` stamps the version, `python3 tests/run.py` runs every test at iPhone size, and pushing to `main` ships.

## Credits

- Positions and puzzles: the [Lichess open database](https://database.lichess.org/), CC0.
- Names of openings, for the Book label: the [Lichess chess-openings list](https://github.com/lichess-org/chess-openings), CC0.
- Game review: [Stockfish 18](https://github.com/official-stockfish/Stockfish) as [Stockfish.js](https://github.com/nmrugg/stockfish.js), GPLv3, unchanged in `engine/` with its license.
- Chess pieces: Colin M.L. Burnett, CC BY-SA 3.0.
- Font: Archivo, SIL Open Font License, loaded from Google Fonts. The tests use a copy in `tests/fixtures/`.
- Icons: [Material Symbols](https://github.com/google/material-design-icons) by Google, Apache License 2.0 (paths in `js/icons.js`).
- Rating points per hour in Review: Southwick et al., *Psychological Science*, 2026.
