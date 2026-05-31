const modelURL = "./model/model.json";
const metadataURL = "./model/metadata.json";

const startButton = document.getElementById("start-webcam");
const stopButton = document.getElementById("stop-webcam");
const uploadInput = document.getElementById("image-upload");
const statusText = document.getElementById("status");
const predictionLabel = document.getElementById("prediction-label");
const topConfidence = document.getElementById("top-confidence");
const confidenceList = document.getElementById("confidence-list");
const webcamContainer = document.getElementById("webcam-container");
const imagePreview = document.getElementById("image-preview");
const imagePreviewBox = document.getElementById("image-preview-box");

let model = null;
let webcam = null;
let isWebcamActive = false;
let labels = [];

async function verifyModelFiles() {
  try {
    const [modelResp, metaResp] = await Promise.all([
      fetch(modelURL, { method: "HEAD" }),
      fetch(metadataURL, { method: "HEAD" }),
    ]);
    if (!modelResp.ok || !metaResp.ok) {
      throw new Error("無法讀取 model/model.json 或 model/metadata.json，請確認模型檔案是否存在並可透過 HTTP 存取。");
    }
    return true;
  } catch (error) {
    throw error;
  }
}

async function loadModel() {
  if (window.location.protocol === "file:") {
    statusText.textContent = "請透過 HTTP 伺服器開啟此頁面，例如：python3 -m http.server 8000";
    return;
  }

  try {
    statusText.textContent = "模型載入中...";
    await verifyModelFiles();
    model = await tmImage.load(modelURL, metadataURL);
    labels = model.getLabels ? model.getLabels() : (await fetch(metadataURL).then(r => r.json())).labels;
    statusText.textContent = "模型已載入，請選擇攝像頭或上傳圖片。";
    buildConfidenceRows(labels);
  } catch (error) {
    const message = error?.message || "未知錯誤";
    statusText.textContent = `模型載入失敗：${message}`;
    console.error(error);
  }
}

function buildConfidenceRows(labels) {
  confidenceList.innerHTML = "";
  labels.forEach(label => {
    const item = document.createElement("div");
    item.className = "confidence-item";
    item.innerHTML = `
      <strong><span>${label}</span><span class="score">0.0%</span></strong>
      <div class="progress"><div class="progress-fill"></div></div>
    `;
    confidenceList.appendChild(item);
  });
}

function updatePredictionDisplay(predictions) {
  if (!predictions || predictions.length === 0) {
    predictionLabel.textContent = "等待辨識...";
    topConfidence.textContent = "--";
    return;
  }

  const sorted = predictions.slice().sort((a, b) => b.probability - a.probability);
  const top = sorted[0];
  predictionLabel.textContent = top.className;
  topConfidence.textContent = `${(top.probability * 100).toFixed(1)}%`;

  const rows = confidenceList.querySelectorAll(".confidence-item");
  predictions.forEach((prediction, index) => {
    const row = rows[index];
    if (!row) return;
    const scoreLabel = row.querySelector(".score");
    const fill = row.querySelector(".progress-fill");
    scoreLabel.textContent = `${(prediction.probability * 100).toFixed(1)}%`;
    fill.style.width = `${prediction.probability * 100}%`;
  });
}

async function predictImage(element) {
  if (!model) return;
  try {
    const predictions = await model.predict(element);
    updatePredictionDisplay(predictions);
  } catch (error) {
    console.error("圖片辨識失敗", error);
    statusText.textContent = "圖片辨識失敗，請重試。";
  }
}

async function startWebcam() {
  if (!model) {
    await loadModel();
  }
  if (isWebcamActive) return;

  try {
    webcam = new tmImage.Webcam(320, 320, true);
    await webcam.setup({ facingMode: "environment" });
    await webcam.play();
    webcamContainer.innerHTML = "";
    webcamContainer.appendChild(webcam.canvas);
    isWebcamActive = true;
    startButton.disabled = true;
    stopButton.disabled = false;
    statusText.textContent = "攝像頭已啟動，正在進行即時辨識...";
    requestAnimationFrame(webcamLoop);
  } catch (error) {
    statusText.textContent = "無法啟動攝像頭，請確認權限是否允許。";
    console.error(error);
  }
}

function stopWebcam() {
  if (!isWebcamActive || !webcam) return;
  webcam.stop();
  webcamContainer.innerHTML = "<div class=\"placeholder\">請按「啟動攝像頭」</div>";
  isWebcamActive = false;
  startButton.disabled = false;
  stopButton.disabled = true;
  statusText.textContent = "攝像頭已停止。您仍可上傳圖片進行辨識。";
}

async function webcamLoop() {
  if (!isWebcamActive || !webcam) return;
  webcam.update();
  const predictions = await model.predict(webcam.canvas);
  updatePredictionDisplay(predictions);
  requestAnimationFrame(webcamLoop);
}

uploadInput.addEventListener("change", async event => {
  const file = event.target.files[0];
  if (!file) return;

  const imageUrl = URL.createObjectURL(file);
  imagePreview.src = imageUrl;
  imagePreview.style.display = "block";
  imagePreviewBox.querySelector(".placeholder").style.display = "none";

  const img = new Image();
  img.crossOrigin = "anonymous";
  img.onload = async () => {
    await predictImage(img);
    URL.revokeObjectURL(imageUrl);
  };
  img.src = imageUrl;
});

startButton.addEventListener("click", startWebcam);
stopButton.addEventListener("click", stopWebcam);

window.addEventListener("load", loadModel);
