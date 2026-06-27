# Local faster-whisper ASR

This service receives `audio/webm` from the Go ASR gateway and returns a transcript.

## Install

Python 3.11 is recommended on Windows. If Python 3.12 cannot resolve `ctranslate2`, recreate the venv with Python 3.11.

```powershell
cd "D:\01code\voca(2)\voca\server-asr"
python -m venv .venv
.\.venv\Scripts\python -m pip install --upgrade pip setuptools wheel
.\.venv\Scripts\python -m pip install -r requirements.txt
```

If the server exits right after `Loading faster-whisper...` with exit code `-1073741819`, reinstall the pinned native runtime:

```powershell
.\.venv\Scripts\python -m pip uninstall -y ctranslate2
.\.venv\Scripts\python -m pip install ctranslate2==4.4.0
```

## Run

```powershell
$env:WHISPER_MODEL="base.en"
$env:WHISPER_DEVICE="cpu"
$env:WHISPER_COMPUTE_TYPE="int8"
$env:WHISPER_VAD_FILTER="false"
.\.venv\Scripts\python .\faster_whisper_server.py
```

The first run downloads the model. Use `small.en` for better accuracy if your machine is fast enough.
After startup, keep this PowerShell window open. The server is ready only after it prints `Model loaded.` and `faster-whisper ASR listening on http://127.0.0.1:8899`.

VAD is disabled by default to avoid the extra `onnxruntime` dependency. To enable it:

```powershell
.\.venv\Scripts\python -m pip install onnxruntime
$env:WHISPER_VAD_FILTER="true"
.\.venv\Scripts\python .\faster_whisper_server.py
```

## Model Download Timeout

The first run downloads a CTranslate2 Whisper model from Hugging Face. If your network cannot reach Hugging Face, set a mirror endpoint before starting the server:

```powershell
$env:HF_ENDPOINT="https://hf-mirror.com"
$env:WHISPER_MODEL="base.en"
.\.venv\Scripts\python .\faster_whisper_server.py
```

You can also point `WHISPER_MODEL` at a local faster-whisper model directory:

```powershell
$env:WHISPER_MODEL="D:\models\faster-whisper-base.en"
.\.venv\Scripts\python .\faster_whisper_server.py
```

For `base.en`, the Hugging Face repo is `Systran/faster-whisper-base.en`. For `small.en`, use `Systran/faster-whisper-small.en`.

PowerShell activation is optional. If you do want to activate the venv, run:

```powershell
& .\.venv\Scripts\Activate.ps1
```

If PowerShell blocks activation, either keep using `.\.venv\Scripts\python ...` directly, or temporarily allow scripts in the current shell:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
& .\.venv\Scripts\Activate.ps1
```
