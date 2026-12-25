# Lexicon

**This repo is public.** No hostnames, saved words or database contents in code, commits, PRs or this file.

A local-first vocabulary app for discovering, saving, and mastering words. Every device syncs to one central database on the Mac mini.

## Stack

- **React 19** + TypeScript, bundled with **Vite** (port 3000)
- **React Router v7** (client-side routing via `<BrowserRouter>`)
- **Zustand** for state (persisted to localStorage: `lexicon-words`, `lexicon-lists`)
- **TanStack Query** for API caching
- **Framer Motion** for animations
- **Node + `node:sqlite`** for the sync server (no dependencies, Node runs the TypeScript directly)
- **CSS Modules** (scoped `.module.css` per component), no Tailwind
- **Lucide React** for icons
- **Free Dictionary API** (`dictionaryapi.dev`), no API key needed

## Project layout

```
src/
  components/   # Reusable UI (WordCard, SearchModal, Shell, etc.)
  pages/        # Route-level pages (DiscoverPage, SavedPage, PracticePage)
  stores/       # Zustand stores (wordStore, listStore, searchStore)
  hooks/        # Custom hooks (useWordLookup, useAudioPlayer)
  lib/          # Utilities (api.ts, wotd.ts, quiz.ts)
  types/        # TypeScript interfaces
  index.css     # Global theme variables and base styles
server/
  server.mts    # Serves the built site and the API
  sync.mts      # POST /api/sync and the SQLite database
  test/         # The server's tests
test/           # The page and sync, against the real server and a pretend dictionary
```

## Commands

```bash
npm run dev          # Start dev server (localhost:3000), with its own test database in .data/
npm run build        # Type-check + production build (tsc -b && vite build)
npm run validate     # Types, lint, formatting and all the tests
npm run typecheck    # Types only (tsc -b)
npm test             # Server tests (node --test), then the page's (Vitest)
npm run lint         # Oxlint (npm run lint:fix fixes what it can)
npm run format       # Prettier
npm run deploy       # Build, then copy the site to ~/Sites/lexicon/www and the server to ~/Sites/lexicon (see Hosting)
```

## Hosting

- Live on the tailnet, port 8452 (the full address is on the Springboard tile under Learning)
- Deploys and the LaunchAgent use devkit (`~/Documents/development/projects/devkit`, private; tools on PATH in `~/.local/bin`). Moved onto it 2026-12-07
- LaunchAgent `com.webdevmario.lexicon` (template in `scripts/launchd/`; install or reinstall with `install-agent com.webdevmario.lexicon`) runs `~/Sites/lexicon/server.mts` on 127.0.0.1:5590; `tailscale serve --bg --https=8452 http://127.0.0.1:5590` adds HTTPS. Logs: `~/Library/Logs/lexicon/serve.log`
- `server.mts` gives extensionless unknown paths `index.html`, so BrowserRouter deep links like `/saved` work
- Deploy: `npm run deploy` from main; it prints the bundle name. If `server/` changed, restart: `launchctl kickstart -k gui/$(id -u)/com.webdevmario.lexicon`. Hard-reload and compare the bundle with `curl -s http://127.0.0.1:5590/`
- Database: `~/Library/Application Support/lexicon/lexicon.db`. There are no accounts: everyone who can open the site on the tailnet shares one collection
- Backups: nightly by `com.app-backups` to `~/Backups/lexicon/`, then into the offsite image

## Architecture notes

