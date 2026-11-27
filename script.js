const video = document.getElementById("video");
const drawCanvas = document.getElementById("drawCanvas");
const overlayCanvas = document.getElementById("overlayCanvas");

const drawCtx = drawCanvas.getContext("2d");
const overlayCtx = overlayCanvas.getContext("2d");

const colorButtons = document.querySelectorAll(".color");
const eraserBtn = document.getElementById("eraserBtn");
const clearCanvasBtn = document.getElementById("clearCanvas");
const currentToolText = document.getElementById("currentToolText");
const toolPreview = document.getElementById("toolPreview");
const statusText = document.getElementById("statusText");
const toolsBar = document.getElementById("toolsBar");

let selectedColor = "red";
let brushSize = 7;
let eraserMode = false;

let prevX = null;
let prevY = null;

// smoother pointer
let smoothX = null;
let smoothY = null;

// hover color selection cooldown
let hoveredTool = null;
let hoverStartTime = 0;
const HOVER_SELECT_DELAY = 650;

// for moving artwork
let drawingOffsetX = 0;
let drawingOffsetY = 0;
let moveStartHandX = null;
let moveStartHandY = null;
let baseOffsetX = 0;
let baseOffsetY = 0;

// create offscreen canvas to preserve artwork while moving it
const artCanvas = document.createElement("canvas");
const artCtx = artCanvas.getContext("2d");

// neon colors for hand outline
const NEON_HAND = "#00f7ff";
const NEON_POINT = "#39ff14";
const NEON_CURSOR = "#ff00ff";

// -------------------- RESIZE --------------------
function resizeCanvases() {
  const w = window.innerWidth;
  const h = window.innerHeight;

  drawCanvas.width = w;
  drawCanvas.height = h;
  overlayCanvas.width = w;
  overlayCanvas.height = h;

  // preserve old art when resizing
  const oldArt = document.createElement("canvas");
  oldArt.width = artCanvas.width;
  oldArt.height = artCanvas.height;
  oldArt.getContext("2d").drawImage(artCanvas, 0, 0);

  artCanvas.width = w;
  artCanvas.height = h;
  artCtx.clearRect(0, 0, w, h);
  artCtx.drawImage(oldArt, 0, 0, w, h);

  renderArtLayer();
}

window.addEventListener("resize", resizeCanvases);

