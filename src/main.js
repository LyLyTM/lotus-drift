import { WORLD, createGame, step } from "./game.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const els = {
  score: document.getElementById("score"),
  combo: document.getElementById("combo"),
  level: document.getElementById("level"),
  lives: document.getElementById("lives"),
  best: document.getElementById("best"),
  overlay: document.getElementById("overlay"),
  overlayTitle: document.getElementById("overlay-title"),
  overlayText: document.getElementById("overlay-text"),
  startBtn: document.getElementById("start-btn"),
  pauseBtn: document.getElementById("pause-btn"),
};

const BEST_KEY = "lotus-drift-best";
let best = Number(localStorage.getItem(BEST_KEY) ?? 0) || 0;
els.best.textContent = String(best);

let state = createGame({ seed: (Math.random() * 2 ** 31) | 0 });
let running = false;
let paused = false;
let lastTs = null;
const keys = new Set();
let pointer = null; // {x, y} in world coordinates while dragging
const ripples = []; // decorative expanding rings on collect/hit

function currentInput() {
  if (pointer) return { targetX: pointer.x, targetY: pointer.y };
  return {
    x: (keys.has("right") ? 1 : 0) - (keys.has("left") ? 1 : 0),
    y: (keys.has("down") ? 1 : 0) - (keys.has("up") ? 1 : 0),
  };
}

function syncHud() {
  els.score.textContent = String(state.score);
  els.combo.textContent = `×${1 + Math.floor(state.combo / 5)} (${state.combo})`;
  els.level.textContent = String(state.level);
  els.lives.textContent = "🪷".repeat(Math.max(0, state.lives)) || "—";
}

function start() {
  state = createGame({ seed: (Math.random() * 2 ** 31) | 0 });
  ripples.length = 0;
  running = true;
  paused = false;
  els.overlay.hidden = true;
  els.pauseBtn.disabled = false;
  els.pauseBtn.textContent = "Tạm dừng (Space)";
  syncHud();
}

function gameOver() {
  running = false;
  els.pauseBtn.disabled = true;
  if (state.score > best) {
    best = state.score;
    localStorage.setItem(BEST_KEY, String(best));
    els.best.textContent = String(best);
  }
  els.overlayTitle.textContent = "Thuyền đã chìm 🪷";
  els.overlayText.innerHTML =
    `Điểm <strong>${state.score}</strong> · hứng ${state.petalsCollected} cánh hoa · ` +
    `combo dài nhất ${state.bestCombo} · cấp ${state.level}.<br>Kỷ lục: ${best}.`;
  els.startBtn.textContent = "Chơi lại";
  els.overlay.hidden = false;
}

function togglePause() {
  if (!running) return;
  paused = !paused;
  els.pauseBtn.textContent = paused ? "Tiếp tục (Space)" : "Tạm dừng (Space)";
  if (paused) {
    els.overlayTitle.textContent = "Đang tạm dừng";
    els.overlayText.textContent = "Nhấn Space hoặc nút Tiếp tục để trôi tiếp.";
    els.startBtn.textContent = "Tiếp tục";
    els.overlay.hidden = false;
  } else {
    els.overlay.hidden = true;
  }
}

els.startBtn.addEventListener("click", () => (paused ? togglePause() : start()));
els.pauseBtn.addEventListener("click", togglePause);

const KEYMAP = {
  ArrowLeft: "left", a: "left", A: "left",
  ArrowRight: "right", d: "right", D: "right",
  ArrowUp: "up", w: "up", W: "up",
  ArrowDown: "down", s: "down", S: "down",
};
window.addEventListener("keydown", (e) => {
  if (e.code === "Space") {
    e.preventDefault();
    if (running) togglePause();
    else start();
    return;
  }
  if (e.key === "Enter" && !running) start();
  const dir = KEYMAP[e.key];
  if (dir) {
    keys.add(dir);
    e.preventDefault();
  }
});
window.addEventListener("keyup", (e) => {
  const dir = KEYMAP[e.key];
  if (dir) keys.delete(dir);
});

