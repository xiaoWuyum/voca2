# Voca

Voca is a React, TypeScript, and Vite language-learning app for collecting scenes, tags, useful phrases, vocabulary lookups, and AI-generated dialogue suggestions. It also includes a small Go WebSocket ASR backend stub under `server-go`.

## Stack

- Frontend: React 19, TypeScript, Vite, Tailwind CSS
- UI: Radix UI primitives, shadcn-style local components, lucide-react
- AI: Gemini and DeepSeek client integrations
- Backend: Go ASR WebSocket server in mock mode

## Project Layout

```text
src/
  components/ui/     Reusable UI primitives
  hooks/             App persistence and AI key helpers
  sections/          Main feature panels
  types/             Shared TypeScript types
server-go/           Optional ASR WebSocket backend
```

## Frontend Commands

```powershell
npm install
npm run dev
npm run lint
npm run build
npm run preview
```

## Environment

Create a local `.env` file from `.env.example` when you want to configure API keys without typing them in the settings screen:

```env
VITE_AI_PROVIDER=deepseek
VITE_ENABLE_GEMINI_FALLBACK=false
VITE_SPEECH_PROVIDER=asr
VITE_GEMINI_API_KEY=your_gemini_key
VITE_DEEPSEEK_API_KEY=your_deepseek_key
VITE_ASR_WS_URL=ws://127.0.0.1:8787/ws/asr
```

`VITE_AI_PROVIDER=deepseek` keeps dialogue generation on DeepSeek when both keys exist. Gemini fallback is disabled by default to avoid hanging on networks that cannot reach Google APIs.

`VITE_SPEECH_PROVIDER=asr` uses the local Go ASR WebSocket server instead of browser Speech Recognition. Use `browser` only if your browser speech service can reach its network backend.

Values entered in the settings screen are stored in localStorage and take precedence over `.env` values. Because this is a browser app, `VITE_` variables are exposed to the frontend bundle; use this for local/personal deployments, or move AI calls behind a backend proxy for public deployments.

## Local ASR

For reliable local speech input, run the faster-whisper service first:

```powershell
cd server-asr
python -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.txt
$env:WHISPER_MODEL="base.en"
.\.venv\Scripts\python .\faster_whisper_server.py
```

Then run the Go WebSocket gateway:

```powershell
cd server-go
$env:GOCACHE="$PWD\..\go-build-cache"
$env:ASR_PROVIDER="whisper"
$env:WHISPER_HTTP_URL="http://127.0.0.1:8899/transcribe"
go run .\cmd\asr-server
```

Keep `VITE_SPEECH_PROVIDER=asr` and `VITE_ASR_WS_URL=ws://127.0.0.1:8787/ws/asr` in your frontend `.env`.

The recording language can be switched in the UI between Auto Detect, English, and Chinese. For Chinese or mixed Chinese/English, use a multilingual Whisper model such as `base` or `small`; `base.en` is English-only.

See `server-go/README.md` and `server-asr/README.md` for protocol and provider details.