// -------------------- TOOL LOGIC --------------------
function capitalize(str) {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function setActiveColor(color) {
  selectedColor = color;
  eraserMode = false;

  colorButtons.forEach(btn => btn.classList.remove("active"));
  eraserBtn.classList.remove("active");

  const btn = document.querySelector(`.color.${color}`);
  if (btn) btn.classList.add("active");

  currentToolText.textContent = `${capitalize(color)} Brush`;
  toolPreview.style.background = color;
}

function setEraser() {
  eraserMode = true;
  colorButtons.forEach(btn => btn.classList.remove("active"));
  eraserBtn.classList.add("active");
  currentToolText.textContent = "Eraser";
  toolPreview.style.background = "#ffffff";
}

colorButtons.forEach(button => {
  button.addEventListener("click", () => {
    setActiveColor(button.dataset.color);
  });
});

eraserBtn.addEventListener("click", setEraser);

clearCanvasBtn.addEventListener("click", () => {
  artCtx.clearRect(0, 0, artCanvas.width, artCanvas.height);
  drawingOffsetX = 0;
  drawingOffsetY = 0;
  renderArtLayer();
});

// -------------------- HAND HELPERS --------------------
const TIP_IDS = {
  thumb: 4,
  index: 8,
  middle: 12,
  ring: 16,
  pinky: 20
};

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function distance(p1, p2) {
  return Math.hypot(p1.x - p2.x, p1.y - p2.y);
}

function getFingerStates(landmarks) {
  return {
    index: landmarks[8].y < landmarks[6].y,
    middle: landmarks[12].y < landmarks[10].y,
    ring: landmarks[16].y < landmarks[14].y,
    pinky: landmarks[20].y < landmarks[18].y
  };
}

function isPinching(landmarks) {
  const thumbTip = landmarks[4];
  const indexTip = landmarks[8];
  const pinchDist = distance(thumbTip, indexTip);

  // smaller = pinch
  return pinchDist < 0.055;
}

function getMode(landmarks) {
  const fingers = getFingerStates(landmarks);
  const pinch = isPinching(landmarks);

  if (pinch) return "pinch";

  // 1 finger up => draw
  if (fingers.index && !fingers.middle && !fingers.ring && !fingers.pinky) {
    return "draw";
  }

  // 2 fingers up => move cursor only
  if (fingers.index && fingers.middle && !fingers.ring && !fingers.pinky) {
    return "move";
  }

  return "idle";
}

// -------------------- DRAWING ART LAYER --------------------
function renderArtLayer() {
  drawCtx.clearRect(0, 0, drawCanvas.width, drawCanvas.height);
  drawCtx.drawImage(artCanvas, drawingOffsetX, drawingOffsetY);
}

function drawOnArtLayer(x1, y1, x2, y2) {
  // compensate for current moved artwork position
  const localX1 = x1 - drawingOffsetX;
  const localY1 = y1 - drawingOffsetY;
  const localX2 = x2 - drawingOffsetX;
  const localY2 = y2 - drawingOffsetY;

  artCtx.beginPath();
  artCtx.moveTo(localX1, localY1);
  artCtx.lineTo(localX2, localY2);

  if (eraserMode) {
    artCtx.globalCompositeOperation = "destination-out";
    artCtx.lineWidth = 30;
  } else {
    artCtx.globalCompositeOperation = "source-over";
    artCtx.strokeStyle = selectedColor;
    artCtx.lineWidth = brushSize;
  }

  artCtx.lineCap = "round";
  artCtx.lineJoin = "round";
  artCtx.stroke();
  artCtx.globalCompositeOperation = "source-over";

  renderArtLayer();
}

// -------------------- GESTURE TOOL SELECTION --------------------
function detectToolbarHover(x, y) {
  const allButtons = [...colorButtons, eraserBtn];
  let hovered = null;

  allButtons.forEach(btn => {
    const rect = btn.getBoundingClientRect();
    if (
      x >= rect.left &&
      x <= rect.right &&
      y >= rect.top &&
      y <= rect.bottom
    ) {
      hovered = btn;
    }
  });

  if (hovered !== hoveredTool) {
    hoveredTool = hovered;
    hoverStartTime = performance.now();
  }

  if (hoveredTool) {
    const elapsed = performance.now() - hoverStartTime;
    if (elapsed > HOVER_SELECT_DELAY) {
      if (hoveredTool.classList.contains("color")) {
        setActiveColor(hoveredTool.dataset.color);
      } else if (hoveredTool.id === "eraserBtn") {
        setEraser();
      }
      hoveredTool = null;
    }
  }
}

// -------------------- MAIN HAND RESULTS --------------------
function onResults(results) {
  overlayCtx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);

  if (!results.multiHandLandmarks || results.multiHandLandmarks.length === 0) {
    prevX = null;
    prevY = null;
    moveStartHandX = null;
    moveStartHandY = null;
    statusText.textContent = "No hand detected";
    return;
  }

  const landmarks = results.multiHandLandmarks[0];
  const mode = getMode(landmarks);

  // index fingertip for pointer
  const indexTip = landmarks[8];

  // mirrored X so it matches video
  const rawX = (1 - indexTip.x) * drawCanvas.width;
  const rawY = indexTip.y * drawCanvas.height;

  if (smoothX === null || smoothY === null) {
    smoothX = rawX;
    smoothY = rawY;
  } else {
    smoothX = lerp(smoothX, rawX, 0.42);
    smoothY = lerp(smoothY, rawY, 0.42);
  }

  // ------------- neon hand skeleton -------------
  drawConnectors(overlayCtx, landmarks, HAND_CONNECTIONS, {
    color: NEON_HAND,
    lineWidth: 4
  });

  drawLandmarks(overlayCtx, landmarks, {
    color: NEON_POINT,
    fillColor: NEON_POINT,
    radius: 4
  });

  // glow effect
  overlayCtx.save();
  overlayCtx.shadowBlur = 18;
  overlayCtx.shadowColor = NEON_HAND;
  drawConnectors(overlayCtx, landmarks, HAND_CONNECTIONS, {
    color: NEON_HAND,
    lineWidth: 2
  });
  overlayCtx.restore();

  // pointer
  overlayCtx.beginPath();
  overlayCtx.arc(smoothX, smoothY, 11, 0, Math.PI * 2);
  overlayCtx.fillStyle = eraserMode ? "#ffffff" : NEON_CURSOR;
  overlayCtx.shadowBlur = 22;
  overlayCtx.shadowColor = eraserMode ? "#ffffff" : NEON_CURSOR;
  overlayCtx.fill();
  overlayCtx.shadowBlur = 0;

  // allow hovering over toolbar with finger to select colors
  detectToolbarHover(smoothX, smoothY);

  // ------------- modes -------------
  if (mode === "draw") {
    statusText.textContent = "Mode: DRAW";

    moveStartHandX = null;
    moveStartHandY = null;

    if (prevX === null || prevY === null) {
      prevX = smoothX;
      prevY = smoothY;
    }

    drawOnArtLayer(prevX, prevY, smoothX, smoothY);

    prevX = smoothX;
    prevY = smoothY;
  }

  else if (mode === "move") {
    statusText.textContent = "Mode: MOVE CURSOR";
    prevX = smoothX;
    prevY = smoothY;
    moveStartHandX = null;
    moveStartHandY = null;
  }

  else if (mode === "pinch") {
    statusText.textContent = "Mode: PINCH → MOVE ARTWORK";
    prevX = null;
    prevY = null;

    if (moveStartHandX === null || moveStartHandY === null) {
      moveStartHandX = smoothX;
      moveStartHandY = smoothY;
      baseOffsetX = drawingOffsetX;
      baseOffsetY = drawingOffsetY;
    }

    const dx = smoothX - moveStartHandX;
    const dy = smoothY - moveStartHandY;

    drawingOffsetX = baseOffsetX + dx;
    drawingOffsetY = baseOffsetY + dy;

    renderArtLayer();
  }

  else {
    statusText.textContent = "Mode: IDLE";
    prevX = null;
    prevY = null;
    moveStartHandX = null;
    moveStartHandY = null;
  }
}

// -------------------- MEDIAPIPE --------------------
const hands = new Hands({
  locateFile: (file) =>
    `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
});

hands.setOptions({
  maxNumHands: 1,
  modelComplexity: 1,
  minDetectionConfidence: 0.7,
  minTrackingConfidence: 0.7
});

hands.onResults(onResults);

// -------------------- CAMERA --------------------
async function setupCamera() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        width: 1280,
        height: 720
      },
      audio: false
    });

    video.srcObject = stream;

    video.onloadedmetadata = () => {
      video.play();
      resizeCanvases();
      statusText.textContent = "Camera started. Show your hand!";
    };

    const camera = new Camera(video, {
      onFrame: async () => {
        await hands.send({ image: video });
      },
      width: 1280,
      height: 720
    });

    camera.start();
  } catch (err) {
    console.error(err);
    statusText.textContent =
      "Could not access camera. Please allow webcam permissions.";
  }
}

setupCamera();
resizeCanvases();
setActiveColor("red");
renderArtLayer();