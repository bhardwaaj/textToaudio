const form = document.getElementById("transcribe-form");
const videoInput = document.getElementById("video");
const videoUrlInput = document.getElementById("video-url");
const selectedFile = document.getElementById("selected-file");
const submitBtn = document.getElementById("submit-btn");

const tabFile = document.getElementById("tab-file");
const tabUrl = document.getElementById("tab-url");
const fileInputSection = document.getElementById("file-input-section");
const urlInputSection = document.getElementById("url-input-section");

const progressWrap = document.getElementById("progress-wrap");
const progressLabel = document.getElementById("progress-label");
const progressPercent = document.getElementById("progress-percent");
const progressFill = document.getElementById("progress-fill");

const errorBox = document.getElementById("error-box");
const errorText = document.getElementById("error-text");

const resultBox = document.getElementById("result-box");
const transcriptContent = document.getElementById("transcript-content");
const downloadLink = document.getElementById("download-link");
const downloadAudioLink = document.getElementById("download-audio-link");
const downloadSrtLink = document.getElementById("download-srt-link");
const downloadVttLink = document.getElementById("download-vtt-link");
const resultAudio = document.getElementById("result-audio");
const trySampleBtn = document.getElementById("try-sample-btn");
const languageSelect = document.getElementById("language-select");
const cleanupBtn = document.getElementById("cleanup-btn");

const viewRawBtn = document.getElementById("view-raw-btn");
const viewTableBtn = document.getElementById("view-table-btn");
const copyTextBtn = document.getElementById("copy-text-btn");
const rawTextView = document.getElementById("raw-text-view");
const tableView = document.getElementById("table-view");
const subtitleTableBody = document.getElementById("subtitle-table-body");

const statusDot = document.getElementById("status-dot");
const statusText = document.getElementById("status-text");
const stepUpload = document.getElementById("step-upload");
const stepConvert = document.getElementById("step-convert");
const stepTranscribe = document.getElementById("step-transcribe");
const stepDone = document.getElementById("step-done");

const buyCoffeeBtn = document.getElementById("buy-coffee-btn");
const buyCoffeeBtnBottom = document.getElementById("buy-coffee-btn-bottom");
const unlockMsg = document.getElementById("unlock-msg");

let fakeProgressTimer = null;
let elapsedTimer = null;
const progressHint = document.getElementById("progress-hint");
const elapsedWrap = document.getElementById("elapsed-wrap");
const elapsedEl = document.getElementById("elapsed");

let razorpayKeyId = "";
let isPaid = false;
let currentMode = 'file'; // 'file' or 'url'
let currentService = 'v2t'; // 'v2a', 'v2t', 'a2t'

const mainHeading = document.getElementById("main-heading");
const mainSubtitle = document.getElementById("main-subtitle");
const navLinks = document.querySelectorAll(".main-nav a[data-service]");
const navTryBtn = document.getElementById("nav-try-btn");

const serviceMap = {
  v2a: { 
    title: "Video to Audio Converter", 
    desc: "Extract high-quality MP3 from any video instantly.", 
    mode: 'file', 
    btn: "Extract Audio",
    accept: "video/*",
    instruction: "Supports MP4, MKV, AVI, etc. (Max 500 MB)",
    dropText: "<b>Click to browse</b> or drag and drop your video file here"
  },
  v2t: { 
    title: "Video to Text Transcript", 
    desc: "Generate accurate AI transcripts and subtitles from video.", 
    mode: 'file', 
    btn: "Start Transcription",
    accept: "video/*",
    instruction: "Supports MP4, MKV, AVI, etc. (Max 500 MB)",
    dropText: "<b>Click to browse</b> or drag and drop your video file here"
  },
  a2t: { 
    title: "Audio to Text Converter", 
    desc: "Convert MP3, WAV, and AAC files to text seamlessly.", 
    mode: 'file', 
    btn: "Transcribe Audio",
    accept: "audio/*",
    instruction: "Supports MP3, WAV, AAC, M4A, etc. (Max 500 MB)",
    dropText: "<b>Click to browse</b> or drag and drop your audio file here"
  }
};

// --- Mode Switching ---

tabFile.onclick = () => {
  currentMode = 'file';
  tabFile.classList.add('active');
  tabUrl.classList.remove('active');
  fileInputSection.classList.remove('hidden');
  urlInputSection.classList.add('hidden');
};

tabUrl.onclick = () => {
  currentMode = 'url';
  tabUrl.classList.add('active');
  tabFile.classList.remove('active');
  urlInputSection.classList.remove('hidden');
  fileInputSection.classList.add('hidden');
};

function unlockFeature() {
  isPaid = true;
  videoInput.disabled = false;
  videoUrlInput.disabled = false;
  submitBtn.disabled = false;
  if (unlockMsg) {
    unlockMsg.innerHTML = '☕ <b>Feature Unlocked!</b> Welcome to premium transcription.';
    unlockMsg.classList.add("unlocked");
  }
}

