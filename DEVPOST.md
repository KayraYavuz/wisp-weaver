# Devpost submission text: Wisp Weaver

## Tagline

A daily séance in a Reddit post: draw loops of ectoplasm to catch drifting spirits before the candle burns down.

## Inspiration

A séance is a ritual people do *together*, at the same table, at the same hour. We wanted a daily game that feels like that: everyone on Reddit sits down to the same night, faces the same spirits, hears the same whisper from beyond, then signs the guestbook in the comments.

## What it does

Wisp Weaver is a 60-second, one-gesture arcade game that runs inside a Reddit post.

- **Draw loops to catch wisps.** Your finger leaves a glowing ectoplasm trail. When it crosses itself, every spirit inside the loop is caught in a burst of light.
- **Kindred loops:** loop several wisps of the same colour for a bonus that grows with the square of the loop size.
- **Combos:** chain loops quickly for up to ×8.
- **Hexes:** red, spiky spirits that snuff one of your three candles if you loop them. Lose all three and the séance is over.
- **Golden lanterns:** catch one and time slows down.
- **The candle on the table is the timer.** It burns down in front of you.

**No tutorial screen.** The game opens on tonight's omen and three gentle wisps orbiting the centre, with a ghostly fingertip tracing a loop around them. Catching them *is* the start button.

**Daily content.** Every night is generated deterministically from the date, so all players get identical spawns. Each night has:
- an **omen** that changes how it plays: Blood Moon (more hexes), Kindred Night (huge single-colour flocks), Thick Fog, Restless Spirits, Calm Night, or Night of Lanterns
- around 130–185 spirits with seeded paths: drifting, weaving, darting, and orbiting flocks
- a seeded **whisper from beyond**, revealed after the round

A scheduled task opens a fresh post every night.

**One result card** at the end shows your score, wisps caught, best combo, streak and rank tonight, the spirit's whisper, the top five weavers, and one clear next step:
- **Sign the guestbook** posts your score and the whisper as a comment from your account, so the comment thread becomes the night's guestbook.
- **Share** opens the native share sheet.

Only your first séance counts; after that you can practise freely.

**Built for community, not just scores:**
- **Tonight's circle:** every weaver's wisps go into one shared pool that lights a five-candle candelabra on the post. It's a nightly goal the whole subreddit works toward together.
- **Streak flair:** your streak and best score appear as user flair, so regulars are recognisable in every thread.
- **Snoovatars** sit beside tonight's top weavers.
- **The guestbook comment** carries your score, the circle total and the whisper, so the thread becomes the night's shared record.
- **A rival score:** tonight's best score appears in the HUD until you beat it.
- **Tomorrow's omen** is teased on the result card.

**Atmosphere:**
- The window shows the **real moon phase** for the date, with clouds, bats, a shooting star and a passing spirit outside. The omen changes the room (blood moon, fog, distant lanterns).
- **Tonight's tarot card**, an original design matching the omen, lies on the table beside a crystal ball.
- Each spirit has a face that looks where it is heading and blinks.
- **Generative ambient music**, one theme per omen, composed in code: a drone, wind and a slow music box. There are no audio files.
- Procedurally generated chimes climb a minor pentatonic scale with your combo, with a mute toggle.
- Phones vibrate briefly on each catch.

## How we built it

- **Devvit Web** Interactive Post: a lightweight inline splash for the feed, and an expanded game view.
- **Canvas 2D engine** written from scratch:
  - loop detection by finding where the trail crosses itself
  - point-in-polygon capture
  - additive-blended glows, particle bursts and shockwave rings
  - coalesced pointer events for smooth drawing on phones
  - DPR-aware rendering
- **Seeded generator** shared by client and server (`mulberry32` seeded from the date), covered by unit tests for determinism and sanity over 60 consecutive nights.
- **Server:** Hono on Devvit with:
  - **Redis**: a sorted set per night for the leaderboard; a hash per user for streaks and best score
  - **Reddit API**: `submitComment` with `runAs: 'USER'` for the guestbook
  - **User flair** (`setUserFlair`) for streaks, and **Snoovatars** for the leaderboard
  - a Redis counter per night for the community circle
  - **Scheduler**: the nightly post
  - **Triggers and menu actions**: creating posts on install and on demand
- **Visual identity:** a Victorian séance room with velvet, walnut, gilt and parchment, lit by one flickering candle. Open-licensed fonts (IM Fell English, Spectral, VT323). All art is procedural canvas and CSS. `prefers-reduced-motion` is respected.

## Challenges

- Making the loop gesture forgiving on small screens: trail length and age limits, a minimum loop area, and coalesced events so fast loops are not missed.
- Keeping the night fair and identical for everyone while players interact with it: spirit motion is a pure function of the seed and time, so catching a wisp never changes where the others go.
- We pivoted mid-hackathon from a logic puzzle to this action game after playtesting showed the puzzle felt too static.

## What's next

- A weekly *Grand Séance*: a longer night with a community score goal everyone contributes to.
- Flair for long streaks ("Seventh Seal", "Thirtieth Candle").
- Spirit collections: rare wisps that only appear under specific omens.

## Built with

devvit, devvit-web, react, typescript, canvas, hono, redis, vite

## Links

- App: https://developers.reddit.com/apps/seance-seating
- Demo post: https://www.reddit.com/r/seance_seating_dev/comments/1yfh5e0/wisp_weaver_night_1_monday_7_december_blood_moon/
- Repo: https://github.com/KayraYavuz/wisp-weaver
- Video: https://youtu.be/k7jkcPeIkCs
