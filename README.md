<p align="center">
  <img src="docs/banner.png" alt="Kokoiko. Send a reel. Get a plan. ここ行こ" width="100%">
</p>

<p align="center">
  <b>Save a reel. We find the place. You plan the weekend.</b><br>
  A trip planner built for one semester abroad in Taiwan.
</p>

<p align="center">
  <img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-C8321E?style=flat-square">
  <img alt="Status: prototype" src="https://img.shields.io/badge/status-prototype-F08A24?style=flat-square">
  <img alt="Next.js 15" src="https://img.shields.io/badge/Next.js-15-15110E?style=flat-square">
  <img alt="Supabase" src="https://img.shields.io/badge/Supabase-Postgres%20%2B%20Auth-1F3FB8?style=flat-square">
  <img alt="Claude for place extraction" src="https://img.shields.io/badge/place%20extraction-Claude-FF2E88?style=flat-square">
</p>

<p align="center">
  <img src="docs/screens.png" alt="Five Kokoiko screens: Inbox, Map, Plan, Budget and Stickers" width="100%">
</p>

> [!WARNING]
> **Prototype.** The screens are wired to Supabase and pass a browser test against a *fake* database, but the app has **not** yet been run against a real Supabase project, real Instagram captions or the Google Places API. Expect rough edges. See [Status](#status).

## Why

You save forty food reels, then forget the names of the places. Kokoiko turns the reels into pins and pins into a plan.

| | |
|---|---|
| **1. Share** | Send a reel to Kokoiko from Instagram's share sheet, or paste its link. |
| **2. Find** | Claude reads the caption and names the places. Google Places adds the Chinese name, address and coordinates. |
| **3. Plan** | Confirm a place, drop it on the map, put it into Saturday, and track what you spend. |

## What's inside

| Screen | What it does |
|---|---|
| **Inbox** | New reels turn into place cards as they finish processing. Add, skip with undo, or type the place when the caption names none. |
| **Map** | Saved places with category filters. Each place shows hours and cost, plus a **Show to Driver** card with the Chinese name and address in large type. |
| **Plan** | One day at a time, with rough travel times between stops and a running cost. |
| **Budget** | A monthly cap, quick expense logging and a progress bar. |
| **Stickers** | Mark a place visited and it becomes a draggable sticker. Positions are saved. |

Also: email sign-in, live inbox updates, phone share tokens, per-user data isolation (row-level security), and motion that respects `prefers-reduced-motion`.

## How it works

```mermaid
flowchart LR
  A[Instagram reel] -->|share sheet or paste| B[POST /api/ingest]
  B --> C{seen this reel?}
  C -->|yes| G[Inbox]
  C -->|no| D[Read caption]
  D --> E[Claude finds place names]
  E --> F[Google Places: name, address, lat/lng]
  F --> G
  G -->|Add| H[(Supabase)]
  H --> I[Map and Plan and Stickers]
```

Results are cached per reel, so the same viral video costs one extraction no matter how many people save it. Each user is limited to 50 saves a day.

## Quick start

You need Node 20+, a [Supabase](https://supabase.com) project, an Anthropic API key and a Google Places API key.

```bash
git clone <your-repo-url> kokoiko && cd kokoiko
npm install
cp .env.example .env.local        # then fill it in
```

1. In the Supabase SQL editor, run [`supabase/schema.sql`](supabase/schema.sql). Upgrading an existing project? Run only the `v3` block at the end.
2. In Supabase **Auth**, enable email sign-in and add `http://localhost:3000` (and your deployed URL) to the redirect URLs.
3. Start it:
   ```bash
   npm run dev
   ```
4. Open <http://localhost:3000>, sign in with the emailed link, paste a reel link and press **Find Place**.

### Environment

| Variable | Where it's used | Notes |
|---|---|---|
| `SUPABASE_URL` | server | Project URL. |
| `SUPABASE_SERVICE_ROLE_KEY` | server only | **Secret.** Never expose it to the browser or commit it. |
| `NEXT_PUBLIC_SUPABASE_URL` | browser | Same URL. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | browser | Public key. Row-level security protects the data. |
| `LLM_PROVIDER` | server | `anthropic` (default) or `openai` for any OpenAI-compatible endpoint. |
| `ANTHROPIC_API_KEY` | server | For `anthropic`. |
| `ANTHROPIC_MODEL` | server | Defaults to a small, cheap model. |
| `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL` | server | For `openai`: see [Use a free model](#use-a-free-model). |
| `GOOGLE_PLACES_API_KEY` | server | Text Search (New). |
| `META_OEMBED_TOKEN` | server, optional | `APP_ID\|APP_SECRET` for Instagram oEmbed. |

### Use a free model

Place extraction needs a model, but not necessarily a paid one. Set `LLM_PROVIDER=openai` and point it at any OpenAI-compatible endpoint:

| Provider | `LLM_BASE_URL` | `LLM_MODEL` (example) |
|---|---|---|
| Groq | `https://api.groq.com/openai/v1` | a Llama or Qwen model from their list |
| OpenRouter | `https://openrouter.ai/api/v1` | any model whose id ends in `:free` |
| Google Gemini | `https://generativelanguage.googleapis.com/v1beta/openai` | a Flash model |
| Ollama (local) | `http://localhost:11434/v1` | `qwen2.5:7b` (no key needed) |

Free tiers change often, so check each provider's current limits and model list. Things to weigh:
- **Rate limits.** Free tiers allow only a few requests per minute or per day. The code retries on rate-limit errors, and results are cached per reel.
- **Data policy.** Some free tiers may use your prompts to improve their models. Captions are public, but check each policy.
- **Quality.** Smaller models are worse at Chinese names and at saying "no place". **Run `npm run eval` for each model and compare** before you switch.
- **Local models** (Ollama) are free and private but only work where the server can reach them, so not on Vercel.

## Send reels from your phone

Press **Connect Your Phone** in the Inbox to create a personal token (shown once, stored only as a hash).

- **Android:** install the app to your home screen. It then appears in the share menu (a web share target at `/share`). The token is saved on that device when you create it.
- **iPhone:** create a Shortcut with *Show in Share Sheet* on (accept URLs), then **Get Contents of URL**: method `POST`, JSON body `{"url": <Shortcut Input>}`, header `Authorization: Bearer kk_...`, then **Show Notification**.

You can also call the API directly:

```bash
curl -X POST http://localhost:3000/api/ingest \
  -H "authorization: Bearer kk_..." \
  -H "content-type: application/json" \
  -d '{"url":"https://www.instagram.com/reel/XXXX/"}'
```

## Project layout

```text
public/app.html          the whole UI (vanilla JS, talks to Supabase)
app/api/ingest/          reel -> places (token or session auth, cache, rate limit)
app/api/token/           creates phone tokens (hashed at rest)
app/share/               Android share target
lib/extract.ts           caption fetch, Claude extraction, Google geocoding
lib/auth.ts              session and token authentication
supabase/schema.sql      tables, row-level security, realtime
eval/                    place-extraction accuracy test (30 captions)
tests/wire.test.cjs      browser test of the UI against a fake database
docs/                    logo and README images
```

## Tests

| Command | What it checks |
|---|---|
| `npx tsc --noEmit` | Types. |
| `npm test` | 18 UI checks (read and write paths, plus HTML escaping of place names) in headless Chromium against a fake database. Run `npx playwright install chromium` once first. |
| `ANTHROPIC_API_KEY=... npm run eval` | Extraction accuracy: precision, recall, F1, false positives on no-place captions, and results by caption type. |

The 30 captions in `eval/captions.json` are **invented** (English, Chinese, Hinglish, hashtags, negation, ads, a prompt-injection attempt). Replace them with real captions from reels you saved before trusting any score. Aim for F1 of 0.85 or better.

## Status

- [x] Sign-in, inbox, saved places, plan, budget, stickers, phone tokens
- [x] Row-level security on every user table
- [x] Reel caching, daily limit, hashed tokens, caption treated as data
- [x] UI tested against a fake database
- [ ] Run end to end on a real Supabase project, Instagram captions and Google Places
- [ ] Measure extraction accuracy on 100 real reels
- [ ] Real map tiles with zoom (today it is a drawn map; pins sit at real relative positions)
- [ ] Opening hours and prices from Places (the UI shows "Check hours" and "Price not listed")
- [ ] Multi-day trips, drag-to-reorder, offline mode, shared trips and voting
- [ ] Screen-reader pass, and a contrast check with a tool

## Responsible use

- **Instagram.** Its terms restrict scraping. Caption fetching here is best-effort and can fail, so a manual "type the place" fallback exists. Prefer official routes (oEmbed with a token, links people paste), store only the link and the extracted place, never the video, and get legal advice before opening this to other people.
- **Google Places.** Its terms limit what you may store and for how long. Check the current terms before launch.
- **Privacy.** Plans, expenses and locations are personal. Collect the minimum, add account deletion and data export before inviting users, and keep `SUPABASE_SERVICE_ROLE_KEY` server-side.
- **Prompt injection.** Captions are passed to the model as data and the output is validated, but treat extraction as untrusted input.

## Credits

Type: [Anton](https://fonts.google.com/specimen/Anton), [Instrument Serif](https://fonts.google.com/specimen/Instrument+Serif), [DM Sans](https://fonts.google.com/specimen/DM+Sans) and [Noto Serif TC](https://fonts.google.com/noto/specimen/Noto+Serif+TC), all under the SIL Open Font License. Built with [Next.js](https://nextjs.org), [Supabase](https://supabase.com) and [Claude](https://www.anthropic.com).

## License

[MIT](LICENSE) © 2026 Kokoiko contributors
