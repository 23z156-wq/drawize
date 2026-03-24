// Interactive Drawing App
const videoElement = document.getElementById('videoElement');
const drawingCanvas = document.getElementById('drawingCanvas');
const drawingCtx = drawingCanvas.getContext('2d');
const uiCanvas = document.getElementById('uiCanvas');
const uiCtx = uiCanvas.getContext('2d');
const instructions = document.getElementById('instructions');

let width = window.innerWidth;
let height = window.innerHeight;

function resizeCanvas() {
    width = window.innerWidth;
    height = window.innerHeight;
    drawingCanvas.width = width;
    drawingCanvas.height = height;
    uiCanvas.width = width;
    uiCanvas.height = height;
}

window.addEventListener('resize', resizeCanvas);
resizeCanvas();

const colors = [
    '#ff0000ff', '#ffe600ff', '#00a2ffff', '#f00ca4ff', '#088d08ff'
];
let colorIndex = 0;
let currentColor = colors[colorIndex];

// Stroke Data Structure to support moving components and undoing
class Stroke {
    constructor(color) {
        this.color = color;
        this.points = [];
        this.offsetX = 0;
        this.offsetY = 0;
    }
    draw(ctx) {
        if (this.points.length < 2) return;
        ctx.beginPath();
        ctx.moveTo(this.points[0].x + this.offsetX, this.points[0].y + this.offsetY);
        for (let i = 1; i < this.points.length; i++) {
            ctx.lineTo(this.points[i].x + this.offsetX, this.points[i].y + this.offsetY);
        }
        ctx.strokeStyle = this.color;
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.shadowBlur = 15;
        ctx.shadowColor = this.color;

        // Improve drawing performance
        ctx.stroke();
    }
}

let strokes = [];
let currentStroke = null;
let draggedStroke = null;
let dragStartX = 0;
let dragStartY = 0;
let strokeStartOffsetX = 0;
let strokeStartOffsetY = 0;

function undoLastStroke() {
    if (strokes.length > 0) {
        strokes.pop();
    }
}

// Sparkler Particles (Firecracker effect)
let particles = [];
class Sparkle {
    constructor(x, y, color) {
        this.x = x;
        this.y = y;
        const angle = Math.random() * Math.PI * 2;
        const speed = Math.random() * 8 + 4; // Faster explosion matching firecrackers
        this.vx = Math.cos(angle) * speed;
        this.vy = Math.sin(angle) * speed;
        this.life = 1;
        this.decay = Math.random() * 0.08 + 0.03;

        // Randomly mix color with pure white for bright sparks
        this.color = (Math.random() > 0.4) ? '#ffffff' : color;
        this.size = Math.random() * 3 + 1;

        // Trail points
        this.history = [{ x: this.x, y: this.y }];
    }
    update() {
        this.history.push({ x: this.x, y: this.y });
        if (this.history.length > 3) this.history.shift();

        this.x += this.vx;
        this.y += this.vy;

        // Adds friction and gravity to mimic real sparks
        this.vx *= 0.92;
        this.vy *= 0.92;
        this.vy += 0.3; // gravity pulling sparks down

        this.life -= this.decay;
    }
    draw(ctx) {
        if (this.history.length < 2) return;
        ctx.beginPath();
        ctx.moveTo(this.history[0].x, this.history[0].y);
        for (let i = 1; i < this.history.length; i++) {
            ctx.lineTo(this.history[i].x, this.history[i].y);
        }
        ctx.lineTo(this.x, this.y);
        ctx.strokeStyle = this.color;
        ctx.lineWidth = this.size;
        ctx.globalAlpha = this.life;
        ctx.shadowBlur = 15;
        ctx.shadowColor = this.color;
        ctx.stroke();
        ctx.globalAlpha = 1;
    }
}

// Helpers
function getDist(p1, p2) {
    return Math.sqrt(Math.pow(p1.x - p2.x, 2) + Math.pow(p1.y - p2.y, 2));
}

// Find if pinch is grabbing a stroke within range
function findStrokeAt(x, y) {
    for (let i = strokes.length - 1; i >= 0; i--) {
        const stroke = strokes[i];
        for (let p of stroke.points) {
            const px = p.x + stroke.offsetX;
            const py = p.y + stroke.offsetY;
            if (getDist({ x, y }, { x: px, y: py }) < 45) { // 45px grab radius
                return stroke;
            }
        }
    }
    return null;
}

// Hand State functions
function isIndexFingerUp(landmarks) {
    const wrist = landmarks[0];
    const indexTipDist = getDist(landmarks[8], wrist);
    const indexPipDist = getDist(landmarks[6], wrist);
    const midTipDist = getDist(landmarks[12], wrist);
    const midPipDist = getDist(landmarks[10], wrist);
    const ringTipDist = getDist(landmarks[16], wrist);
    const ringPipDist = getDist(landmarks[14], wrist);

    // Ensure index is extended, and the rest are curled back
    return (indexTipDist > indexPipDist) &&
        (midTipDist < midPipDist) &&
        (ringTipDist < ringPipDist);
}

function isPinching(landmarks) {
    const thumbTip = landmarks[4];
    const indexTip = landmarks[8];
    const dx = (thumbTip.x - indexTip.x) * width;
    const dy = (thumbTip.y - indexTip.y) * height;
    return Math.sqrt(dx * dx + dy * dy) < 45;
}

let lastPinchState = false;
let pinchCooldown = 0;
let isDrawing = false;

// Input listeners
window.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() === 'c') strokes = [];
    if (e.key.toLowerCase() === 'z' || (e.ctrlKey && e.key === 'z')) undoLastStroke();
});

