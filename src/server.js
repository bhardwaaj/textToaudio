const path = require("path");
const fs = require("fs");
const fsp = require("fs/promises");
const { Readable } = require("stream");
const { finished } = require("stream/promises");
const express = require("express");
const multer = require("multer");
const ffmpeg = require("fluent-ffmpeg");
const ffmpegPath = require("ffmpeg-static");
const Razorpay = require("razorpay");
const { spawnSync } = require("child_process");
const { transcribeWithXenova } = require("./xenovaTranscribe");
require("dotenv").config();

// Initialize Razorpay
const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID || "YOUR_KEY_ID",
  key_secret: process.env.RAZORPAY_KEY_SECRET || "YOUR_SECRET",
});

// Silence ONNX Runtime warnings
process.env.ORT_LOGGING_LEVEL = "3";

function canSpawnFfmpeg(binPath) {
  const probe = spawnSync(binPath, ["-version"], {
    windowsHide: true,
    stdio: "ignore",
  });
  return !probe.error && probe.status === 0;
}

function configureFfmpegBinary() {
  const candidates = [];
  if (process.env.FFMPEG_PATH) candidates.push(process.env.FFMPEG_PATH);
  if (ffmpegPath) candidates.push(ffmpegPath);
  candidates.push("ffmpeg");

  for (const candidate of candidates) {
    if (!candidate) continue;
    if (canSpawnFfmpeg(candidate)) {
      ffmpeg.setFfmpegPath(candidate);
      console.log(`Using ffmpeg binary: ${candidate}`);
      return candidate;
    }
  }

  throw new Error(
    "No working ffmpeg binary found. Install ffmpeg and set FFMPEG_PATH in .env if needed."
  );
}

configureFfmpegBinary();

const app = express();
const PORT = process.env.PORT || 3000;

const uploadsDir = path.join(process.cwd(), "uploads");
const outputsDir = path.join(process.cwd(), "outputs");

app.set("view engine", "ejs");
app.set("views", path.join(process.cwd(), "views"));
app.use(express.static(path.join(process.cwd(), "public")));
app.use(express.json());

