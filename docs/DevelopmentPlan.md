# TasteTrek Development Practice

## Goal

Use Claude Code on MacBook to build a Chinese web merge game.  
Every day/session ends with a working version deployed to Vercel that can be opened by a real link.

## Technology Choice

- Pure web: HTML + CSS + JavaScript (or Vite + React if preferred)
- No game engine required
- Hosting: Vercel Hobby (free)
- Save: browser localStorage
- Language of the game: Chinese

## Day 1 — Minimum Deployable Version

Create a single page that:

- Shows the title “味觉环游” in large text
- Shows a short subtitle “环球美食合成游戏”
- Has a simple background color or gradient
- Is responsive (looks okay on phone and iPad)
- Can be deployed to Vercel and opened via a public link

Acceptance criteria (agent can verify):

- Open the Vercel link in a browser
- The Chinese title is visible
- No console errors
- Page loads on mobile viewport

## Development Loop (Every Feature)

1. You describe the next small feature to Claude Code.
2. Claude Code implements it.
3. Claude Code runs a local server and opens the browser (or you open it).
4. Verify the feature works.
5. Commit and deploy to Vercel.
6. Confirm the live link still works.

Always keep the game in a playable state.  
Never break the previous deploy for more than a short time.

## Suggested Feature Order

1. Day 1: Title page + Vercel deploy
2. Basic 5×5 board with colored squares
3. Drag and drop two same items to merge
4. Simple generator that spawns items
5. One simple order
6. Local save (localStorage)
7. First city + Chinese item names
8. More merge chains and cities
9. Map / progress screen
10. Polish (sounds, animations, better art)

## Agent-Verifiable Rules

Every feature must have clear, testable behavior:

- “When I drag item A onto item B, they become item C”
- “When I refresh the page, the board is still there”
- “The order disappears after I deliver the required items”
- “The page still works on the Vercel link after deploy”

If Claude Code cannot test it in the browser, the feature is not done.

## Daily Habit

- Start from the live Vercel link (make sure it still works)
- Add one small, verifiable feature
- Deploy again
- Send the link to yourself / wife if it improved

## Notes

- Keep all game text in Chinese from the beginning
- Do not add purchases. 体力 is the one limit, and the 小游戏 always earns more
- Prefer simple, working code over perfect architecture
- The live link is the source of truth
