# GameMatch

**Swipe through games like a dating app, save the ones you like, and see how well any game fits your taste.**

Live at **[playgamematch.vercel.app](https://playgamematch.vercel.app)**.

GameMatch shows one game at a time as a trading card. Swipe right (or press **Save**) to keep it, swipe left (**Pass**) to skip it. The games you save become your taste, and every game then shows a match percentage: how close it is to the games you liked. The whole site is styled like a glitchy early-2000s computer, with pixel fonts, neon and Windows-2000 windows.

## Features

- **Swipe deck**: a shuffled deck of games. Drag, flick or use the buttons. Passed games stay out of the deck, saved games go to your library.
- **Your match**: once you have saved 3 games, each game shows how well it fits your taste, from its tags, genres and mood scores (see [How the match works](#how-the-match-works)).
- **Browse**: search and filter every game by genre, players, tags, Metacritic score, year and hardware ("will it run on my laptop?"), and sort by score, year, name, RAM or our mood scores.
- **Library**: the games you saved, as a stack of cards.
- **Accounts**: sign up with email and password, or sign in through Steam. Saved games belong to your account.
- **Admin dashboard** (`/admin`): check and edit any game without opening the database.

## Tech stack

| Part | Used |
|---|---|
| Framework | [Next.js](https://nextjs.org) 16 (App Router), React 19, TypeScript |
| Styling | Tailwind CSS 4, plus hand-written retro styles in `app/globals.css` |
| Animation | framer-motion |
| Database and accounts | [Supabase](https://supabase.com) (Postgres, Auth, Row Level Security) |
| Game data | the Steam store and [SteamSpy](https://steamspy.com) (tags) |
| Hosting | Vercel |

## Project structure

```text
app/
├── page.tsx, browse/, library/, about/   the pages
├── login/, signup/, forgot-password/, reset-password/, auth/steam/   account pages
├── admin/                    the admin dashboard
├── api/
│   ├── game/[id]/            one game's long description, screenshots and price, from Steam
│   ├── auth/steam/           "Sign in through Steam" (Steam uses OpenID 2.0)
│   └── admin/                admin check and game edits (server only)
├── components/               every piece of the interface
├── lib/                      data, accounts, saved games, the mood engine and the match
└── scripts/                  the scripts that fill the database from Steam
public/fonts/                 the site's fonts and their licences
supabase/                     SQL to run once in Supabase
```

## Getting started

You need [Node.js](https://nodejs.org) 20 or newer and a free [Supabase](https://supabase.com) project.

1. **Install**

   ```bash
   git clone https://github.com/jerryalpaca007/gamematch.git
   cd gamematch
   npm install
   ```

2. **Settings**: copy `.env.example` to `.env.local` and fill it in (see [Environment variables](#environment-variables)).

   ```bash
   cp .env.example .env.local
   ```

3. **Database**: in the Supabase SQL editor, create the `games` table and run `supabase/saved_games.sql` (saved games, with Row Level Security so everyone sees only their own).

4. **Fill it with games** (see [Syncing games from Steam](#syncing-games-from-steam)):

   ```bash
   npm run sync-steam
   ```

5. **Run it**

   ```bash
   npm run dev
   ```

   Then open [http://localhost:3000](http://localhost:3000).

## Environment variables

Put these in `.env.local` (never commit it). On Vercel, add them under **Settings → Environment Variables** and redeploy.

| Name | What it is | Where it is used |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | your Supabase project address | browser and server |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | the public "anon" key; safe in the browser because Row Level Security protects the data | browser and server |
| `SUPABASE_SERVICE_ROLE_KEY` | the secret key that can do anything. **Server only: never give it a `NEXT_PUBLIC_` name** | Steam sign-in, admin, sync scripts |
| `SUPABASE_URL` | same address as above, for the sync scripts | sync scripts |
| `SITE_URL` | the site's own address, e.g. `https://playgamematch.vercel.app`. Steam sends people back here after sign-in, so it must match the address people use | Steam sign-in |
| `ADMIN_USER_IDS` | account ids (from Supabase → Authentication → Users) that may use `/admin`, separated by commas | admin |

The sync scripts also read a few optional settings, listed below.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | the site on your computer, reloading as you edit |
| `npm run build` / `npm start` | build and run the production version |
| `npm run lint` | check the code with ESLint |
| `npm run sync-steam` | add new games from Steam to the database |
| `npm run sync-requirements` | fill in the hardware needs (RAM, graphics) of games already stored |
| `npm run sync-status` | is a sync running, how far it is, and how many games are stored |

## Syncing games from Steam

`npm run sync-steam` reads Steam's own store search (the best-known games first), skips games that are already stored, obscure, NSFW, or minor spin-offs of a bigger game, and saves the rest with their details from Steam and tags from SteamSpy. Its output is also written to `app/scripts/sync.log`.

Optional settings (put them before the command, e.g. `SYNC_LIMIT=500 npm run sync-steam`):

| Name | Default | Meaning |
|---|---|---|
| `SYNC_LIMIT` | 200 | how many new games to save in this run |
| `SYNC_MIN_REVIEWS` | 500 | skip games with fewer Steam reviews than this |
| `SYNC_MAX_PAGES` | 300 | stop after this many search pages (100 games each) |
| `SYNC_VARIANT_RATIO` | 0.25 | a "Game: Subtitle" entry is skipped if it has less than this share of the main game's reviews |
| `SYNC_STEAM_GAP_MS` | 1500 | time between two Steam requests |

**How fast it can go.** Steam allows about 200 store requests per 5 minutes, so the sync asks Steam at most once every 1.5 seconds, and asks SteamSpy (a separate service) at the same time. That is about 1.5 seconds per new game. Running several syncs at once does not help: they share the same limit, so Steam answers "too many requests" and every sync waits a minute. Lowering `SYNC_STEAM_GAP_MS` has the same effect.

The sync remembers rejected games (`sync-rejected.json`) and games SteamSpy has no tags for (`needs-tags.txt`), so later runs skip them without asking Steam again. It can be stopped at any time and started again.

## How the match works

1. **Mood scores**: hand-written rules (`app/lib/moodEngine.ts`) give each game points for moods such as fun, competitive or casual, from its genres, tags and categories.
2. **A game as numbers**: every game becomes a list of numbers: its tags, genres and play styles, each weighted by how rare it is across all games (a tag every game has says little; "Roguelike" says a lot), plus its mood scores.
3. **Your taste**: the average of the games you saved.
4. **The match**: how close a game is to your taste, shown as a rank: 80% means the game is closer to your taste than 80% of the games you have not saved.

The idea of describing items as numbers and comparing them by distance comes from clustering music by mood (e.g. [Spotify mood playlists with K-Means](https://veeraldoesdata.com/spotify-mood-playlists)).

## Deploying

The site runs on Vercel: push to `main` and Vercel builds and publishes it. After changing an environment variable on Vercel, redeploy for it to take effect. Remember to set `SITE_URL` to the live address, or Steam sign-in sends people to the wrong place.

## Credits and licences

- Game information and images come from the Steam store; tags come from SteamSpy. GameMatch is not affiliated with Valve or Steam.
- Fonts (in `public/fonts`, each with its licence file):
  - **Ozone**, for the logo and headings: free for **non-commercial use only**.
  - **Jersey 10** by the Soft Type Project: SIL Open Font License.
- GameMatch is a personal, non-commercial project.
