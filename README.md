# Wisp Weaver

*A daily séance in a Reddit post. Draw loops of ectoplasm to catch the drifting spirits before the candle burns down.*

Wisp Weaver is a 60-second, one-gesture arcade game built on [Devvit Web](https://developers.reddit.com/) as an Interactive Post. Every night brings a new séance: the same wisps, the same omen and the same whisper from beyond for everyone on Reddit, so players can compare scores and stories in the comments.

- **App:** `developers.reddit.com/apps/seance-seating` (the app's original slug; the game is called Wisp Weaver)
- **Built for:** Reddit's *Game of the Day* hackathon (December 2026)
- **Demo video:** https://youtu.be/k7jkcPeIkCs
- **Play:** https://www.reddit.com/r/seance_seating_dev/comments/1yfh5e0/wisp_weaver_night_1_monday_7_december_blood_moon/

---

## How to play

1. **Open tonight's post** and tap **Begin the séance**.
2. **Draw a loop** around the three gentle wisps in the middle of the room. Catching them starts the round. That is the whole tutorial.
3. **Keep drawing loops.** Your finger leaves a glowing ectoplasm trail; whenever the trail crosses itself, everything inside the loop is caught.
4. Score as much as you can in **60 seconds**:

| Spirit | What it does |
| --- | --- |
| **Wisps** (ember, frost, rose, fern) | 10 points each |
| **Kindred loop**: every wisp in the loop is the same colour | bonus that grows with the square of the loop size (3 same-colour wisps = 120) |
| **Combo**: loops in quick succession | multiplies the loop, up to ×8 |
| **Golden lantern** | +50 and time slows for a few seconds |
| **Red hex** | caught in a loop, it snuffs one of your **3 candles**; lose all three and the séance ends |

The large candle on the table is the timer: it burns down as the round goes on.

After the round, **one result card** shows your score, wisps caught, best combo, streak and rank for the night, the spirit's whisper, tonight's top five, and one clear next step: **Sign the guestbook** (comment) or **Share**.

Only the **first séance of the night counts** for the leaderboard and streak. After that you can practise as much as you like.

### Playing together

- **Tonight's circle:** every weaver's wisps go into one shared pool. A five-armed candelabra on the post and on the result card lights one candle for every 100 wisps the community catches, up to 500.
- **Rival score:** during the round, the HUD shows tonight's best score until you pass it.
- **Streak flair:** your first séance each night updates your user flair in the subreddit (for example `🕯️ Wisp Weaver: 3 nights, best 1,740`), so regulars are recognisable in every thread.
- **Guestbook:** signing posts your score, tonight's circle total and the spirit's whisper as a comment.
- **Tomorrow's omen** is shown on the result card, so you know what the next night brings.

## Daily content

Each night is generated **deterministically from the UTC date** (`src/shared/night.ts`), so every player gets the same night:

- **Spawn schedule:** around 130–185 spirits per night, with seeded entry points, paths (drifting, weaving, darting and orbiting flocks), colours and timing. Difficulty ramps up within the round.
- **Flocks:** groups of same-colour wisps orbiting together. They are the big-score targets, and later in the round a hex may hide among them.
- **Omen of the night:** one of six modifiers that change how the night plays:
  - *Calm Night*: slower spirits
  - *Restless Spirits*: faster spirits
  - *Blood Moon*: more hexes
  - *Kindred Night*: bigger single-colour flocks
  - *Night of Lanterns*: more golden lanterns
  - *Thick Fog*: spirits vanish sooner
- **The whisper:** a seeded line from beyond, the same for everyone that night, revealed on the result card. It gives the comment thread something to talk about besides scores.

A scheduled task (`devvit.json → scheduler.tasks.daily-post`, cron `5 0 * * *`) opens a fresh post every night at 00:05 UTC. Moderators can also create one from the subreddit menu (**Wisp Weaver: open tonight's séance**).

## Reddit features used

| Feature | How it's used |
| --- | --- |
| **Interactive Posts (Devvit Web)** | An inline splash in the feed (`splash.html`) plus an expanded canvas game (`game.html`) |
| **Comments** (`submitComment` with `runAs: 'USER'`) | *Sign the guestbook* posts your score and tonight's whisper as a comment from your account, after an explicit tap and permission prompt. The thread becomes the night's guestbook. |
| **Leaderboard** (Redis sorted set per night) | Top five weavers on the result card, plus your rank among everyone who played tonight |
| **Streaks** (Redis hash per user) | Consecutive nights played, best streak, best score, personal-best callout |
| **User flair** (`setUserFlair`) | Streak and best score shown next to the weaver's name in the subreddit |
| **Snoovatars** (`getSnoovatarUrl`, cached in Redis) | Avatars beside tonight's top weavers |
| **Community goal** (Redis counter per night) | Tonight's circle: everyone's wisps light a shared candelabra |
| **Scheduler** | Opens a new post every night |
| **Menu action + `onAppInstall` trigger** | Creates tonight's post on install and on demand |
| **Share sheet, toasts, login prompt** | Native sharing; logged-out players can play and are invited to log in to keep a streak |

## Design

- **Visual identity:** a Victorian séance room, with velvet walls (a faint diagonal weave), a walnut table, gilt borders, parchment cards and a single flickering candle as the light source. Fonts are IM Fell English (display), Spectral (body) and VT323 (score readouts), all open-licensed and bundled via `@fontsource`.
- **First-time experience:** no instruction screen. The intro *is* a loop. A dashed guide and a ghostly fingertip show the gesture, and catching the three wisps starts the game. A one-line legend explains colour and hexes.
- **Mobile first:** full-viewport canvas with `touch-action: none`, coalesced pointer events for smooth drawing, and DPR-aware rendering capped at 2×.
- **Music:** generative ambient themes composed in code, one per omen: a breathing drone, wind, and a slow music box with echo. A calm night is a minor pentatonic, a blood moon is Phrygian and detuned, a night of lanterns is bright Lydian, and fog brings heavy wind. No audio files, so no licensing.
- **Sound and touch:** procedurally generated Web Audio (glass chimes on a minor pentatonic that climb with your combo, a bell for lanterns, a low thud for hexes) with a mute button that remembers your choice; short vibrations on catches where supported. No audio files are used.
- **The room:** an arched window shows the real moon phase for the night's date. Clouds drift across the moon, bats and a pale spirit pass the rooftops, and a shooting star crosses now and then. The omen changes the scene: a blood moon, fog drifting across the glass, lanterns in the distance.
- **The table:** tonight's tarot reading lies beside the candle (original card designs). The centre card is the omen's card (The Moon for a blood moon, The Hermit for a night of lanterns), with a crystal ball and sigils carved into the wood.
- **Fair play:** leaving the post mid-round pauses the séance instead of burning the candle.
- **Accessibility:** high-contrast text, labelled controls, and `prefers-reduced-motion` support (no screen shake, fewer particles, no flicker).

## Tech

- **Client:** React 19 + Canvas 2D (`src/client/engine.ts`: loop detection by trail self-intersection, point-in-polygon capture, particles), Vite
- **Server:** Hono on Devvit Web (`src/server`), Redis, Reddit API, Scheduler
- **Shared:** seeded night generator, scoring and API types (`src/shared`)

```
src/
  client/   splash.tsx (feed card), game.tsx (game shell), engine.ts (canvas game)
  server/   routes/api.ts (state, score, comment), routes/scheduler.ts, core/post.ts
  shared/   night.ts (daily generator + scoring), messages.ts (whispers), api.ts
```

### Run it

```bash
npm install
npm run login        # devvit login
npm run dev          # devvit playtest in your dev subreddit
npm run test:unit    # generator tests (determinism, sanity over 60 nights)
npm run deploy       # type-check, lint, devvit upload
```

## Originality and licences

All code, art (drawn procedurally on canvas and in CSS), writing and game design were created for this hackathon. No third-party characters, logos or music. Fonts: IM Fell English (OFL), Spectral (OFL), VT323 (OFL). Built from the BSD-3-licensed `reddit/devvit-template-react`.