function toWorld(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - rect.left) / rect.width) * WORLD.width,
    y: ((e.clientY - rect.top) / rect.height) * WORLD.height,
  };
}
canvas.addEventListener("pointerdown", (e) => {
  pointer = toWorld(e);
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener("pointermove", (e) => {
  if (pointer) pointer = toWorld(e);
});
const endPointer = () => (pointer = null);
canvas.addEventListener("pointerup", endPointer);
canvas.addEventListener("pointercancel", endPointer);

// ------------------------------------------------------------- drawing
function drawPond(t) {
  const grad = ctx.createLinearGradient(0, 0, 0, WORLD.height);
  grad.addColorStop(0, "#8fd0bd");
  grad.addColorStop(0.6, "#46a58a");
  grad.addColorStop(1, "#2c7d68");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);
  // drifting current streaks
  ctx.strokeStyle = "rgba(255,255,255,0.16)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 14; i += 1) {
    const x = ((i * 97) % WORLD.width) + Math.sin(t * 0.7 + i) * 6;
    const y = ((i * 173 + t * 90) % (WORLD.height + 80)) - 40;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y + 34);
    ctx.stroke();
  }
  // lily pads parked at the banks
  for (const [x, y, r] of [[36, 120, 26], [446, 210, 30], [30, 420, 22], [452, 500, 24]]) {
    ctx.fillStyle = "rgba(24,110,76,0.55)";
    ctx.beginPath();
    ctx.arc(x, y + Math.sin(t + x) * 3, r, 0.4, Math.PI * 2 - 0.4);
    ctx.lineTo(x, y + Math.sin(t + x) * 3);
    ctx.fill();
  }
}

function drawPetal(p) {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(Math.sin(p.phase) * 0.6);
  ctx.fillStyle = p.golden ? "#ffd94d" : "#ffb7d5";
  ctx.strokeStyle = p.golden ? "#d99a16" : "#e97bab";
  ctx.lineWidth = 1.5;
  for (const rot of [-0.7, 0, 0.7]) {
    ctx.save();
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.ellipse(0, -p.r * 0.55, p.r * 0.45, p.r * 0.75, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function drawRock(r) {
  ctx.save();
  ctx.translate(r.x, r.y);
  ctx.rotate(r.spin);
  ctx.fillStyle = "#5d6a66";
  ctx.strokeStyle = "#3d4743";
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < 7; i += 1) {
    const a = (i / 7) * Math.PI * 2;
    const rad = r.r * (0.78 + ((i * 37) % 10) / 34);
    const x = Math.cos(a) * rad;
    const y = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,0.25)";
  ctx.beginPath();
  ctx.ellipse(-r.r * 0.3, -r.r * 0.35, r.r * 0.35, r.r * 0.18, -0.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBoat(t) {
  const b = state.boat;
  const blink = state.invulnerableFor > 0 && Math.floor(t * 10) % 2 === 0;
  ctx.save();
  ctx.translate(b.x, b.y + Math.sin(t * 2.4) * 2);
  ctx.rotate(Math.max(-0.35, Math.min(0.35, b.vx / 900)));
  ctx.globalAlpha = blink ? 0.35 : 1;
  // leaf hull
  ctx.fillStyle = "#1e8a5f";
  ctx.strokeStyle = "#11603f";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, 6, 26, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // lotus bloom
  for (const [rot, color] of [[-0.85, "#ff9ec4"], [-0.42, "#ffb7d5"], [0, "#ffd3e6"], [0.42, "#ffb7d5"], [0.85, "#ff9ec4"]]) {
    ctx.save();
    ctx.rotate(rot);
    ctx.fillStyle = color;
    ctx.strokeStyle = "#e97bab";
    ctx.beginPath();
    ctx.ellipse(0, -12, 7, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = "#ffd94d";
  ctx.beginPath();
  ctx.arc(0, -4, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function draw(t) {
  drawPond(t);
  for (const p of state.petals) drawPetal(p);
  for (const r of state.rocks) drawRock(r);
  drawBoat(t);
  for (let i = ripples.length - 1; i >= 0; i -= 1) {
    const rp = ripples[i];
    rp.r += 90 * (1 / 60);
    rp.a -= 0.03;
    if (rp.a <= 0) ripples.splice(i, 1);
    else {
      ctx.strokeStyle = `rgba(${rp.color},${rp.a})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function frame(ts) {
  requestAnimationFrame(frame);
  const dt = lastTs == null ? 0 : (ts - lastTs) / 1000;
  lastTs = ts;
  if (running && !paused && dt > 0) {
    step(state, currentInput(), dt);
    for (const ev of state.events) {
      if (ev === "petal" || ev === "golden") {
        ripples.push({ x: state.boat.x, y: state.boat.y, r: 14, a: 0.8, color: ev === "golden" ? "255,217,77" : "255,183,213" });
      } else if (ev === "hit") {
        ripples.push({ x: state.boat.x, y: state.boat.y, r: 18, a: 0.9, color: "255,90,90" });
      }
    }
    syncHud();
    if (state.status === "over") gameOver();
  }
  draw(ts / 1000);
}

syncHud();
requestAnimationFrame(frame);
