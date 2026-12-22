# Chess Trainer

Chess training for climbing in Chess.com rapid. The first goal is 800, and the app keeps going after that.

**Open it:** https://bryantuwagbale.github.io/chess/

## What's in it

- **Train**: five positions at a time, built around four questions: Safe? Free? Force? Plan? After each answer you can step through what happens next, move by move. Every move gets a short note and a material count.
- **Plans**: what to do after development in the London, King's Indian and Pirc.
- **Play**: an untimed practice bot, from 500 to 1600, that saves every move.
- **Review**: load your recent Chess.com games by username, or paste a PGN, to find the moves that decided them. Those positions come back as exercises.
- **Climb**: enter your Chess.com username to fill in your rapid rating, rating chart and last 10 games. Also your goal, and how often the clock decides your games.

Once it has loaded, the app works offline, and you can add it to your home screen. Progress is saved in your browser. To move it to another device, use **Climb → Backup**.

## Run it locally

There's no build step. Serve the folder, then open http://localhost:8000:

    python3 -m http.server 8000

## Credits

- Positions and puzzles: the [Lichess open database](https://database.lichess.org/), CC0.
- Chess pieces: Colin M.L. Burnett, CC BY-SA 3.0.
- Font: Archivo, SIL Open Font License, loaded from Google Fonts.
- Icons: [Material Symbols](https://github.com/google/material-design-icons) by Google, Apache License 2.0 (paths in `js/icons.js`).
- Rating points per hour in Review: Southwick et al., *Psychological Science*, 2026.
