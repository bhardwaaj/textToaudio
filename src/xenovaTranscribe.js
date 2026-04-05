const path = require("path");
const fs = require("fs/promises");
const { pathToFileURL } = require("url");

let cachedModelId = null;
let transcriberPromise = null;

async function getTranscriber() {
  const modelId = process.env.XENOVA_WHISPER_MODEL || "Xenova/whisper-tiny.en";
  if (cachedModelId !== modelId || !transcriberPromise) {
    cachedModelId = modelId;
    transcriberPromise = (async () => {
      const { pipeline } = await import("@xenova/transformers");
      console.log(`[xenova] Loading ASR model: ${modelId} (first run may download weights)`);
      return pipeline("automatic-speech-recognition", modelId);
    })();
  }
  return transcriberPromise;
}

/**
 * @param {string} rawPath - Path to 16 kHz mono f32le raw PCM file
 */
async function transcribeWithXenova(rawPath, options = {}) {
  const transcriber = await getTranscriber();
  const buffer = await fs.readFile(rawPath);
  const audioData = new Float32Array(
    buffer.buffer,
    buffer.byteOffset,
    buffer.byteLength / Float32Array.BYTES_PER_ELEMENT
  );

  const transcriberOptions = {
    chunk_length_s: 30,
    return_timestamps: true,
  };

  if (options.language && options.language !== "auto") {
    transcriberOptions.language = options.language;
  }

  const out = await transcriber(audioData, transcriberOptions);
  return out;
}

module.exports = { transcribeWithXenova };