- `@/` path alias maps to `src/` (configured in vite.config.ts and tsconfig)
- Routing is in `App.tsx`. Search is a modal overlay in `Shell.tsx`, opened through `useSearchStore().open(word?)` from anywhere. A `/search?q=word` deep link opens the modal and replaces the URL with `/`
- `Shell.tsx` owns the nav (sidebar on desktop; top bar + bottom tab bar at ≤720px) and the ⌘K shortcut
- Word data flows: `useWordLookup(word)` (or `useQueries` with `wordQueryOptions`) → TanStack Query → `fetchWord()` (lib/api.ts) → dictionary API
- `fetchWord` caches definitions in localStorage (`lexicon-def:<word>`), runs at most 3 requests at once and retries 429s. dictionaryapi.dev rate-limits after ~20 quick requests
- Word of the day picks from `CURATED_WORDS` in `lib/wotd.ts` by local date. Every word there must exist in dictionaryapi.dev (check with curl before adding)
- Saved words live in `wordStore.ts`; word lists in `listStore.ts` (both Zustand + localStorage persist)
- Sync (`lib/sync.ts`, `lib/syncDocs.ts`): the stores still read and write localStorage, so the app works offline. The collection is split into small documents (`word/…`, `quiz/…`, `list/…`, `member/…`); `lexicon-sync` in localStorage holds what the database had at the last sync, and each sync sends the difference and applies what other devices changed. Runs on load, 400 ms after a change, on focus, on reconnect, and every 30 s while visible. Same document changed on two devices: the last to sync wins
- A new saved field must be added to `toDocs` in `syncDocs.ts` or it won't sync (and is lost when that word is updated from another device)
- A device's first sync merges both sides and deletes nothing. The same happens if its saved words go missing or the database is replaced
- Dark theme with violet accent, all colors via CSS custom properties in `index.css`

## Code standards

Rules: `~/Documents/claude/projects/code-standards/core.md`. Prettier (110 characters) and Oxlint use the shared settings.
`npm run validate` passes before every commit, and GitHub runs it plus the build on every PR.

- Everything saved in the browser goes through `lib/storage.ts`, which never throws. With no room left it drops cached definitions
  first, then carries on from memory, and `SyncNotice` says so if the Mac can't be reached either.
- `saveState` in `sync.ts` must never save newer sync state beside older words: the next visit would read the missing words as
  deleted and delete them everywhere.
- One key the server refuses blocks every later sync from that device, so `lib/exportFile.ts` checks an import before it's saved.

## Style conventions

- CSS Modules only, one `.module.css` per component, no inline styles except dynamic values
- Use existing CSS variables (`--bg-card`, `--accent`, `--space-md`, etc.), never hardcode colors or spacing
- Fonts: `--font-display` (DM Serif Display) for headings, `--font-body` (General Sans) for UI, `--font-mono` (JetBrains Mono) for code/technical
- Animations: Framer Motion with the standard ease `[0.16, 1, 0.3, 1]`
- Icons: Lucide React, size 14-20, strokeWidth 2

## Design preferences

- Minimalistic, favor clean whitespace over dense information
- Word cards in saved view show just the word, nothing else
- Search is a modal overlay, not a page, triggered from sidebar or ⌘K
- Lists (Liked Words, Favorites, Interesting Words + custom) are a first-class concept on the Saved page

## Open work

Updated 2026-12-24.

Proposed improvements, waiting on Mario to pick (none built yet):

1. **Spaced-repetition practice.** Replace the 5-question random quiz with due-based review (SM-2 or Leitner boxes per word: next-due date, interval, ease). Practice shows "N due today", then a session of due words; mastery derives from the interval. Keeps the multiple-choice formats, adds a "type the word" recall format.
2. **Better word of the day.** Bigger curated pool (300+, all verified against the API) tagged by difficulty, skip words already saved, and a "seen" history so Explore stops repeating. Optional: a "why this word" line from the etymology.
3. **Offline and speed.** Persist the TanStack cache (already partly done via the localStorage definition cache), add a PWA manifest + service worker so it installs to the phone home screen and works offline for saved words.
4. **Lists polish.** Put the open list in the URL (`/saved/:listId`) so back and deep links work; remove a word from a list inside the list view; drag to reorder.
5. **Saved view.** CLAUDE.md says saved cards show just the word, but rows show the first definition. Decide which one Mario wants.

Code standards are done ([PR #6](https://github.com/webdevmario/lexicon/pull/6), 2026-12-24): formatting, lint, checks on GitHub,
clear messages when something fails, and tests for the page and sync. Dependencies are up to date (2026-12-24).