const storage = multer.diskStorage({
  destination: uploadsDir,
  filename: (req, file, cb) => {
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    const ext = path.extname(file.originalname);
    cb(null, `${unique}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 500 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const isVideo = file.mimetype.startsWith("video/");
    const isAudio = file.mimetype.startsWith("audio/");
    if (!isVideo && !isAudio) {
      return cb(new Error("Please upload a valid video or audio file."));
    }
    cb(null, true);
  },
});

async function ensureDirs() {
  await fsp.mkdir(uploadsDir, { recursive: true });
  await fsp.mkdir(outputsDir, { recursive: true });
}

function convertVideoToMp3(videoPath, audioPath) {
  return new Promise((resolve, reject) => {
    ffmpeg(videoPath)
      .noVideo()
      .audioCodec("libmp3lame")
      .audioBitrate("192k")
      .format("mp3")
      .save(audioPath)
      .on("end", resolve)
      .on("error", reject);
  });
}

function convertToRawPCM16k(inputPath, outputPath) {
  return new Promise((resolve, reject) => {
    ffmpeg(inputPath)
      .audioFrequency(16000)
      .audioChannels(1)
      .audioCodec("pcm_f32le")
      .format("f32le")
      .save(outputPath)
      .on("end", resolve)
      .on("error", reject);
  });
}

function formatSrtTime(seconds) {
  const date = new Date(0);
  date.setSeconds(seconds);
  const ms = Math.floor((seconds % 1) * 1000);
  return `${date.toISOString().substr(11, 8)},${ms.toString().padStart(3, "0")}`;
}

function formatVttTime(seconds) {
  const date = new Date(0);
  date.setSeconds(seconds);
  const ms = Math.floor((seconds % 1) * 1000);
  return `${date.toISOString().substr(11, 8)}.${ms.toString().padStart(3, "0")}`;
}

async function transcribeAudio(rawPath, options = {}) {
  // Offline ASR via @xenova/transformers (Whisper ONNX).
  return transcribeWithXenova(rawPath, options);
}

function wantsJson(req) {
  const accept = req.headers.accept || "";
  return req.xhr || accept.includes("application/json");
}

function respondProcessResult(req, res, payload, statusCode = 200) {
  if (wantsJson(req)) {
    return res.status(statusCode).json(payload);
  }

  return res.status(statusCode).render("index", {
    transcript: payload.transcript || null,
    transcriptFile: payload.transcriptFile || null,
    error: payload.error || null,
    initialService: "v2t" // Default fallback for render results
  });
}

function normalizeErrorMessage(error) {
  if (!error) return "Something went wrong during processing.";

  if (error instanceof multer.MulterError) {
    if (error.code === "LIMIT_FILE_SIZE") {
      return "Video is too large. Maximum allowed size is 500 MB.";
    }
    return `Upload error: ${error.message}`;
  }

  const lower = String(error.message || error).toLowerCase();
  if (lower.includes("invalid data found when processing input")) {
    return "Could not read this video file. Please upload a valid video format.";
  }
  if (lower.includes("spawn eftype")) {
    return "FFmpeg binary is incompatible on this system. Install ffmpeg and set FFMPEG_PATH in .env.";
  }
  if (lower.includes("ffmpeg")) {
    return "FFmpeg error while converting video. Please verify ffmpeg installation and input video format.";
  }
  if (lower.includes("fetch") || lower.includes("network") || lower.includes("econnrefused")) {
    return "First-time model download requires internet. Retry when online, or check firewall/proxy.";
  }

  return error.message || "Something went wrong during processing.";
}

app.get("/", (req, res) => {
  res.render("index", {
    transcript: null,
    transcriptFile: null,
    error: null,
    initialService: "v2t"
  });
});

app.get("/video-to-audio", (req, res) => {
  res.render("index", {
    transcript: null,
    transcriptFile: null,
    error: null,
    initialService: "v2a"
  });
});

app.get("/video-to-text", (req, res) => {
  res.render("index", {
    transcript: null,
    transcriptFile: null,
    error: null,
    initialService: "v2t"
  });
});

app.get("/audio-to-text", (req, res) => {
  res.render("index", {
    transcript: null,
    transcriptFile: null,
    error: null,
    initialService: "a2t"
  });
});

app.get("/api/health", (req, res) => {
  res.json({
    ok: true,
    message: "Server is running",
    model: process.env.XENOVA_WHISPER_MODEL || "Xenova/whisper-tiny.en",
    razorpayKeyId: process.env.RAZORPAY_KEY_ID || "",
  });
});

// Razorpay Order creation endpoint
app.post("/api/payment/order", async (req, res) => {
  try {
    const amount = parseInt(process.env.RAZORPAY_COFFEE_AMOUNT || "30") * 100; // Amount in paise
    const options = {
      amount,
      currency: "INR",
      receipt: `coffee_${Date.now()}`,
    };
    const order = await razorpay.orders.create(options);
    res.json({ orderId: order.id, amount, currency: "INR" });
  } catch (error) {
    console.error("Razorpay order error:", error);
    res.status(500).json({ error: "Failed to create payment order." });
  }
});

async function downloadUrl(url, dest) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Failed to download from ${url}: ${response.statusText}`);
  const stream = fs.createWriteStream(dest);
  const body = Readable.fromWeb(response.body);
  await finished(body.pipe(stream));
}

async function processTranscription(req, res) {
  let videoPath;
  let audioPath;
  let rawPath;
  let transcriptPath;

  try {
    const isUrl = req.body && req.body.videoUrl;
    if (!req.file && !isUrl) {
      throw new Error("Please upload a file or provide a video URL.");
    }

    const baseId = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    
    if (isUrl) {
      videoPath = path.join(uploadsDir, `${baseId}.video_url`);
      await downloadUrl(req.body.videoUrl, videoPath);
    } else {
      videoPath = req.file.path;
    }

    const baseName = isUrl ? baseId : path.parse(req.file.filename).name;
    audioPath = path.join(outputsDir, `${baseName}.mp3`);
    rawPath = path.join(outputsDir, `${baseName}.asr.raw`);
    transcriptPath = path.join(outputsDir, `${baseName}.txt`);

    // If input is already audio, we just convert/ensure it's MP3 for download and PCM for ASR
    const isAudioInput = !isUrl && req.file.mimetype.startsWith("audio/");
    
    if (isAudioInput) {
      // Just copy/convert to mp3 for the "download audio" feature
      await convertVideoToMp3(videoPath, audioPath); 
    } else {
      await convertVideoToMp3(videoPath, audioPath);
    }

    await convertToRawPCM16k(audioPath, rawPath);
    const result = await transcribeAudio(rawPath, { language: req.body.language });
    
    // Normalize data (handle chunking)
    const segments = Array.isArray(result) ? result : [result]; 
    const fullText = segments.map(s => s.text).join(" ").trim();
    
    // Extract real chunks if they exist
    const allChunks = segments.flatMap(s => s.chunks || [{timestamp: [0, 5], text: s.text}]);

    let srtIndex = 1;
    const srtLines = allChunks.map((chunk) => {
      const start = formatSrtTime(chunk.timestamp[0] || 0);
      const end = formatSrtTime(chunk.timestamp[1] || chunk.timestamp[0] + 5);
      return `${srtIndex++}\n${start} --> ${end}\n${chunk.text.trim()}\n`;
    }).join("\n");

    const vttLines = "WEBVTT\n\n" + allChunks.map((chunk) => {
      const start = formatVttTime(chunk.timestamp[0] || 0);
      const end = formatVttTime(chunk.timestamp[1] || chunk.timestamp[0] + 5);
      return `${start} --> ${end}\n${chunk.text.trim()}\n`;
    }).join("\n");

    const srtPath = path.join(outputsDir, `${baseName}.srt`);
    const vttPath = path.join(outputsDir, `${baseName}.vtt`);

    await fsp.writeFile(transcriptPath, fullText, "utf-8");
    await fsp.writeFile(srtPath, srtLines, "utf-8");
    await fsp.writeFile(vttPath, vttLines, "utf-8");

    return respondProcessResult(req, res, {
      transcript: fullText,
      transcriptFile: path.basename(transcriptPath),
      audioFile: path.basename(audioPath),
      srtFile: path.basename(srtPath),
      vttFile: path.basename(vttPath),
      chunks: allChunks, // For the UI table
      error: null,
    });
  } catch (error) {
    console.error("Process error:", error);
    return respondProcessResult(
      req,
      res,
      {
        transcript: null,
        transcriptFile: null,
        audioFile: null,
        srtFile: null,
        vttFile: null,
        error: normalizeErrorMessage(error),
      },
      400
    );
  } finally {
    if (videoPath) {
      fsp.unlink(videoPath).catch(() => {});
    }
    // We keep audioPath and transcriptPath for download. 
    // They will eventually fill up disk, but for this demo/task we leave them.
    if (rawPath) {
      fsp.unlink(rawPath).catch(() => {});
    }
  }
}

function runUploadAndProcess(req, res) {
  upload.single("video")(req, res, async (uploadError) => {
    if (uploadError) {
      return respondProcessResult(
        req,
        res,
        {
          transcript: null,
          transcriptFile: null,
          error: normalizeErrorMessage(uploadError),
        },
        400
      );
    }

    return processTranscription(req, res);
  });
}

app.post("/api/process", (req, res) => {
  return runUploadAndProcess(req, res);
});

// Fallback route for non-JS form submit.
app.post("/process", (req, res) => {
  return runUploadAndProcess(req, res);
});

app.get("/download/:filename", async (req, res) => {
  const safeName = path.basename(req.params.filename);
  const filePath = path.join(outputsDir, safeName);

  try {
    await fsp.access(filePath, fs.constants.F_OK);
    res.download(filePath);
  } catch (error) {
    res.status(404).send("File not found.");
  }
});

app.post("/api/cleanup", async (req, res) => {
  const { files } = req.body;
  if (!files || !Array.isArray(files)) {
    return res.status(400).json({ error: "No files provided for cleanup." });
  }

  for (const file of files) {
    const safeName = path.basename(file);
    const filePath = path.join(outputsDir, safeName);
    try {
      await fsp.unlink(filePath);
    } catch (err) {
      // Ignore if file already deleted
    }
  }

  res.json({ ok: true, message: "Cleanup successful." });
});

// Ensure all unexpected errors still return JSON for XHR callers.
app.use((error, req, res, next) => {
  console.error("Unhandled error:", error);
  return respondProcessResult(
    req,
    res,
    {
      transcript: null,
      transcriptFile: null,
      error: normalizeErrorMessage(error),
    },
    500
  );
});

ensureDirs()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Server running at http://localhost:${PORT}`);
    });
  })
  .catch((error) => {
    console.error("Failed to initialize directories:", error);
    process.exit(1);
  });
