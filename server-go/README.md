# Voca ASR Server

Go WebSocket backend for browser voice input.

Provider modes:
- `ASR_PROVIDER=mock`: returns sample transcripts for UI testing.
- `ASR_PROVIDER=whisper`: sends browser audio to the local `server-asr` faster-whisper service.
- `ASR_PROVIDER=funasr`: proxies to a FunASR websocket service.

Run:

```powershell
cd "D:\01code\voca(2)\voca\server-go"
$env:GOCACHE="D:\01code\voca(2)\voca\.cache\go-build"
$env:ASR_PROVIDER="whisper"
$env:WHISPER_HTTP_URL="http://127.0.0.1:8899/transcribe"
go run .\cmd\asr-server
```

Frontend WebSocket URL:

```env
VITE_ASR_WS_URL=ws://127.0.0.1:8787/ws/asr
```

Protocol:

Client text messages:

```json
{ "type": "start", "language": "en-US" }
{ "type": "stop" }
```

Client binary messages:

```text
audio chunks from MediaRecorder
```

Server messages:

```json
{ "type": "ready" }
{ "type": "partial", "text": "..." }
{ "type": "final", "text": "I want to pick up my package." }
{ "type": "error", "message": "..." }
```

Volcengine integration point:

- Replace `newVolcASRSession` in `cmd/asr-server/main.go`
- Keep the frontend protocol unchanged
