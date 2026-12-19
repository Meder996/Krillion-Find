# Abyssal Index

A fast, responsive trivia answer finder inspired by the supplied Abyssal Index reference. It combines a deterministic local candidate catalogue with an optional server-side AI provider, filters detectable letter constraints in code, and ranks surviving answers into estimated rarity tiers.

> **Important:** Rarity values are estimates, not Krillion answer-frequency/player-selection data. The built-in catalogue is intentionally small and labeled as demo data; answers marked “AI assessed” are not independently source verified. Do not treat this as an exhaustive or guaranteed answer source.

## Run locally

Requires Node.js 20.9+ (Node 22 recommended).

```bash
npm install
cp .env.example .env.local # optional; leave provider keys blank for demo mode
npm run dev
```

Open `http://localhost:3000`. The app works without API credentials using its built-in local examples. Search for a country without E, a glove-wearing occupation, a five-letter fruit, or an animal with two A's to explore the core workflow.

## AI provider configuration

Without a key, `/api/lookup` returns curated local examples and labels the result as demo mode. To enable generated candidates, set a server-only provider and key in `.env.local` (never add that file to Git):

```dotenv
AI_PROVIDER=openai
AI_MODEL=your-current-model-id
OPENAI_API_KEY=your-server-side-key
```

Supported provider adapters: OpenAI Chat Completions, Google Gemini `generateContent`, Anthropic Messages, and OpenRouter's OpenAI-compatible endpoint. Set `AI_PROVIDER` to `openai`, `gemini`, `anthropic`, or `openrouter`. Set `AI_MODEL` to a model identifier currently supported by the selected provider; the app intentionally has no hard-coded default model. `AI_BASE_URL` optionally overrides the endpoint for OpenAI-compatible services. Only the selected server provider is called; no key is included in browser bundles or local cache records.

The provider currently returns a complete structured candidate response (not token-by-token streaming). The UI shows the real request elapsed time, supports cancellation, and does not fabricate completion percentages. If the provider fails, matching local answers may be shown with a visible fallback warning.

## Included product features

- Responsive dark-ocean search UI with question chips, keyboard submission, paste, instant/deep modes, and search focus shortcuts (`/`, `Ctrl/Cmd+K`, `Esc`, `Alt+1/2/3`).
- Constraint pills for supported categories, letter length, required/forbidden characters, exact character occurrences, starts/ends-with, and glove-related occupational prompts.
- Local deterministic validation and candidate filtering; letter counts ignore spaces, punctuation, hyphens, and accents.
- Top picks, estimated rarity groups, filters, sorting, compact answer layout, expandable explanations, copy feedback, and saved answers.
- Local search history (50 entries), saved answers, preferences, and a seven-day per-mode cache. JSON history and CSV saved-answer exports.
- Practice panel, focus mode, OLED theme, reduced-motion handling, install manifest, offline app-shell fallback, health route, validation route, and request throttling.
- Zod request validation, defensive provider-output filtering, candidate de-duplication, deterministic validation of supported string constraints, security headers, request limits, and sanitized API errors.

## Routes

- `POST /api/lookup` — validated question lookup (`query`, optional `mode`, `max_answers`, and `language`).
- `POST /api/research` — deeper lookup alias.
- `POST /api/validate` — deterministic string constraint validation.
- `POST /api/practice` — local practice answer examples.
- `POST /api/test-connection` — makes a small live provider request and returns sanitized connection status.
- `GET /api/health` — health and whether a server-side AI key is configured (never returns key material).

## Development checks

```bash
npm run lint   # TypeScript check
npm test       # Vitest suite (74 deterministic and demo-dataset cases)
npm run build  # production Next.js build
```

## Current scope and limitations

- The shipped local catalogue includes 20+ manually curated demo prompts and covers a small selection of occupations, countries, fruits, animals, and chemical elements. Unsupported categories intentionally return no local matches instead of unrelated guesses.
- The local records are not a licensed large reference dataset or a complete fact-checking index. Bundled local examples are labeled Demo curated rather than source verified; provider-generated candidates are labeled AI assessed. No source verification is claimed unless a future provider adapter supplies an actual reference.
- AI-backed semantic correctness and rarity depend on the configured provider. Rarity remains explicitly estimated, and no game statistics are invented.
- History, saved answers, settings, and cache are local to the current browser profile. Supabase sync, provider-specific factual retrieval, full IndexedDB, fully streamed partial results, and complete answer-frequency data are not included.
- The client-side rate limit is not a substitute for an edge/API gateway rate limiter in a high-traffic production deployment.

Deploy on Vercel by importing the repository, setting the environment variables for the selected AI provider, and using the standard Next.js build command. No credentials are required for a demo deployment.
