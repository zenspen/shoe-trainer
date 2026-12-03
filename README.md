# Shoe Trainer — blackjack card-counting practice

A phone-first web app for practicing Hi-Lo card counting and basic strategy. Fake money only.

## Features
- 1–8 deck shoes with a cut card (65/75/85% penetration) and a shoe meter
- Play 1 or 2 hands, with 0–3 bots at the table; bot skill 0 (perfect book) to 5 (disaster), or Mix
- Deal speed 1–10, adjustable mid-hand from the table
- 10-level ladder (Rookie → Legend): level up with exact count-check streaks at the level's speed plus strategy accuracy; level-ups can auto-bump speed, decks and bots
- Hi-Lo running count kept in the background — tap **Peek at count** to see running + true count (peeks are tracked)
- Count checks every 5/10/20 hands: enter your running count and true count, get scored
- Every decision graded against basic strategy for the table rules; **Hint** shows the book play (hinted decisions aren't graded)
- Optional count deviations (Illustrious 18 index plays + insurance at TC ≥ +3)
- Rules: dealer S17/H17, double after split, late surrender, 3:2 or 6:5, split to 4 hands, split aces get one card
- Deck countdown drill: flip 1–3 cards at a time against the clock, with a hidden card and surprise mid-deck checks
- Leaderboard: username + 4-digit PIN; ranks lifetime winnings, level, book %, count %, drill time (D1 `players` table)
- Anonymous usage stats (random id per phone) + admin Usage tab at /admin.html
- Share sheet: native share, copy link, QR code, home-screen install steps (iOS Safari, in-app browsers, Android install prompt)
- Session report: strategy accuracy, count accuracy, average miss, peeks, net, recent misplays
- Basic strategy chart (hard/soft/pairs) in Setup, generated for your current rules
- Installable to the iPhone home screen (manifest + offline service worker)

## Deploy to Cloudflare
```bash
npx wrangler login
npx wrangler deploy
```
Serves at `https://shoe-trainer.workbench-co.workers.dev`. On iPhone, open it in Safari → Share → Add to Home Screen.

## Push to GitHub
```bash
gh repo create shoe-trainer --private --source=. --push
```

Everything lives in `public/index.html` (no build step).

## Feedback
- In-app Feedback button (speech bubble, top right; also in Stats) posts to `/api/feedback`.
- Stored in the D1 database `shoe-trainer-feedback` (binding `DB`), handled by `src/index.js`.
- Read it at `/admin.html` with the admin key (stored in the D1 `config` table, key `admin_key`).