function formatElapsed(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function setProgress(value, label) {
  const safe = Math.max(0, Math.min(100, value));
  progressFill.style.width = `${safe}%`;
  progressPercent.textContent = `${Math.round(safe)}%`;
  if (label) {
    progressLabel.textContent = label;
  }
}

function setStepState(activeIndex, doneUntil = -1) {
  const steps = [stepUpload, stepConvert, stepTranscribe, stepDone];
  steps.forEach((step, idx) => {
    step.classList.remove("active", "done");
    if (idx <= doneUntil) step.classList.add("done");
    if (idx === activeIndex) step.classList.add("active");
  });
}

function handlePayment() {
  if (!razorpayKeyId) {
    alert("Razorpay is not configured on this server. Check your .env file.");
    return;
  }
  
  fetch("/api/payment/order", { method: "POST" })
    .then(res => res.json())
    .then(({ orderId, amount, currency }) => {
      const options = {
        key: razorpayKeyId,
        amount,
        currency,
        name: "Video Transformer App",
        description: "Buy me a coffee!",
        order_id: orderId,
        handler: function (response) {
          alert(`Payment Successful! Feature Unlocked.`);
          unlockFeature();
        },
        theme: { color: "#6366f1" }
      };
      const rzp = new Razorpay(options);
      rzp.open();
    })
    .catch(err => {
      console.error(err);
      alert("Failed to start payment.");
    });
}

if (buyCoffeeBtn) buyCoffeeBtn.onclick = handlePayment;
if (buyCoffeeBtnBottom) buyCoffeeBtnBottom.onclick = handlePayment;

async function checkHealth() {
  try {
    const response = await fetch("/api/health", { headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error("bad");
    const data = await response.json();
    statusDot.classList.remove("bad");
    statusDot.classList.add("ok");
    statusText.textContent = `Engine: ${data.model}`;
    razorpayKeyId = data.razorpayKeyId;
    if (buyCoffeeBtn) buyCoffeeBtn.classList.remove("hidden");
  } catch (error) {
    statusDot.classList.remove("ok");
    statusDot.classList.add("bad");
    statusText.textContent = "Engine Offline";
  }
}

checkHealth();
setInterval(checkHealth, 10000);

function updateServiceUI(serviceKey) {
  const config = serviceMap[serviceKey];
  currentService = serviceKey;
  mainHeading.textContent = config.title;
  mainSubtitle.textContent = config.desc;
  submitBtn.textContent = config.btn;
  videoInput.accept = config.accept;

  const fileInstruction = document.getElementById("file-instruction");
  const fileDropText = document.getElementById("file-drop-text");
  if (fileInstruction) fileInstruction.textContent = config.instruction;
  if (fileDropText) fileDropText.innerHTML = config.dropText;
  
  navLinks.forEach(link => {
    link.classList.toggle('active', link.dataset.service === serviceKey);
  });

  // Small visual feedback
  mainHeading.style.animation = 'none';
  mainHeading.offsetHeight; 
  mainHeading.style.animation = 'fadeIn 0.5s ease-out';
}

updateServiceUI(window.INITIAL_SERVICE || 'v2t');

// --- Try Sample functionality ---
const trySampleAction = () => {
  const sampleUrl = "https://test-videos.co.uk/vids/bigbuckbunny/mp4/h264/360/Big_Buck_Bunny_360_10s_1MB.mp4";
  currentMode = 'url';
  tabUrl.click();
  videoUrlInput.value = sampleUrl;
  updateServiceUI('v2t');
  setTimeout(() => {
    form.dispatchEvent(new Event('submit'));
  }, 100);
};

if (navTryBtn) navTryBtn.onclick = trySampleAction;

// --- Result View Switching ---
viewRawBtn.onclick = () => {
  viewRawBtn.classList.add("active");
  viewTableBtn.classList.remove("active");
  rawTextView.classList.remove("hidden");
  tableView.classList.add("hidden");
};

viewTableBtn.onclick = () => {
  viewTableBtn.classList.add("active");
  viewRawBtn.classList.remove("active");
  tableView.classList.remove("hidden");
  rawTextView.classList.add("hidden");
};

copyTextBtn.onclick = () => {
  navigator.clipboard.writeText(transcriptContent.textContent).then(() => {
    const original = copyTextBtn.textContent;
    copyTextBtn.textContent = "✅ Copied!";
    setTimeout(() => copyTextBtn.textContent = original, 2000);
  });
};

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

function populateSubtitleTable(chunks) {
  subtitleTableBody.innerHTML = "";
  chunks.forEach(chunk => {
    const row = document.createElement("tr");
    row.style.borderBottom = "1px solid var(--border)";
    row.style.cursor = "pointer";
    row.onclick = () => {
      resultAudio.currentTime = chunk.timestamp[0];
      resultAudio.play();
    };
    
    row.innerHTML = `
      <td style="padding: 12px; color: var(--primary); font-weight: 700; white-space: nowrap;">${formatTime(chunk.timestamp[0])}</td>
      <td style="padding: 12px; color: var(--text);">${chunk.text}</td>
    `;
    subtitleTableBody.appendChild(row);
  });
}

let currentResultFiles = [];

// --- Cleanup functionality ---
async function performCleanup() {
  if (currentResultFiles.length === 0) return;
  try {
    const response = await fetch("/api/cleanup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ files: currentResultFiles })
    });
    if (response.ok) {
      currentResultFiles = [];
      resultBox.classList.add("hidden");
      progressWrap.classList.add("hidden");
      selectedFile.textContent = "";
      videoInput.value = "";
      videoUrlInput.value = "";
      alert("Files deleted from server. Your privacy is safe.");
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  } catch (err) {
    console.error("Cleanup error:", err);
  }
}

if (cleanupBtn) cleanupBtn.onclick = performCleanup;

// Track downloads
[downloadLink, downloadAudioLink, downloadSrtLink, downloadVttLink].forEach(el => {
  if (!el) return;
  el.addEventListener('click', () => {
    // Show a hint that files can be cleaned up now
    cleanupBtn.style.boxShadow = "0 0 15px var(--danger)";
    setTimeout(() => cleanupBtn.style.boxShadow = "none", 2000);
  });
});

videoInput.addEventListener("change", () => {
  const file = videoInput.files && videoInput.files[0];
  const instruction = document.getElementById("file-instruction");
  if (file) {
    selectedFile.innerHTML = `<b>Selected:</b> ${file.name} (${Math.ceil(file.size / (1024 * 1024))} MB)`;
    selectedFile.classList.remove("hidden");
    if (instruction) instruction.classList.add("hidden");
  } else {
    selectedFile.classList.add("hidden");
    if (instruction) instruction.classList.remove("hidden");
  }
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  
  const payload = new FormData();
  if (currentMode === 'file') {
    const file = videoInput.files && videoInput.files[0];
    if (!file) return alert("Please select a file first.");
    payload.append("video", file);
  } else {
    const url = videoUrlInput.value.trim();
    if (!url) return alert("Please paste a video URL.");
    payload.append("videoUrl", url);
  }
  payload.append("language", languageSelect.value);

  errorBox.classList.add("hidden");
  resultBox.classList.add("hidden");
  progressWrap.classList.remove("hidden");
  submitBtn.disabled = true;
  setProgress(5, "Contacting server...");
  setStepState(0, -1);

  const xhr = new XMLHttpRequest();
  xhr.open("POST", "/api/process");
  xhr.setRequestHeader("Accept", "application/json");

  xhr.upload.onprogress = (e) => {
    if (e.lengthComputable) {
      const pct = (e.loaded / e.total) * 35;
      setProgress(pct, "Transferring data...");
    }
  };

  xhr.onload = () => {
    submitBtn.disabled = false;
    let data = {};
    try {
      data = JSON.parse(xhr.responseText);
    } catch(e) { data = { error: "Invalid server response." }; }

    if (xhr.status === 200 && !data.error) {
      setProgress(100, "Success");
      setStepState(3, 3);
      transcriptContent.textContent = data.transcript;
      downloadLink.href = `/download/${data.transcriptFile}`;
      if (data.audioFile) {
        downloadAudioLink.href = `/download/${data.audioFile}`;
        downloadAudioLink.classList.remove("hidden");
        resultAudio.src = `/download/${data.audioFile}`;
      } else {
        downloadAudioLink.classList.add("hidden");
      }
      if (data.srtFile) {
        downloadSrtLink.href = `/download/${data.srtFile}`;
        currentResultFiles.push(data.srtFile);
      }
      if (data.vttFile) {
        downloadVttLink.href = `/download/${data.vttFile}`;
        currentResultFiles.push(data.vttFile);
      }
      if (data.transcriptFile) currentResultFiles.push(data.transcriptFile);
      if (data.audioFile) currentResultFiles.push(data.audioFile);
      
      if (data.chunks) populateSubtitleTable(data.chunks);
      resultBox.classList.remove("hidden");
    } else {
      setProgress(0, "Failed");
      errorBox.classList.remove("hidden");
      errorText.textContent = data.error || "Processing failed.";
    }
  };

  xhr.send(payload);
  
  // Fake phase rotation for UI
  let val = 35;
  const t = setInterval(() => {
    if (val < 90) {
      val += (90 - val) * 0.05;
      setProgress(val, val > 70 ? "Engine Processing..." : "Cloud Conversion...");
      if (val > 50) setStepState(1, 0);
      if (val > 80) setStepState(2, 1);
    } else {
      clearInterval(t);
    }
  }, 1000);
});
