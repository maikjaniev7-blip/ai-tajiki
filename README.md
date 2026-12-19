# AI TAJIKI 🇹🇯

**Your AI. Your Language. Your Future.**

A responsive, Tajik-first AI workspace with chat, image generation, video-provider integration, text-to-speech, translation, writing and prompt creation.

## Run locally

1. Install Node.js 20 or newer.
2. Copy `.env.example` to `.env`.
3. Set `OPENAI_API_KEY` in the server environment. Never put API keys in `public/` or browser JavaScript.
4. Run `npm start`.
5. Open `http://localhost:3000`.

No third-party runtime packages are required; the server uses Node's built-in HTTP module and fetch.

## AI integrations

- **Chat, translation, writing, prompt creation:** OpenAI-compatible Chat Completions API. Configure `OPENAI_BASE_URL` and `OPENAI_CHAT_MODEL` if needed.
- **Images:** Images API, configured with `OPENAI_IMAGE_MODEL`.
- **Voice:** Audio Speech API, configured with `OPENAI_TTS_MODEL` and `OPENAI_TTS_VOICE`.
- **Video:** Set `VIDEO_API_URL`, `VIDEO_API_KEY`, and optionally the key header/prefix. The adapter sends `{ "prompt": "..." }` and expects `{ "url": "..." }` or `{ "video_url": "..." }`. Adapt the server connector to the exact request, polling and response schema of your chosen video vendor.

All credentials are read only by the server. The browser calls same-origin `/api/*` endpoints and never receives provider secrets. Use HTTPS and a production secret manager when deploying. Add authentication, rate limiting, quotas and abuse monitoring before opening the service to the public.

## Included

- Tajik default interface with Russian and English language selector.
- Responsive dark navy / cyan glass-inspired UI for phones and desktop.
- Chat UI, local conversation history, new chat, copy actions and loading/error states.
- AI image generation, video adapter, speech generation, translation, writing and prompt generation.
- Service configuration status and local history controls.

## Deployment notes

This repository contains the application source, not provider credentials. Real AI operations require valid server-side API credentials and provider access. Video generation is deliberately reported as unconfigured until a real vendor endpoint and key are supplied; no fake output is returned. The video adapter currently supports synchronous URL responses; asynchronous providers need their documented job-status polling flow implemented.

For production, run behind a TLS reverse proxy and configure environment variables in the hosting platform's secret manager. Consider adding account authentication and a database if users need cross-device history and profiles.