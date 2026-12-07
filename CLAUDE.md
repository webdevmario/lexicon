# Lexicon

A local-first vocabulary app for discovering, saving, and mastering words.

## Stack

- **React 19** + TypeScript, bundled with **Vite** (port 3000)
- **React Router v7** (client-side routing via `<BrowserRouter>`)
- **Zustand** for state (persisted to localStorage: `lexicon-words`, `lexicon-lists`)
- **TanStack Query** for API caching
- **Framer Motion** for animations
- **CSS Modules** (scoped `.module.css` per component) — no Tailwind
- **Lucide React** for icons
- **Free Dictionary API** (`dictionaryapi.dev`) — no API key needed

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
```

## Commands

```bash
npm run dev          # Start dev server (localhost:3000)
npm run build        # Type-check + production build (tsc -b && vite build)
npm run typecheck    # Type-check only (tsc --noEmit)
npm run lint         # ESLint with auto-fix
npm run format       # Prettier
npm run deploy       # Build, then devkit's deploy-static copies it to ~/Sites/lexicon (see Hosting)
```

## Hosting

- Live on the tailnet: https://shady-mac-mini.taila545c3.ts.net:8452 (Springboard tile under Learning)
- Deploys and the LaunchAgent use devkit (`~/Documents/development/projects/devkit`, private; tools on PATH in `~/.local/bin`). Moved onto it 2026-12-07
- LaunchAgent `com.webdevmario.lexicon` (template in `scripts/launchd/`; install or reinstall with `install-agent com.webdevmario.lexicon`) runs devkit's `serve-spa 5590 ~/Sites/lexicon` on 127.0.0.1:5590; `tailscale serve --bg --https=8452 http://127.0.0.1:5590` adds HTTPS. Logs: `~/Library/Logs/lexicon/serve.log`
- `serve-spa` gives extensionless unknown paths `index.html`, so BrowserRouter deep links like `/saved` work. Plain `python3 -m http.server` would 404 them. (It replaced this repo's `scripts/serve.py`, same behavior.)
- Deploy: `npm run deploy` from main; it prints the bundle name. Hard-reload and compare it with `curl -s http://127.0.0.1:5590/`
- Data is per-origin localStorage: the tailnet site and localhost:3000 have separate word collections. Use Saved → Export/Import to move them (exports include lists)

## Architecture notes

- `@/` path alias maps to `src/` (configured in vite.config.ts and tsconfig)
- Routing is in `App.tsx`. Search is a modal overlay in `Shell.tsx`, opened through `useSearchStore().open(word?)` from anywhere. A `/search?q=word` deep link opens the modal and replaces the URL with `/`
- `Shell.tsx` owns the nav (sidebar on desktop; top bar + bottom tab bar at ≤720px) and the ⌘K shortcut
- Word data flows: `useWordLookup(word)` (or `useQueries` with `wordQueryOptions`) → TanStack Query → `fetchWord()` (lib/api.ts) → dictionary API
- `fetchWord` caches definitions in localStorage (`lexicon-def:<word>`), runs at most 3 requests at once and retries 429s. dictionaryapi.dev rate-limits after ~20 quick requests
- Word of the day picks from `CURATED_WORDS` in `lib/wotd.ts` by local date. Every word there must exist in dictionaryapi.dev (check with curl before adding)
- Saved words live in `wordStore.ts`; word lists in `listStore.ts` (both Zustand + localStorage persist)
- Dark theme with violet accent — all colors via CSS custom properties in `index.css`

## Style conventions

- CSS Modules only — one `.module.css` per component, no inline styles except dynamic values
- Use existing CSS variables (`--bg-card`, `--accent`, `--space-md`, etc.) — never hardcode colors or spacing
- Fonts: `--font-display` (DM Serif Display) for headings, `--font-body` (General Sans) for UI, `--font-mono` (JetBrains Mono) for code/technical
- Animations: Framer Motion with the standard ease `[0.16, 1, 0.3, 1]`
- Icons: Lucide React, size 14-20, strokeWidth 2

## Design preferences

- Minimalistic — favor clean whitespace over dense information
- Word cards in saved view show just the word, nothing else
- Search is a modal overlay, not a page — triggered from sidebar or ⌘K
- Lists (Liked Words, Favorites, Interesting Words + custom) are a first-class concept on the Saved page

## Open work

Updated 2026-11-28 (revival pass: bug fixes, phone layout, tailnet hosting).

Proposed improvements, waiting on Mario to pick (none built yet):

1. **Spaced-repetition practice.** Replace the 5-question random quiz with due-based review (SM-2 or Leitner boxes per word: next-due date, interval, ease). Practice shows "N due today", then a session of due words; mastery derives from the interval. Keeps the multiple-choice formats, adds a "type the word" recall format.
2. **Better word of the day.** Bigger curated pool (300+, all verified against the API) tagged by difficulty, skip words already saved, and a "seen" history so Explore stops repeating. Optional: a "why this word" line from the etymology.
3. **Offline and speed.** Persist the TanStack cache (already partly done via the localStorage definition cache), add a PWA manifest + service worker so it installs to the phone home screen and works offline for saved words.
4. **Lists polish.** Put the open list in the URL (`/saved/:listId`) so back and deep links work; remove a word from a list inside the list view; drag to reorder.
5. **Saved view.** CLAUDE.md says saved cards show just the word, but rows show the first definition. Decide which one Mario wants.

Known gaps: Export/Import was not clicked through in a browser after the 11-28 change that adds lists to the export (type-checked only). No tests in the repo.
