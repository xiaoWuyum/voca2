import json
import os
import tempfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from faster_whisper import WhisperModel


HOST = os.getenv("WHISPER_HOST", "127.0.0.1")
PORT = int(os.getenv("WHISPER_PORT", "8899"))
MODEL_NAME = os.getenv("WHISPER_MODEL", "base.en")
DEVICE = os.getenv("WHISPER_DEVICE", "cpu")
COMPUTE_TYPE = os.getenv("WHISPER_COMPUTE_TYPE", "int8")
VAD_FILTER = os.getenv("WHISPER_VAD_FILTER", "false").lower() == "true"

print(
    f"Loading faster-whisper model={MODEL_NAME} device={DEVICE} compute_type={COMPUTE_TYPE} vad_filter={VAD_FILTER}",
    flush=True,
)
model = WhisperModel(MODEL_NAME, device=DEVICE, compute_type=COMPUTE_TYPE)
print("Model loaded.", flush=True)


def normalize_language(value: str | None) -> str | None:
    if not value:
        return None
    lang = value.split("-")[0].strip().lower()
    if lang in {"auto", "detect"}:
        return None
    return lang or None


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path == "/healthz":
            self.send_json({"ok": True, "model": MODEL_NAME})
            return
        self.send_error(404)

    def do_POST(self):
        if self.path != "/transcribe":
            self.send_error(404)
            return

        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length <= 0:
                self.send_json({"error": "empty audio body"}, status=400)
                return

            audio = self.rfile.read(length)
            language = normalize_language(self.headers.get("X-Language"))

            with tempfile.NamedTemporaryFile(suffix=".webm", delete=False) as file:
                file.write(audio)
                temp_path = file.name

            try:
                segments, _info = model.transcribe(
                    temp_path,
                    language=language,
                    beam_size=5,
                    vad_filter=VAD_FILTER,
                )
                text = " ".join(segment.text.strip() for segment in segments).strip()
            finally:
                try:
                    os.remove(temp_path)
                except OSError:
                    pass

            self.send_json({"text": text})
        except Exception as exc:
            self.send_json({"error": str(exc)}, status=500)

    def log_message(self, fmt, *args):
        print(f"{self.address_string()} - {fmt % args}", flush=True)

    def send_json(self, payload, status=200):
        data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)


if __name__ == "__main__":
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    print(f"faster-whisper ASR listening on http://{HOST}:{PORT}", flush=True)
    server.serve_forever()
