---
name: verify
description: Stamp the build and run the Chess Trainer test suite at iPhone size (the owner's iPhone 17 Pro Max Home Screen app, 440x956), including a walk through every screen that fails on errors and cut-off text. Use before every ship, after any change, and whenever asked to verify, test or check the app.
---

# Verify

Runs every test the way the owner uses the app: an iPhone 17 Pro Max Home Screen app, 440x956 CSS pixels at 3x,
62px status bar, 34px home indicator. The games and answers are saved and made up, so nothing touches the network. Reviews run the real Stockfish
from `engine/` with a hundredth of the work. Work from
the repo root.

## 1. Tools (once per session)

Check each; install only what's missing.

- Playwright for Python: `python3 -c "import playwright"`. Missing: `pip install playwright` (if pip refuses with
  "externally managed", add `--break-system-packages`).
- A Chromium: `python3 -c "from playwright.sync_api import sync_playwright as s; p = s().start(); p.chromium.launch(args=['--no-sandbox']).close(); p.stop()"`.
  If that fails and there's no `/usr/bin/google-chrome`, run `python3 -m playwright install chromium`, or set
  `CHROME=/path/to/chrome`.
- Node 18 or later: `node --version`.
- WebKit, Safari's engine (optional): `which WebKitWebDriver Xvfb` and `python3 -c "import selenium"`. Missing: try
  `sudo apt-get install -y --no-install-recommends webkit2gtk-driver xvfb` (without `sudo` when already root) and
  `pip install selenium`. If installing isn't possible, carry on; the runner skips WebKit and you say so in the report.

## 2. Stamp the build

`python3 tools/build.py` prints the version. "(new)" means files changed since the last stamp; that's expected after
an edit and must be committed with it.

## 3. Run the tests

`python3 tests/run.py`

The full run takes about 5 minutes (longer on a slow machine), so give the command a 10-minute timeout, or start it
in the background and wait for it to finish. It can also run in parts: `-k unit`, `-k flows`, `-k screens`, `-k opening`,
`-k touch`, `-k feel`, `-k motion`, `-k review`, `-k sw`, `-k webkit`. While iterating, `python3 tests/run.py --quick` takes under
a minute, but a ship needs the full run.

`-k screens` goes through every screen of the five tabs, about 200 of them, in under a minute. After a change to one tab,
`python3 tests/browser/test_screens.py climb` looks at that tab alone.

## 4. Read the result

The last line counts passed, failed and skipped. Each `FAIL` line names the check that failed and what it got. Full
logs are in `tests/out/<name>.log`, screenshots in `tests/out/`. For a screen, the line says which text is cut off, by
what and by how many pixels; its picture is `tests/out/screens_<tab>_<number>_<name>.png`. Look at the pictures of the
screens you changed too: a test only finds what it was told to look for. Fix the cause in the app, not the test, unless the
test is wrong; then rerun that part with `-k` before the full run.

## 5. Report

Say how many passed, failed and were skipped, the version from step 2, and anything skipped and why (for example
"WebKit not installed"). Don't call it verified unless every test passed.
