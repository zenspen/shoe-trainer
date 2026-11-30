# Shoe Trainer — blackjack card-counting practice

A phone-first web app for practicing Hi-Lo card counting and basic strategy. Fake money only.

## Features
- 1–8 deck shoes with a cut card (65/75/85% penetration) and a shoe meter
- Play 1 or 2 hands, with 0–3 bots at the table (bots play perfect basic strategy)
- Hi-Lo running count kept in the background — tap **Peek at count** to see running + true count (peeks are tracked)
- Count checks every 5/10/20 hands: enter your running count and true count, get scored
- Every decision graded against basic strategy for the table rules; **Hint** shows the book play (hinted decisions aren't graded)
- Optional count deviations (Illustrious 18 index plays + insurance at TC ≥ +3)
- Rules: dealer S17/H17, double after split, late surrender, 3:2 or 6:5, split to 4 hands, split aces get one card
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
