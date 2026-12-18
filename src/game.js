// Lotus Drift — pure game logic (no DOM), so it can be unit-tested in Node.
//
// You steer a little lotus boat down a pond. Collect drifting petals to
// score (chains build a combo multiplier), dodge the rocks. Three hits
// sink the boat; every 12 petals raises the level and the current speeds up.

export const WORLD = Object.freeze({ width: 480, height: 640 });
export const BOAT_RADIUS = 18;
export const PETAL_RADIUS = 11;
export const ROCK_RADIUS = 17;
export const PETALS_PER_LEVEL = 12;
export const START_LIVES = 3;
export const INVULNERABLE_SECONDS = 1.6;

/** Deterministic RNG (mulberry32) so runs and tests are reproducible. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createGame({ seed = 1 } = {}) {
  return {
    rng: mulberry32(seed),
    time: 0,
    score: 0,
    petalsCollected: 0,
    combo: 0,
    bestCombo: 0,
    lives: START_LIVES,
    level: 1,
    status: "playing", // "playing" | "over"
    boat: { x: WORLD.width / 2, y: WORLD.height - 96, vx: 0, vy: 0 },
    petals: [],
    rocks: [],
    invulnerableFor: 0,
    spawnTimer: 0,
    events: [], // transient: "petal" | "hit" | "level" | "over", for UI/audio
  };
}

/** Downward current speed (px/s) for a level. */
export function currentSpeed(level) {
  return 120 + (level - 1) * 34;
}

/** Seconds between spawns; shrinks as the level rises, with a floor. */
export function spawnInterval(level) {
  return Math.max(0.34, 0.78 - (level - 1) * 0.055);
}

function spawn(state) {
  const { rng } = state;
  const x = 28 + rng() * (WORLD.width - 56);
  // Rocks get a little more common at higher levels, capped at 45%.
  const rockChance = Math.min(0.45, 0.3 + (state.level - 1) * 0.02);
  if (rng() < rockChance) {
    state.rocks.push({ x, y: -ROCK_RADIUS - 4, r: ROCK_RADIUS, spin: rng() * Math.PI * 2 });
  } else {
    state.petals.push({
      x,
      y: -PETAL_RADIUS - 4,
      r: PETAL_RADIUS,
      phase: rng() * Math.PI * 2,
      golden: rng() < 0.08,
    });
  }
}

function clampBoat(state) {
  const b = state.boat;
  b.x = Math.min(WORLD.width - BOAT_RADIUS, Math.max(BOAT_RADIUS, b.x));
  b.y = Math.min(WORLD.height - BOAT_RADIUS, Math.max(BOAT_RADIUS + 40, b.y));
}

function overlaps(a, ar, b, br) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const rr = ar + br;
  return dx * dx + dy * dy <= rr * rr;
}

/**
 * Advance the game by dt seconds.
 * input: { x, y } desired direction in [-1, 1] (keyboard), or
 *        { targetX, targetY } pointer position to glide toward.
 */
export function step(state, input = {}, dt = 1 / 60) {
  state.events = [];
  if (state.status !== "playing" || dt <= 0) return state;
  const stepDt = Math.min(dt, 0.05); // tab-switch guard
  state.time += stepDt;
  if (state.invulnerableFor > 0) state.invulnerableFor -= stepDt;

  // --- boat movement -------------------------------------------------
  const boat = state.boat;
  const maxSpeed = 340;
  if (input.targetX != null && input.targetY != null) {
    const dx = input.targetX - boat.x;
    const dy = input.targetY - boat.y;
    const dist = Math.hypot(dx, dy);
    const reach = maxSpeed * stepDt;
    if (dist > 1) {
      const move = Math.min(dist, reach);
      boat.x += (dx / dist) * move;
      boat.y += (dy / dist) * move;
      boat.vx = (dx / dist) * maxSpeed;
      boat.vy = (dy / dist) * maxSpeed;
    } else {
      boat.vx = 0;
      boat.vy = 0;
    }
  } else {
    const ix = Math.max(-1, Math.min(1, input.x ?? 0));
    const iy = Math.max(-1, Math.min(1, input.y ?? 0));
    const len = Math.hypot(ix, iy) || 1;
    boat.vx = (ix / len) * maxSpeed * Math.min(1, Math.hypot(ix, iy));
    boat.vy = (iy / len) * maxSpeed * Math.min(1, Math.hypot(ix, iy));
    boat.x += boat.vx * stepDt;
    boat.y += boat.vy * stepDt;
  }
  clampBoat(state);

  // --- spawning ------------------------------------------------------
  state.spawnTimer -= stepDt;
  if (state.spawnTimer <= 0) {
    spawn(state);
    state.spawnTimer = spawnInterval(state.level);
  }

  // --- drift + collisions --------------------------------------------
  const fall = currentSpeed(state.level) * stepDt;
  for (const petal of state.petals) {
    petal.y += fall;
    petal.x += Math.sin(state.time * 2.2 + petal.phase) * 14 * stepDt;
  }
  for (const rock of state.rocks) {
    rock.y += fall * 1.06;
    rock.spin += stepDt * 0.4;
  }

  const keptPetals = [];
  for (const petal of state.petals) {
    if (overlaps(boat, BOAT_RADIUS, petal, petal.r)) {
      state.combo += 1;
      state.bestCombo = Math.max(state.bestCombo, state.combo);
      const multiplier = 1 + Math.floor(state.combo / 5);
      state.score += (petal.golden ? 50 : 10) * multiplier;
      state.petalsCollected += 1;
      state.events.push(petal.golden ? "golden" : "petal");
      const newLevel = 1 + Math.floor(state.petalsCollected / PETALS_PER_LEVEL);
      if (newLevel > state.level) {
        state.level = newLevel;
        state.events.push("level");
      }
    } else if (petal.y - petal.r <= WORLD.height) {
      keptPetals.push(petal);
    } else if (state.combo > 0) {
      state.combo = 0; // a petal slipped past: the chain breaks
    }
  }
  state.petals = keptPetals;

  const keptRocks = [];
  for (const rock of state.rocks) {
    if (state.invulnerableFor <= 0 && overlaps(boat, BOAT_RADIUS - 3, rock, rock.r - 2)) {
      state.lives -= 1;
      state.combo = 0;
      state.invulnerableFor = INVULNERABLE_SECONDS;
      state.events.push("hit");
      if (state.lives <= 0) {
        state.status = "over";
        state.events.push("over");
      }
      // the rock that hit us is spent
    } else if (rock.y - rock.r <= WORLD.height) {
      keptRocks.push(rock);
    }
  }
  state.rocks = keptRocks;
  return state;
}
