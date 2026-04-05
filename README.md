# Video to Transcript (Node.js)

This is a Node.js web app that:

1. Uploads a video file
2. Converts the video to MP3 audio
3. Transcribes the audio to text using offline Whisper (no APIs)
4. Lets you download the generated `.txt` transcript

## Requirements

- Node.js 18+
- Optional internet access on first run to download the Whisper model

## Setup

```bash
npm install
copy .env.example .env
```

Then edit `.env` and set:

```env
PORT=3000
WHISPER_MODEL_NAME=base.en
WHISPER_LANGUAGE=
```

## Run

```bash
npm start
```

Open:

`http://localhost:3000`

## Notes

- Uploaded video files are temporary and deleted after processing.
- Extracted MP3 files are temporary and deleted after transcription.
- Transcript `.txt` files are saved in `outputs/` so you can download them.

## Whisper model download

The first time you run transcription, the app will auto-download the selected Whisper model (if it isn't already present), using the `@xenova/transformers` package. These models are converted to ONNX format and run locally.
