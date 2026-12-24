# Chess Trainer

Chess training for climbing in Chess.com rapid. The first goal is 800, and the app keeps going after that.

**Open it:** https://bryantuwagbale.github.io/chess/

## What's in it

- **Train**: five positions at a time, built around four questions: Safe? Free? Force? Plan? After each answer you can step through what happens next, move by move. Every move gets a short note and a material count.
- **Plans**: what to do after development in the London, King's Indian and Pirc.
- **Play**: an untimed practice bot, from 500 to 1600, that saves every move.
- **Review**: every Chess.com game from the last two months is reviewed in the background, newest first. The list shows 10 at a time; the bar above the tabs shows 10 more, all of them, or older months from Chess.com. Each move gets a label from Best to Blunder, with accuracy for both sides and a graph of your winning chances. The turning points come back as exercises. You can also paste a PGN.
- **Climb**: enter your Chess.com username to fill in your rapid rating, rating chart and last 10 games. Also your goal, how often the clock decides your games, your level for each of the four questions, and accuracy and blunders per game from your reviews.

Once it has loaded, the app works offline, and you can add it to your home screen. Motion follows one set of curves (`js/motion.js` and the `--e-*` properties in `index.html`) and turns off with Reduce Motion. Progress is saved in your browser. To move it to another device, use **Climb → Backup**.

Moves, captures, checks and answers have sounds, made in the browser with Web Audio; they follow the iPhone's silent switch. On Android, moves also vibrate. On iPhone, Safari plays its tap feel only when a finger taps a switch control, so the board, the main buttons, the tabs and the question chips each carry an invisible one (`js/feel.js`). Taps buzz there; drags don't. Sounds and Haptics can be turned off in Climb. In Review and in the step-through, swipe across the board to move through the game. The screen stays on during a Play game.

## Run it locally

There's no build step. Serve the folder, then open http://localhost:8000:

    python3 -m http.server 8000

## Credits

- Positions and puzzles: the [Lichess open database](https://database.lichess.org/), CC0.
- Chess pieces: Colin M.L. Burnett, CC BY-SA 3.0.
- Font: Archivo, SIL Open Font License, loaded from Google Fonts.
- Icons: [Material Symbols](https://github.com/google/material-design-icons) by Google, Apache License 2.0 (paths in `js/icons.js`).
- Rating points per hour in Review: Southwick et al., *Psychological Science*, 2026.