// Adding onscreen Undo button as an extra since requested "undo option"
const undoBtn = document.createElement('button');
undoBtn.innerHTML = '&#8634; Undo';
undoBtn.style.position = 'absolute';
undoBtn.style.top = '20px';
undoBtn.style.right = '20px';
undoBtn.style.zIndex = '50';
undoBtn.style.padding = '10px 20px';
undoBtn.style.fontSize = '18px';
undoBtn.style.fontWeight = 'bold';
undoBtn.style.background = 'rgba(255, 255, 255, 0.15)';
undoBtn.style.backdropFilter = 'blur(10px)';
undoBtn.style.color = '#fff';
undoBtn.style.border = '1px solid rgba(255,255,255,0.4)';
undoBtn.style.borderRadius = '8px';
undoBtn.style.cursor = 'pointer';
undoBtn.style.transition = 'background 0.2s';
undoBtn.onmouseover = () => undoBtn.style.background = 'rgba(255,255,255,0.3)';
undoBtn.onmouseout = () => undoBtn.style.background = 'rgba(255,255,255,0.15)';
document.body.appendChild(undoBtn);
undoBtn.addEventListener('click', undoLastStroke);

// Primary Loop Function (Called ~30 FPS from Web Cam frame)
function onResults(results) {
    uiCtx.clearRect(0, 0, width, height);

    // Always clear and redraw the strokes since we can move them around
    drawingCtx.clearRect(0, 0, width, height);
    for (let s of strokes) {
        s.draw(drawingCtx);
    }
    if (currentStroke) {
        currentStroke.draw(drawingCtx);
    }

    if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
        if (!instructions.classList.contains('hidden')) instructions.classList.add('hidden');

        const landmarks = results.multiHandLandmarks[0];

        // Mirror coordinates mapping
        const mirroredLandmarks = landmarks.map(lm => ({ x: 1 - lm.x, y: lm.y, z: lm.z }));

        window.drawConnectors(uiCtx, mirroredLandmarks, window.HAND_CONNECTIONS, { color: '#00ffff', lineWidth: 2 });
        window.drawLandmarks(uiCtx, mirroredLandmarks, { color: '#00ffff', lineWidth: 1, radius: 3 });

        const indexTip = mirroredLandmarks[8];
        const cx = indexTip.x * width;
        const cy = indexTip.y * height;

        // Calculate average Pinch point between index/thumb
        const thumbTip = mirroredLandmarks[4];
        const pinchX = ((thumbTip.x + indexTip.x) / 2) * width;
        const pinchY = ((thumbTip.y + indexTip.y) / 2) * height;

        const pinching = isPinching(mirroredLandmarks);
        if (pinchCooldown > 0) pinchCooldown--;

        const drawingGesture = isIndexFingerUp(mirroredLandmarks) && !pinching;

        if (pinching) {
            if (!lastPinchState) {
                // Just started pinching: determine if grasping a stroke or empty space
                draggedStroke = findStrokeAt(pinchX, pinchY);
                if (draggedStroke) {
                    dragStartX = pinchX;
                    dragStartY = pinchY;
                    strokeStartOffsetX = draggedStroke.offsetX;
                    strokeStartOffsetY = draggedStroke.offsetY;
                } else if (pinchCooldown === 0) {
                    // Changing color via pinch
                    colorIndex = (colorIndex + 1) % colors.length;
                    currentColor = colors[colorIndex];
                    pinchCooldown = 30;

                    // Large sparkle burst on color change
                    for (let i = 0; i < 30; i++) particles.push(new Sparkle(cx, cy, currentColor));
                }
            } else if (draggedStroke) {
                // Dragging a grabbed stroke
                draggedStroke.offsetX = strokeStartOffsetX + (pinchX - dragStartX);
                draggedStroke.offsetY = strokeStartOffsetY + (pinchY - dragStartY);

                // Render visual grab highlighter ring
                uiCtx.beginPath();
                uiCtx.arc(pinchX, pinchY, 20, 0, Math.PI * 2);
                uiCtx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
                uiCtx.setLineDash([5, 5])
                uiCtx.lineWidth = 2;
                uiCtx.stroke();
                uiCtx.setLineDash([])
            }
        } else {
            // Relinquish dragging
            draggedStroke = null;
        }

        lastPinchState = pinching;

        if (drawingGesture) {
            if (!isDrawing) {
                currentStroke = new Stroke(currentColor);
                isDrawing = true;
            }
            currentStroke.points.push({ x: cx, y: cy });

            // Continuous heavy firecracker sparks while drawing alone
            for (let i = 0; i < 3; i++) {
                particles.push(new Sparkle(cx, cy, currentColor));
            }
        } else {
            if (isDrawing && currentStroke) {
                strokes.push(currentStroke);
                currentStroke = null;
            }
            isDrawing = false;
        }
    } else {
        // Hand left screen entirely
        if (isDrawing && currentStroke) {
            strokes.push(currentStroke);
            currentStroke = null;
        }
        isDrawing = false;
        draggedStroke = null;
        lastPinchState = false;
    }

    // Draw particles overlay
    for (let i = particles.length - 1; i >= 0; i--) {
        particles[i].update();
        particles[i].draw(uiCtx);
        if (particles[i].life <= 0) particles.splice(i, 1);
    }
}

// MediaPipe Configs
const hands = new window.Hands({ locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}` });
hands.setOptions({
    maxNumHands: 1,
    modelComplexity: 1,
    minDetectionConfidence: 0.7,
    minTrackingConfidence: 0.7
});
hands.onResults(onResults);

const camera = new window.Camera(videoElement, {
    onFrame: async () => await hands.send({ image: videoElement }),
    width: 1280,
    height: 720
});
camera.start();
