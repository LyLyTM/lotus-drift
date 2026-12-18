import assert from "node:assert/strict";
import test from "node:test";

import {
  BOAT_RADIUS,
  PETALS_PER_LEVEL,
  WORLD,
  createGame,
  currentSpeed,
  mulberry32,
  spawnInterval,
  step,
} from "../src/game.js";

const DT = 1 / 60;

function run(state, input, seconds) {
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i += 1) step(state, input, DT);
  return state;
}

test("rng is deterministic for a seed and stays in [0, 1)", () => {
  const a = mulberry32(42);
  const b = mulberry32(42);
  for (let i = 0; i < 1000; i += 1) {
    const v = a();
    assert.equal(v, b());
    assert.ok(v >= 0 && v < 1);
  }
});

test("same seed + same input replays identically", () => {
  const play = () => run(createGame({ seed: 7 }), { x: 0.4, y: -0.2 }, 12);
  const a = play();
  const b = play();
  assert.equal(a.score, b.score);
  assert.equal(a.lives, b.lives);
  assert.equal(a.boat.x, b.boat.x);
  assert.equal(a.petals.length, b.petals.length);
  assert.equal(a.rocks.length, b.rocks.length);
});

test("boat is clamped inside the pond", () => {
  const s = run(createGame({ seed: 1 }), { x: -1, y: -1 }, 5);
  assert.equal(s.boat.x, BOAT_RADIUS);
  assert.equal(s.boat.y, BOAT_RADIUS + 40);
  const s2 = run(createGame({ seed: 1 }), { x: 1, y: 1 }, 5);
  assert.equal(s2.boat.x, WORLD.width - BOAT_RADIUS);
  assert.equal(s2.boat.y, WORLD.height - BOAT_RADIUS);
});

test("pointer target glides the boat without overshooting", () => {
  const s = createGame({ seed: 1 });
  const target = { targetX: s.boat.x + 30, targetY: s.boat.y };
  run(s, target, 2);
  assert.ok(Math.abs(s.boat.x - target.targetX) < 1.5);
});

test("collecting petals scores, builds combo, and levels up", () => {
  const s = createGame({ seed: 3 });
  for (let i = 0; i < PETALS_PER_LEVEL; i += 1) {
    s.petals.push({ x: s.boat.x, y: s.boat.y, r: 11, phase: 0, golden: false });
    step(s, {}, DT);
  }
  assert.equal(s.petalsCollected, PETALS_PER_LEVEL);
  assert.equal(s.level, 2);
  assert.equal(s.combo, PETALS_PER_LEVEL);
  assert.ok(s.score >= PETALS_PER_LEVEL * 10);
  assert.ok(s.events.includes("level"));
});

test("golden petal is worth five normal petals", () => {
  const s = createGame({ seed: 3 });
  s.petals.push({ x: s.boat.x, y: s.boat.y, r: 11, phase: 0, golden: true });
  step(s, {}, DT);
  assert.equal(s.score, 50);
});

test("a missed petal breaks the combo", () => {
  const s = createGame({ seed: 3 });
  s.combo = 6;
  s.petals.push({ x: 40, y: WORLD.height + 30, r: 11, phase: 0, golden: false });
  step(s, {}, DT);
  assert.equal(s.combo, 0);
});

test("hitting a rock costs a life and grants brief invulnerability", () => {
  const s = createGame({ seed: 3 });
  s.rocks.push({ x: s.boat.x, y: s.boat.y, r: 17, spin: 0 });
  step(s, {}, DT);
  assert.equal(s.lives, 2);
  assert.ok(s.invulnerableFor > 0);
  // A second rock during invulnerability passes through harmlessly.
  s.rocks.push({ x: s.boat.x, y: s.boat.y, r: 17, spin: 0 });
  step(s, {}, DT);
  assert.equal(s.lives, 2);
});

test("three hits end the game and freeze the state", () => {
  const s = createGame({ seed: 3 });
  for (let hit = 0; hit < 3; hit += 1) {
    s.invulnerableFor = 0;
    s.rocks.push({ x: s.boat.x, y: s.boat.y, r: 17, spin: 0 });
    step(s, {}, DT);
  }
  assert.equal(s.status, "over");
  const score = s.score;
  run(s, { x: 1, y: 0 }, 2);
  assert.equal(s.score, score);
});

test("difficulty scales: faster current, denser spawns, with floors", () => {
  assert.ok(currentSpeed(5) > currentSpeed(1));
  assert.ok(spawnInterval(5) < spawnInterval(1));
  assert.equal(spawnInterval(100), 0.34);
});

test("spawning produces both petals and rocks over time", () => {
  const s = createGame({ seed: 11 });
  let sawPetal = false;
  let sawRock = false;
  for (let i = 0; i < 60 * 30 && !(sawPetal && sawRock); i += 1) {
    step(s, {}, DT);
    sawPetal ||= s.petals.length > 0;
    sawRock ||= s.rocks.length > 0;
    s.lives = 3; // keep the idle boat alive for the observation window
    s.status = "playing";
  }
  assert.ok(sawPetal && sawRock);
});
