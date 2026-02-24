(function () {
  "use strict";

  const CANVAS_W = 1280;
  const CANVAS_H = 720;
  const GROUND_Y = 540;
  const CELL = 50;
  const PLAYER_SIZE = 44;
  const BASE_SPEED = 8;

  const MODE_CUBE = 0;
  const MODE_SHIP = 1;
  const MODE_BALL = 2;
  const MODE_UFO = 3;

  const OBJ_BLOCK = 0;
  const OBJ_SPIKE = 1;
  const OBJ_PORTAL_SHIP = 2;
  const OBJ_PORTAL_CUBE = 3;
  const OBJ_PORTAL_BALL = 4;
  const OBJ_PORTAL_UFO = 5;
  const OBJ_PAD_YELLOW = 6;
  const OBJ_PAD_PINK = 7;
  const OBJ_PAD_RED = 8;
  const OBJ_GRAVITY_PORTAL = 9;
  const OBJ_SPEED_SLOW = 10;
  const OBJ_SPEED_FAST = 11;
  const OBJ_SPEED_FASTER = 12;
  const OBJ_SPEED_NORMAL = 13;
  const OBJ_SAWBLADE = 14;
  const OBJ_MOVING_PLATFORM = 15;
  const OBJ_DECO_PILLAR = 16;
  const OBJ_DECO_GLOW = 17;
  const OBJ_SPIKE_DOWN = 18;

  const COLORS = {
    bg: "#0A0A1A",
    ground: "#1A0A2E",
    groundLine: "#FF0066",
    player: "#00FFFF",
    playerTrail: "rgba(0,255,255,0.3)",
    spike: "#FF0066",
    block: "#2A1A3E",
    blockEdge: "#FF00FF",
    portalShip: "#FF69B4",
    portalCube: "#FFD700",
    portalBall: "#00FF00",
    portalUfo: "#FFA500",
    gravityPortal: "#4444FF",
    padYellow: "#FFD700",
    padPink: "#FF69B4",
    padRed: "#FF0000",
    sawblade: "#FF0066",
    movingPlatform: "#00FFFF",
    speedSlow: "#00AAFF",
    speedFast: "#FFAA00",
    speedFaster: "#FF4400",
    white: "#FFFFFF",
    particle: "#FF0066",
    decoPillar: "#1A0A3E",
    decoGlow: "#FF006644",
  };

  const BPM = 140;
  const BEAT_INTERVAL = 60000 / BPM;

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;

  const uiOverlay = document.getElementById("ui-overlay");
  const progressBar = document.getElementById("progress-bar");
  const progressText = document.getElementById("progress-text");
  const attemptCounter = document.getElementById("attempt-counter");
  const pauseBtn = document.getElementById("pause-btn");
  const pauseMenu = document.getElementById("pause-menu");
  const deathScreen = document.getElementById("death-screen");
  const completeScreen = document.getElementById("complete-screen");
  const startScreen = document.getElementById("start-screen");
  const deathAttempt = document.getElementById("death-attempt");
  const deathPercent = document.getElementById("death-percent");
  const finalAttempts = document.getElementById("final-attempts");
  const finalTime = document.getElementById("final-time");

  let gameState = "start";
  let attempts = 1;
  let startTime = 0;
  let inputDown = false;
  let inputJustPressed = false;
  let paused = false;
  let cameraX = 0;
  let speedMul = 1.0;
  let beatTimer = 0;
  let beatPulse = 0;
  let shakeTimer = 0;
  let shakeIntensity = 0;
  let flashTimer = 0;
  let flashColor = "#FFFFFF";
  let levelEndX = 0;
  let audioCtx = null;
  let musicPlaying = false;
  let musicStartTime = 0;
  let gainNode = null;

  const particles = [];
  const trails = [];
  const speedLines = [];
  const bgStars = [];

  for (let i = 0; i < 120; i++) {
    bgStars.push({
      x: Math.random() * CANVAS_W * 6,
      y: Math.random() * CANVAS_H,
      size: Math.random() * 2 + 0.5,
      brightness: Math.random(),
    });
  }

  for (let i = 0; i < 15; i++) {
    speedLines.push({
      x: Math.random() * CANVAS_W,
      y: Math.random() * CANVAS_H,
      len: Math.random() * 150 + 80,
      speed: Math.random() * 6 + 4,
      alpha: Math.random() * 0.3 + 0.1,
    });
  }

  const player = {
    x: 200,
    y: GROUND_Y - PLAYER_SIZE,
    vy: 0,
    rotation: 0,
    mode: MODE_CUBE,
    gravityFlipped: false,
    onGround: false,
    dead: false,
    width: PLAYER_SIZE,
    height: PLAYER_SIZE,
  };

  function buildLevel() {
    const objects = [];
    const deco = [];
    let col = 0;

    function addObj(type, c, row, extra) {
      const o = {
        type: type,
        x: c * CELL,
        y: GROUND_Y - row * CELL - CELL,
        w: CELL,
        h: CELL,
      };
      if (extra) Object.assign(o, extra);
      objects.push(o);
      return o;
    }

    function addDeco(type, c, row, extra) {
      const d = {
        type: type,
        x: c * CELL,
        y: GROUND_Y - row * CELL - CELL,
        w: CELL,
        h: CELL,
      };
      if (extra) Object.assign(d, extra);
      deco.push(d);
    }

    function spike(c, row) { addObj(OBJ_SPIKE, c, row || 1); }
    function spikeDown(c, row) { addObj(OBJ_SPIKE_DOWN, c, row || 1); }
    function block(c, row) { addObj(OBJ_BLOCK, c, row || 1); }
    function sawblade(c, row) { addObj(OBJ_SAWBLADE, c, row || 1, { radius: CELL * 0.5, spinAngle: 0 }); }
    function padY(c) { addObj(OBJ_PAD_YELLOW, c, 1, { h: CELL * 0.4, y: GROUND_Y - CELL * 0.4 }); }
    function padP(c) { addObj(OBJ_PAD_PINK, c, 1, { h: CELL * 0.4, y: GROUND_Y - CELL * 0.4 }); }
    function padR(c) { addObj(OBJ_PAD_RED, c, 1, { h: CELL * 0.4, y: GROUND_Y - CELL * 0.4 }); }
    function portalShip(c) { addObj(OBJ_PORTAL_SHIP, c, 2, { h: CELL * 3, y: GROUND_Y - CELL * 4 }); }
    function portalCube(c) { addObj(OBJ_PORTAL_CUBE, c, 2, { h: CELL * 3, y: GROUND_Y - CELL * 4 }); }
    function portalBall(c) { addObj(OBJ_PORTAL_BALL, c, 2, { h: CELL * 3, y: GROUND_Y - CELL * 4 }); }
    function portalUfo(c) { addObj(OBJ_PORTAL_UFO, c, 2, { h: CELL * 3, y: GROUND_Y - CELL * 4 }); }
    function gravPortal(c) { addObj(OBJ_GRAVITY_PORTAL, c, 2, { h: CELL * 3, y: GROUND_Y - CELL * 4 }); }
    function speedSlow(c) { addObj(OBJ_SPEED_SLOW, c, 2, { h: CELL * 3, y: GROUND_Y - CELL * 4 }); }
    function speedFast(c) { addObj(OBJ_SPEED_FAST, c, 2, { h: CELL * 3, y: GROUND_Y - CELL * 4 }); }
    function speedFaster(c) { addObj(OBJ_SPEED_FASTER, c, 2, { h: CELL * 3, y: GROUND_Y - CELL * 4 }); }
    function speedNormal(c) { addObj(OBJ_SPEED_NORMAL, c, 2, { h: CELL * 3, y: GROUND_Y - CELL * 4 }); }

    function pillar(c, height) {
      for (let r = 1; r <= height; r++) addDeco(OBJ_DECO_PILLAR, c, r);
    }
    function glow(c, row) { addDeco(OBJ_DECO_GLOW, c, row || 1); }

    col = 15;
    pillar(8, 5);
    glow(10, 1);
    glow(12, 2);

    spike(col); col += 2;
    spike(col); col += 2;
    block(col, 1); spike(col + 1); col += 3;
    padY(col); col += 3;
    spike(col); spike(col + 1); col += 3;
    block(col, 1); block(col, 2); spike(col + 1); col += 3;
    pillar(col - 1, 4);
    padP(col); col += 4;
    spike(col); spike(col + 1); spike(col + 2); col += 4;
    glow(col, 3);
    block(col, 1); block(col + 1, 1); block(col + 1, 2); spike(col + 2); col += 4;
    padY(col); col += 2;
    spike(col); col += 2;
    spike(col); spike(col + 1); col += 3;
    block(col, 1); spike(col + 1); spike(col - 1); col += 3;
    padR(col); col += 5;

    portalShip(col); col += 3;
    pillar(col, 6);
    glow(col + 1, 4);

    col += 2;
    let shipStart = col;
    block(col, 1); block(col, 2); col += 4;
    spike(col, 3); spike(col, 4); col += 3;
    block(col, 6); block(col, 7); col += 2;
    spike(col, 5); col += 3;
    block(col, 1); block(col, 2); block(col, 3); col += 3;
    sawblade(col, 4); col += 3;
    spike(col, 2); spike(col, 6); col += 2;
    block(col, 1); block(col, 8); col += 2;
    spike(col, 3); spike(col, 5); col += 3;
    sawblade(col, 3); col += 2;
    spike(col, 1); spike(col, 7); col += 3;
    glow(col, 5);
    block(col, 4); block(col, 5); col += 3;
    spike(col, 2); spike(col, 6); spike(col + 1, 4); col += 3;

    speedFast(col); col += 2;
    pillar(col, 3);

    sawblade(col + 2, 5); col += 4;
    spike(col, 1); spike(col, 7); col += 2;
    block(col, 3); block(col, 4); block(col, 5); col += 3;
    spike(col, 2); spike(col, 6); col += 3;

    portalBall(col); col += 3;
    speedNormal(col); col += 2;
    glow(col, 2);
    pillar(col + 1, 7);

    col += 3;
    spike(col); col += 2;
    gravPortal(col); col += 3;
    spikeDown(col); spikeDown(col + 1); col += 3;
    gravPortal(col); col += 3;
    spike(col); spike(col + 1); spike(col + 2); col += 4;
    glow(col - 1, 4);
    gravPortal(col); col += 3;
    spikeDown(col); spikeDown(col + 1); spikeDown(col + 2); col += 4;
    gravPortal(col); col += 3;
    spike(col); col += 2;
    sawblade(col, 3); col += 3;
    spike(col); spike(col + 1); col += 3;
    gravPortal(col); col += 3;
    spikeDown(col); col += 2;
    gravPortal(col); col += 3;

    portalUfo(col); col += 3;
    pillar(col, 5);
    glow(col + 1, 3);

    col += 2;
    spike(col, 2); spike(col, 5); col += 2;
    block(col, 3); block(col, 4); col += 2;
    spike(col, 1); spike(col, 6); col += 2;
    sawblade(col, 4); col += 3;
    spike(col, 2); spike(col, 5); col += 2;
    block(col, 1); block(col, 7); col += 2;

    speedFaster(col); col += 2;

    spike(col, 3); spike(col, 5); col += 2;
    sawblade(col, 2); col += 2;
    spike(col, 4); spike(col, 6); col += 2;
    block(col, 1); block(col, 2); block(col, 7); block(col, 8); col += 2;
    spike(col, 3); spike(col, 5); col += 2;
    sawblade(col, 6); col += 3;
    spike(col, 1); spike(col, 4); spike(col, 7); col += 2;
    glow(col, 4);
    block(col, 3); block(col, 5); col += 2;
    spike(col, 2); spike(col, 6); col += 3;

    portalCube(col); col += 3;
    speedFast(col); col += 2;
    pillar(col, 8);

    col += 2;
    spike(col); spike(col + 1); col += 3;
    block(col, 1); block(col, 2); spike(col + 1); col += 3;
    padP(col); col += 3;
    spike(col); spike(col + 1); spike(col + 2); col += 4;
    block(col, 1); block(col, 2); block(col, 3); col += 2;
    spike(col); col += 2;
    padR(col); col += 5;
    sawblade(col, 2); col += 3;
    spike(col); spike(col + 1); spike(col + 2); spike(col + 3); col += 5;
    glow(col, 2);
    block(col, 1); block(col + 1, 1); block(col + 1, 2); block(col + 2, 1); block(col + 2, 2); block(col + 2, 3);
    spike(col + 3); col += 5;
    padY(col); col += 3;
    spike(col); spike(col + 1); col += 3;
    padP(col); col += 3;
    spike(col); col += 2;
    block(col, 1); block(col, 2); spike(col + 1, 2); col += 3;
    spike(col); spike(col + 1); spike(col + 2); col += 4;

    speedNormal(col); col += 3;

    col += 10;
    levelEndX = col * CELL;

    return { objects, deco };
  }

  let levelData = buildLevel();

  function resetPlayer() {
    player.x = 200;
    player.y = GROUND_Y - PLAYER_SIZE;
    player.vy = 0;
    player.rotation = 0;
    player.mode = MODE_CUBE;
    player.gravityFlipped = false;
    player.onGround = false;
    player.dead = false;
    cameraX = 0;
    speedMul = 1.0;
    particles.length = 0;
    trails.length = 0;
  }

  function startMusic() {
    if (musicPlaying) return;
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();

    gainNode = audioCtx.createGain();
    gainNode.gain.value = 0.35;
    gainNode.connect(audioCtx.destination);

    musicStartTime = audioCtx.currentTime;
    musicPlaying = true;

    playBeat();
  }

  function playBeat() {
    if (!musicPlaying || !audioCtx) return;

    const now = audioCtx.currentTime;
    const elapsed = now - musicStartTime;
    const beatSec = 60 / BPM;
    const nextBeat = musicStartTime + Math.ceil(elapsed / beatSec) * beatSec;

    const scheduleAhead = 0.2;
    let t = nextBeat;

    for (let i = 0; i < 8; i++) {
      if (t > now + scheduleAhead) break;
      t += beatSec;
    }

    const end = now + scheduleAhead;
    t = nextBeat;

    while (t < end) {
      const beatNum = Math.round((t - musicStartTime) / beatSec);

      const kick = audioCtx.createOscillator();
      const kickGain = audioCtx.createGain();
      kick.type = "sine";
      kick.frequency.setValueAtTime(150, t);
      kick.frequency.exponentialRampToValueAtTime(40, t + 0.08);
      kickGain.gain.setValueAtTime(0.6, t);
      kickGain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
      kick.connect(kickGain);
      kickGain.connect(gainNode);
      kick.start(t);
      kick.stop(t + 0.15);

      if (beatNum % 2 === 1) {
        const snare = audioCtx.createOscillator();
        const snareGain = audioCtx.createGain();
        const noise = audioCtx.createOscillator();
        const noiseGain = audioCtx.createGain();

        snare.type = "triangle";
        snare.frequency.value = 200;
        snareGain.gain.setValueAtTime(0.3, t);
        snareGain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
        snare.connect(snareGain);
        snareGain.connect(gainNode);
        snare.start(t);
        snare.stop(t + 0.1);

        noise.type = "sawtooth";
        noise.frequency.value = 4000;
        noiseGain.gain.setValueAtTime(0.15, t);
        noiseGain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
        noise.connect(noiseGain);
        noiseGain.connect(gainNode);
        noise.start(t);
        noise.stop(t + 0.06);
      }

      if (beatNum % 4 === 0) {
        const bass = audioCtx.createOscillator();
        const bassGain = audioCtx.createGain();
        const notes = [55, 65.41, 73.42, 82.41];
        const noteIdx = Math.floor(beatNum / 4) % notes.length;
        bass.type = "sawtooth";
        bass.frequency.value = notes[noteIdx];
        bassGain.gain.setValueAtTime(0.2, t);
        bassGain.gain.exponentialRampToValueAtTime(0.001, t + beatSec * 2);
        bass.connect(bassGain);
        bassGain.connect(gainNode);
        bass.start(t);
        bass.stop(t + beatSec * 2);
      }

      if (beatNum % 2 === 0) {
        const hat = audioCtx.createOscillator();
        const hatGain = audioCtx.createGain();
        hat.type = "square";
        hat.frequency.value = 8000;
        hatGain.gain.setValueAtTime(0.06, t);
        hatGain.gain.exponentialRampToValueAtTime(0.001, t + 0.03);
        hat.connect(hatGain);
        hatGain.connect(gainNode);
        hat.start(t);
        hat.stop(t + 0.03);
      }

      if (beatNum % 8 === 0 && beatNum > 0) {
        const synth = audioCtx.createOscillator();
        const synthGain = audioCtx.createGain();
        const synthFilter = audioCtx.createBiquadFilter();
        const melodyNotes = [440, 523.25, 659.25, 523.25, 440, 392, 349.23, 392];
        const mIdx = Math.floor(beatNum / 8) % melodyNotes.length;
        synth.type = "square";
        synth.frequency.value = melodyNotes[mIdx];
        synthFilter.type = "lowpass";
        synthFilter.frequency.value = 2000;
        synthGain.gain.setValueAtTime(0.12, t);
        synthGain.gain.exponentialRampToValueAtTime(0.001, t + beatSec * 3);
        synth.connect(synthFilter);
        synthFilter.connect(synthGain);
        synthGain.connect(gainNode);
        synth.start(t);
        synth.stop(t + beatSec * 3);
      }

      t += beatSec;
    }

    if (musicPlaying) setTimeout(playBeat, 100);
  }

  function stopMusic() {
    musicPlaying = false;
  }

  function spawnParticles(x, y, color, count, spread, life) {
    for (let i = 0; i < count; i++) {
      particles.push({
        x: x,
        y: y,
        vx: (Math.random() - 0.5) * spread,
        vy: (Math.random() - 0.5) * spread,
        life: life || 40,
        maxLife: life || 40,
        color: color,
        size: Math.random() * 6 + 2,
      });
    }
  }

  function addTrail(x, y, color) {
    trails.push({ x: x, y: y, life: 15, maxLife: 15, color: color, size: PLAYER_SIZE * 0.8 });
  }

  function aabb(a, b) {
    return a.x < b.x + b.w && a.x + a.width > b.x && a.y < b.y + b.h && a.y + a.height > b.y;
  }

  function triangleHit(px, py, pw, ph, tx, ty, tw, th, flipped) {
    const cx = tx + tw / 2;
    const tipY = flipped ? ty + th : ty;
    const baseY = flipped ? ty : ty + th;

    const testPoints = [
      { x: px + 4, y: py + 4 },
      { x: px + pw - 4, y: py + 4 },
      { x: px + pw / 2, y: py + ph / 2 },
      { x: px + 4, y: py + ph - 4 },
      { x: px + pw - 4, y: py + ph - 4 },
    ];

    for (const p of testPoints) {
      if (p.x < tx || p.x > tx + tw) continue;
      const ratio = Math.abs(p.x - cx) / (tw / 2);
      const edgeY = tipY + (baseY - tipY) * ratio;
      if (flipped) {
        if (p.y >= edgeY && p.y <= baseY) return true;
      } else {
        if (p.y <= edgeY && p.y >= tipY) return true;
      }
    }
    return false;
  }

  function circleHit(px, py, pw, ph, cx, cy, radius) {
    const closestX = Math.max(px, Math.min(cx, px + pw));
    const closestY = Math.max(py, Math.min(cy, py + ph));
    const dx = cx - closestX;
    const dy = cy - closestY;
    return dx * dx + dy * dy < radius * radius;
  }

  function killPlayer() {
    if (player.dead) return;
    player.dead = true;
    shakeTimer = 20;
    shakeIntensity = 12;
    flashTimer = 8;
    flashColor = "#FF0066";
    spawnParticles(player.x + PLAYER_SIZE / 2, player.y + PLAYER_SIZE / 2, "#FF0066", 30, 12, 50);
    spawnParticles(player.x + PLAYER_SIZE / 2, player.y + PLAYER_SIZE / 2, "#00FFFF", 15, 8, 40);

    setTimeout(function () {
      attempts++;
      showDeath();
    }, 600);
  }

  function showDeath() {
    gameState = "dead";
    deathAttempt.textContent = attempts;
    const pct = Math.floor(getProgress() * 100);
    deathPercent.textContent = pct + "%";
    deathScreen.classList.remove("hidden");
    stopMusic();
  }

  function getProgress() {
    if (levelEndX === 0) return 0;
    return Math.min(1, Math.max(0, player.x / levelEndX));
  }

  function updatePlayer(dt) {
    const gravity = player.gravityFlipped ? -0.9 : 0.9;
    const currentSpeed = BASE_SPEED * speedMul;

    player.x += currentSpeed;
    cameraX = player.x - 300;

    switch (player.mode) {
      case MODE_CUBE:
        player.vy += gravity;
        player.y += player.vy;

        if (!player.gravityFlipped) {
          if (player.y >= GROUND_Y - PLAYER_SIZE) {
            player.y = GROUND_Y - PLAYER_SIZE;
            player.vy = 0;
            player.onGround = true;
          } else {
            player.onGround = false;
          }
        } else {
          if (player.y <= 60) {
            player.y = 60;
            player.vy = 0;
            player.onGround = true;
          } else {
            player.onGround = false;
          }
        }

        if (inputJustPressed && player.onGround) {
          player.vy = player.gravityFlipped ? 15 : -15;
          player.onGround = false;
          spawnParticles(player.x + PLAYER_SIZE / 2, player.y + PLAYER_SIZE, "#00FFFF", 5, 4, 15);
        }

        if (!player.onGround) {
          player.rotation += player.gravityFlipped ? -8 : 8;
        } else {
          player.rotation = Math.round(player.rotation / 90) * 90;
        }
        break;

      case MODE_SHIP:
        if (inputDown) {
          player.vy += player.gravityFlipped ? 0.6 : -0.6;
        } else {
          player.vy += gravity * 0.5;
        }
        player.vy = Math.max(-10, Math.min(10, player.vy));
        player.y += player.vy;

        if (player.y >= GROUND_Y - PLAYER_SIZE) {
          player.y = GROUND_Y - PLAYER_SIZE;
          player.vy = 0;
        }
        if (player.y <= 60) {
          player.y = 60;
          player.vy = 0;
        }

        player.rotation = player.vy * 3;
        player.onGround = false;
        break;

      case MODE_BALL:
        player.vy += gravity;
        player.y += player.vy;

        if (!player.gravityFlipped) {
          if (player.y >= GROUND_Y - PLAYER_SIZE) {
            player.y = GROUND_Y - PLAYER_SIZE;
            player.vy = 0;
            player.onGround = true;
          } else {
            player.onGround = false;
          }
        } else {
          if (player.y <= 60) {
            player.y = 60;
            player.vy = 0;
            player.onGround = true;
          } else {
            player.onGround = false;
          }
        }

        if (inputJustPressed && player.onGround) {
          player.gravityFlipped = !player.gravityFlipped;
          player.vy = player.gravityFlipped ? -8 : 8;
          player.onGround = false;
          spawnParticles(player.x + PLAYER_SIZE / 2, player.y + PLAYER_SIZE / 2, "#00FF00", 8, 6, 20);
        }

        player.rotation += player.gravityFlipped ? -6 : 6;
        break;

      case MODE_UFO:
        player.vy += gravity * 0.7;
        if (inputJustPressed) {
          player.vy = player.gravityFlipped ? 7 : -7;
          spawnParticles(player.x + PLAYER_SIZE / 2, player.y + PLAYER_SIZE, "#FFA500", 4, 3, 12);
        }
        player.vy = Math.max(-10, Math.min(10, player.vy));
        player.y += player.vy;

        if (player.y >= GROUND_Y - PLAYER_SIZE) {
          player.y = GROUND_Y - PLAYER_SIZE;
          player.vy = 0;
        }
        if (player.y <= 60) {
          player.y = 60;
          player.vy = 0;
        }

        player.rotation = player.vy * 2;
        player.onGround = false;
        break;
    }

    for (const obj of levelData.objects) {
      if (obj.x + obj.w < cameraX - 100 || obj.x > cameraX + CANVAS_W + 100) continue;

      switch (obj.type) {
        case OBJ_BLOCK:
          if (aabb(player, obj)) {
            const fromLeft = (player.x + player.width) - obj.x;
            const fromRight = (obj.x + obj.w) - player.x;
            const fromTop = (player.y + player.height) - obj.y;
            const fromBottom = (obj.y + obj.h) - player.y;

            if (fromLeft < fromRight && fromLeft < fromTop && fromLeft < fromBottom) {
              killPlayer();
            } else if (!player.gravityFlipped && fromTop <= fromBottom) {
              player.y = obj.y - player.height;
              player.vy = 0;
              player.onGround = true;
            } else if (player.gravityFlipped && fromBottom <= fromTop) {
              player.y = obj.y + obj.h;
              player.vy = 0;
              player.onGround = true;
            } else {
              killPlayer();
            }
          }
          break;

        case OBJ_SPIKE:
          if (triangleHit(player.x, player.y, player.width, player.height, obj.x, obj.y, obj.w, obj.h, false)) {
            killPlayer();
          }
          break;

        case OBJ_SPIKE_DOWN:
          if (triangleHit(player.x, player.y, player.width, player.height, obj.x, obj.y, obj.w, obj.h, true)) {
            killPlayer();
          }
          break;

        case OBJ_SAWBLADE:
          if (circleHit(player.x, player.y, player.width, player.height, obj.x + obj.w / 2, obj.y + obj.h / 2, (obj.radius || CELL * 0.45))) {
            killPlayer();
          }
          break;

        case OBJ_PORTAL_SHIP:
          if (aabb(player, obj) && player.mode !== MODE_SHIP) {
            player.mode = MODE_SHIP;
            player.gravityFlipped = false;
            flashTimer = 6;
            flashColor = COLORS.portalShip;
            spawnParticles(player.x + PLAYER_SIZE / 2, player.y + PLAYER_SIZE / 2, COLORS.portalShip, 20, 10, 30);
          }
          break;

        case OBJ_PORTAL_CUBE:
          if (aabb(player, obj) && player.mode !== MODE_CUBE) {
            player.mode = MODE_CUBE;
            player.gravityFlipped = false;
            flashTimer = 6;
            flashColor = COLORS.portalCube;
            spawnParticles(player.x + PLAYER_SIZE / 2, player.y + PLAYER_SIZE / 2, COLORS.portalCube, 20, 10, 30);
          }
          break;

        case OBJ_PORTAL_BALL:
          if (aabb(player, obj) && player.mode !== MODE_BALL) {
            player.mode = MODE_BALL;
            player.gravityFlipped = false;
            flashTimer = 6;
            flashColor = COLORS.portalBall;
            spawnParticles(player.x + PLAYER_SIZE / 2, player.y + PLAYER_SIZE / 2, COLORS.portalBall, 20, 10, 30);
          }
          break;

        case OBJ_PORTAL_UFO:
          if (aabb(player, obj) && player.mode !== MODE_UFO) {
            player.mode = MODE_UFO;
            player.gravityFlipped = false;
            flashTimer = 6;
            flashColor = COLORS.portalUfo;
            spawnParticles(player.x + PLAYER_SIZE / 2, player.y + PLAYER_SIZE / 2, COLORS.portalUfo, 20, 10, 30);
          }
          break;

        case OBJ_GRAVITY_PORTAL:
          if (aabb(player, obj)) {
            if (!obj._triggered) {
              obj._triggered = true;
              player.gravityFlipped = !player.gravityFlipped;
              player.vy = player.gravityFlipped ? -6 : 6;
              flashTimer = 5;
              flashColor = COLORS.gravityPortal;
              spawnParticles(player.x + PLAYER_SIZE / 2, player.y + PLAYER_SIZE / 2, COLORS.gravityPortal, 12, 8, 25);
            }
          } else {
            obj._triggered = false;
          }
          break;

        case OBJ_PAD_YELLOW:
          if (aabb(player, obj)) {
            if (!obj._triggered) {
              obj._triggered = true;
              player.vy = player.gravityFlipped ? 12 : -12;
              player.onGround = false;
              spawnParticles(player.x + PLAYER_SIZE / 2, player.y + PLAYER_SIZE, COLORS.padYellow, 8, 5, 15);
            }
          } else {
            obj._triggered = false;
          }
          break;

        case OBJ_PAD_PINK:
          if (aabb(player, obj)) {
            if (!obj._triggered) {
              obj._triggered = true;
              player.vy = player.gravityFlipped ? 16 : -16;
              player.onGround = false;
              spawnParticles(player.x + PLAYER_SIZE / 2, player.y + PLAYER_SIZE, COLORS.padPink, 8, 5, 15);
            }
          } else {
            obj._triggered = false;
          }
          break;

        case OBJ_PAD_RED:
          if (aabb(player, obj)) {
            if (!obj._triggered) {
              obj._triggered = true;
              player.vy = player.gravityFlipped ? 20 : -20;
              player.onGround = false;
              spawnParticles(player.x + PLAYER_SIZE / 2, player.y + PLAYER_SIZE, COLORS.padRed, 12, 8, 20);
              flashTimer = 4;
              flashColor = "#FF0000";
            }
          } else {
            obj._triggered = false;
          }
          break;

        case OBJ_SPEED_SLOW:
          if (aabb(player, obj)) speedMul = 0.7;
          break;
        case OBJ_SPEED_FAST:
          if (aabb(player, obj)) speedMul = 1.3;
          break;
        case OBJ_SPEED_FASTER:
          if (aabb(player, obj)) speedMul = 1.6;
          break;
        case OBJ_SPEED_NORMAL:
          if (aabb(player, obj)) speedMul = 1.0;
          break;
      }
    }

    if (player.x >= levelEndX && !player.dead) {
      gameState = "complete";
      stopMusic();
      completeScreen.classList.remove("hidden");
      finalAttempts.textContent = attempts;
      const elapsed = Math.floor((Date.now() - startTime) / 1000);
      finalTime.textContent = Math.floor(elapsed / 60) + ":" + String(elapsed % 60).padStart(2, "0");
      spawnParticles(CANVAS_W / 2, CANVAS_H / 2, "#FFD700", 50, 15, 60);
      spawnParticles(CANVAS_W / 2, CANVAS_H / 2, "#00FFFF", 30, 12, 50);
    }
  }

  function updateParticles() {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.1;
      p.life--;
      if (p.life <= 0) particles.splice(i, 1);
    }

    for (let i = trails.length - 1; i >= 0; i--) {
      trails[i].life--;
      if (trails[i].life <= 0) trails.splice(i, 1);
    }
  }

  function updateBeat() {
    if (!audioCtx || !musicPlaying) {
      beatPulse *= 0.92;
      return;
    }
    const elapsed = (audioCtx.currentTime - musicStartTime) * 1000;
    const beatPhase = (elapsed % BEAT_INTERVAL) / BEAT_INTERVAL;
    if (beatPhase < 0.15) {
      beatPulse = 1.0;
    } else {
      beatPulse *= 0.92;
    }
  }

  function drawBackground() {
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    const bgPulse = beatPulse * 0.3;
    const grad = ctx.createRadialGradient(CANVAS_W / 2, CANVAS_H / 2, 0, CANVAS_W / 2, CANVAS_H / 2, CANVAS_W * 0.8);
    grad.addColorStop(0, "rgba(255,0,102," + (0.05 + bgPulse) + ")");
    grad.addColorStop(0.5, "rgba(100,0,200," + (0.03 + bgPulse * 0.5) + ")");
    grad.addColorStop(1, "transparent");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    ctx.save();
    for (const star of bgStars) {
      const sx = ((star.x - cameraX * 0.3) % (CANVAS_W * 2) + CANVAS_W * 2) % (CANVAS_W * 2) - CANVAS_W * 0.5;
      const b = star.brightness + beatPulse * 0.4;
      ctx.fillStyle = "rgba(255,255,255," + Math.min(1, b * 0.6) + ")";
      ctx.fillRect(sx, star.y, star.size, star.size);
    }
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = 0.15 + beatPulse * 0.2;
    for (const line of speedLines) {
      const lx = ((line.x - cameraX * 0.8) % CANVAS_W + CANVAS_W) % CANVAS_W;
      ctx.strokeStyle = "rgba(0,255,255," + line.alpha + ")";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(lx, line.y);
      ctx.lineTo(lx - line.len, line.y);
      ctx.stroke();
      line.x -= line.speed * speedMul;
    }
    ctx.restore();

    const gridAlpha = 0.04 + beatPulse * 0.03;
    ctx.strokeStyle = "rgba(255,0,102," + gridAlpha + ")";
    ctx.lineWidth = 1;
    for (let y = 0; y < CANVAS_H; y += CELL) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(CANVAS_W, y);
      ctx.stroke();
    }
    const gridOffset = cameraX % CELL;
    for (let x = -gridOffset; x < CANVAS_W; x += CELL) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, CANVAS_H);
      ctx.stroke();
    }
  }

  function drawGround() {
    ctx.fillStyle = COLORS.ground;
    ctx.fillRect(0, GROUND_Y, CANVAS_W, CANVAS_H - GROUND_Y);

    ctx.strokeStyle = COLORS.groundLine;
    ctx.lineWidth = 3;
    ctx.shadowColor = COLORS.groundLine;
    ctx.shadowBlur = 10 + beatPulse * 15;
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    ctx.lineTo(CANVAS_W, GROUND_Y);
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.strokeStyle = "rgba(255,0,102,0.08)";
    ctx.lineWidth = 1;
    for (let y = GROUND_Y + CELL; y < CANVAS_H; y += CELL) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(CANVAS_W, y);
      ctx.stroke();
    }
  }

  function drawCeiling() {
    ctx.fillStyle = "rgba(26,10,46,0.6)";
    ctx.fillRect(0, 0, CANVAS_W, 60);
    ctx.strokeStyle = "rgba(255,0,102,0.4)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 60);
    ctx.lineTo(CANVAS_W, 60);
    ctx.stroke();
  }

  function drawBlock(x, y, w, h) {
    ctx.fillStyle = COLORS.block;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = COLORS.blockEdge;
    ctx.lineWidth = 2;
    ctx.shadowColor = COLORS.blockEdge;
    ctx.shadowBlur = 5 + beatPulse * 8;
    ctx.strokeRect(x, y, w, h);
    ctx.shadowBlur = 0;

    ctx.strokeStyle = "rgba(255,0,255,0.2)";
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y + h);
    ctx.moveTo(x + w, y);
    ctx.lineTo(x, y + h);
    ctx.stroke();
  }

  function drawSpike(x, y, w, h, flipped) {
    ctx.fillStyle = COLORS.spike;
    ctx.shadowColor = COLORS.spike;
    ctx.shadowBlur = 8 + beatPulse * 10;
    ctx.beginPath();
    if (flipped) {
      ctx.moveTo(x + w / 2, y + h);
      ctx.lineTo(x, y);
      ctx.lineTo(x + w, y);
    } else {
      ctx.moveTo(x + w / 2, y);
      ctx.lineTo(x, y + h);
      ctx.lineTo(x + w, y + h);
    }
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  function drawSawblade(x, y, w, h, obj) {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const r = (obj.radius || CELL * 0.45);
    obj.spinAngle = (obj.spinAngle || 0) + 5;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((obj.spinAngle * Math.PI) / 180);

    ctx.fillStyle = COLORS.sawblade;
    ctx.shadowColor = COLORS.sawblade;
    ctx.shadowBlur = 10;
    const teeth = 8;
    ctx.beginPath();
    for (let i = 0; i < teeth; i++) {
      const a = (i / teeth) * Math.PI * 2;
      const a2 = ((i + 0.5) / teeth) * Math.PI * 2;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      ctx.lineTo(Math.cos(a2) * r * 0.6, Math.sin(a2) * r * 0.6);
    }
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.fillStyle = COLORS.bg;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawPortal(x, y, w, h, color) {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const rw = w * 0.35;
    const rh = h * 0.48;

    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = 20 + beatPulse * 15;
    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rw, rh, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = "rgba(255,255,255,0.5)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rw * 0.6, rh * 0.6, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.restore();
  }

  function drawPad(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 8 + beatPulse * 5;
    const padH = h * 0.6;
    const padY = y + h - padH;
    ctx.fillRect(x + 4, padY, w - 8, padH);

    ctx.fillStyle = "rgba(255,255,255,0.5)";
    ctx.fillRect(x + 8, padY + 2, w - 16, padH * 0.3);
    ctx.shadowBlur = 0;
  }

  function drawSpeedPortal(x, y, w, h, color) {
    const cx = x + w / 2;
    const cy = y + h / 2;
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = 15;
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;

    ctx.beginPath();
    ctx.moveTo(cx - 8, cy - h * 0.35);
    ctx.lineTo(cx + 12, cy);
    ctx.lineTo(cx - 8, cy + h * 0.35);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx - 18, cy - h * 0.25);
    ctx.lineTo(cx + 2, cy);
    ctx.lineTo(cx - 18, cy + h * 0.25);
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.restore();
  }

  function drawDecoPillar(x, y, w, h) {
    ctx.fillStyle = COLORS.decoPillar;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "rgba(255,0,102,0.15)";
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, w, h);
  }

  function drawDecoGlow(x, y, w, h) {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, w * 1.5);
    grad.addColorStop(0, "rgba(255,0,102," + (0.15 + beatPulse * 0.15) + ")");
    grad.addColorStop(1, "transparent");
    ctx.fillStyle = grad;
    ctx.fillRect(cx - w * 1.5, cy - h * 1.5, w * 3, h * 3);
  }

  function drawObjects() {
    for (const d of levelData.deco) {
      const dx = d.x - cameraX;
      if (dx + d.w < -50 || dx > CANVAS_W + 50) continue;
      if (d.type === OBJ_DECO_PILLAR) drawDecoPillar(dx, d.y, d.w, d.h);
      else if (d.type === OBJ_DECO_GLOW) drawDecoGlow(dx, d.y, d.w, d.h);
    }

    for (const obj of levelData.objects) {
      const ox = obj.x - cameraX;
      if (ox + obj.w < -50 || ox > CANVAS_W + 50) continue;

      switch (obj.type) {
        case OBJ_BLOCK: drawBlock(ox, obj.y, obj.w, obj.h); break;
        case OBJ_SPIKE: drawSpike(ox, obj.y, obj.w, obj.h, false); break;
        case OBJ_SPIKE_DOWN: drawSpike(ox, obj.y, obj.w, obj.h, true); break;
        case OBJ_SAWBLADE: drawSawblade(ox, obj.y, obj.w, obj.h, obj); break;
        case OBJ_PORTAL_SHIP: drawPortal(ox, obj.y, obj.w, obj.h, COLORS.portalShip); break;
        case OBJ_PORTAL_CUBE: drawPortal(ox, obj.y, obj.w, obj.h, COLORS.portalCube); break;
        case OBJ_PORTAL_BALL: drawPortal(ox, obj.y, obj.w, obj.h, COLORS.portalBall); break;
        case OBJ_PORTAL_UFO: drawPortal(ox, obj.y, obj.w, obj.h, COLORS.portalUfo); break;
        case OBJ_GRAVITY_PORTAL: drawPortal(ox, obj.y, obj.w, obj.h, COLORS.gravityPortal); break;
        case OBJ_PAD_YELLOW: drawPad(ox, obj.y, obj.w, obj.h, COLORS.padYellow); break;
        case OBJ_PAD_PINK: drawPad(ox, obj.y, obj.w, obj.h, COLORS.padPink); break;
        case OBJ_PAD_RED: drawPad(ox, obj.y, obj.w, obj.h, COLORS.padRed); break;
        case OBJ_SPEED_SLOW: drawSpeedPortal(ox, obj.y, obj.w, obj.h, COLORS.speedSlow); break;
        case OBJ_SPEED_FAST: drawSpeedPortal(ox, obj.y, obj.w, obj.h, COLORS.speedFast); break;
        case OBJ_SPEED_FASTER: drawSpeedPortal(ox, obj.y, obj.w, obj.h, COLORS.speedFaster); break;
        case OBJ_SPEED_NORMAL: drawSpeedPortal(ox, obj.y, obj.w, obj.h, COLORS.white); break;
      }
    }
  }

  function drawPlayer() {
    if (player.dead) return;

    const px = player.x - cameraX;
    const py = player.y;
    const cx = px + PLAYER_SIZE / 2;
    const cy = py + PLAYER_SIZE / 2;

    addTrail(player.x, player.y, COLORS.playerTrail);

    for (const t of trails) {
      const tx = t.x - cameraX;
      const a = t.life / t.maxLife;
      ctx.globalAlpha = a * 0.4;
      ctx.fillStyle = t.color;
      ctx.fillRect(tx, t.y, t.size * a, t.size * a);
      ctx.globalAlpha = 1;
    }

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((player.rotation * Math.PI) / 180);

    const s = PLAYER_SIZE / 2;
    const pulseS = s + beatPulse * 3;

    ctx.shadowColor = COLORS.player;
    ctx.shadowBlur = 12 + beatPulse * 15;

    switch (player.mode) {
      case MODE_CUBE:
        ctx.fillStyle = COLORS.player;
        ctx.fillRect(-pulseS, -pulseS, pulseS * 2, pulseS * 2);
        ctx.strokeStyle = "#FFFFFF";
        ctx.lineWidth = 2;
        ctx.strokeRect(-pulseS + 3, -pulseS + 3, (pulseS - 3) * 2, (pulseS - 3) * 2);

        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(2, -8, 10, 8);
        ctx.fillStyle = "#0A0A1A";
        ctx.fillRect(6, -6, 5, 5);
        break;

      case MODE_SHIP:
        ctx.fillStyle = COLORS.player;
        ctx.beginPath();
        ctx.moveTo(pulseS, 0);
        ctx.lineTo(-pulseS, -pulseS * 0.8);
        ctx.lineTo(-pulseS * 0.4, 0);
        ctx.lineTo(-pulseS, pulseS * 0.8);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "#FFFFFF";
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = "rgba(0,255,255,0.5)";
        ctx.beginPath();
        ctx.moveTo(-pulseS * 0.4, 0);
        ctx.lineTo(-pulseS - 8, -4);
        ctx.lineTo(-pulseS - 8, 4);
        ctx.closePath();
        ctx.fill();
        break;

      case MODE_BALL:
        ctx.fillStyle = COLORS.player;
        ctx.beginPath();
        ctx.arc(0, 0, pulseS, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#FFFFFF";
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(0, 0, pulseS * 0.5, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath();
        ctx.arc(5, -3, 4, 0, Math.PI * 2);
        ctx.fill();
        break;

      case MODE_UFO:
        ctx.fillStyle = COLORS.player;
        ctx.beginPath();
        ctx.moveTo(0, -pulseS);
        ctx.lineTo(pulseS, pulseS * 0.3);
        ctx.lineTo(-pulseS, pulseS * 0.3);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = "rgba(0,255,255,0.7)";
        ctx.beginPath();
        ctx.ellipse(0, pulseS * 0.3, pulseS * 0.9, pulseS * 0.35, 0, 0, Math.PI);
        ctx.fill();

        ctx.strokeStyle = "#FFFFFF";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, -pulseS);
        ctx.lineTo(pulseS, pulseS * 0.3);
        ctx.lineTo(-pulseS, pulseS * 0.3);
        ctx.closePath();
        ctx.stroke();
        break;
    }

    ctx.shadowBlur = 0;
    ctx.restore();
  }

  function drawParticles() {
    for (const p of particles) {
      const a = p.life / p.maxLife;
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      const size = p.size * a;
      ctx.fillRect(p.x - cameraX - size / 2, p.y - size / 2, size, size);
    }
    ctx.globalAlpha = 1;
  }

  function drawFlash() {
    if (flashTimer > 0) {
      ctx.globalAlpha = flashTimer / 10;
      ctx.fillStyle = flashColor;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      ctx.globalAlpha = 1;
      flashTimer--;
    }
  }

  function drawModeIndicator() {
    const modeNames = ["CUBE", "SHIP", "BALL", "UFO"];
    const modeColors = [COLORS.portalCube, COLORS.portalShip, COLORS.portalBall, COLORS.portalUfo];
    ctx.font = "bold 16px Orbitron, sans-serif";
    ctx.fillStyle = modeColors[player.mode];
    ctx.shadowColor = modeColors[player.mode];
    ctx.shadowBlur = 10;
    ctx.textAlign = "left";
    ctx.fillText(modeNames[player.mode], 20, CANVAS_H - 20);
    ctx.shadowBlur = 0;
  }

  function updateUI() {
    const pct = Math.floor(getProgress() * 100);
    progressBar.style.width = pct + "%";
    progressText.textContent = pct + "%";
    attemptCounter.textContent = "Attempt " + attempts;
  }

  function gameLoop() {
    if (gameState !== "playing") {
      if (gameState === "dead" || gameState === "complete") {
        updateParticles();
        drawBackground();
        drawGround();
        drawCeiling();
        drawObjects();
        drawParticles();
        drawFlash();
      }
      requestAnimationFrame(gameLoop);
      return;
    }

    if (paused) {
      requestAnimationFrame(gameLoop);
      return;
    }

    updateBeat();
    updatePlayer();
    updateParticles();

    if (shakeTimer > 0) {
      const sx = (Math.random() - 0.5) * shakeIntensity;
      const sy = (Math.random() - 0.5) * shakeIntensity;
      ctx.save();
      ctx.translate(sx, sy);
      shakeTimer--;
      shakeIntensity *= 0.9;
    }

    drawBackground();
    drawGround();
    drawCeiling();
    drawObjects();
    drawPlayer();
    drawParticles();
    drawFlash();
    drawModeIndicator();

    if (shakeTimer >= 0) ctx.restore();

    updateUI();
    inputJustPressed = false;

    requestAnimationFrame(gameLoop);
  }

  function startGame() {
    gameState = "playing";
    startTime = Date.now();
    attempts = 1;
    resetPlayer();
    startScreen.classList.add("hidden");
    deathScreen.classList.add("hidden");
    completeScreen.classList.add("hidden");
    uiOverlay.style.display = "flex";
    startMusic();
    levelData.objects.forEach(function (o) { o._triggered = false; });
  }

  function restartLevel() {
    gameState = "playing";
    resetPlayer();
    deathScreen.classList.add("hidden");
    completeScreen.classList.add("hidden");
    startMusic();
    levelData.objects.forEach(function (o) { o._triggered = false; });
  }

  function togglePause() {
    paused = !paused;
    if (paused) {
      pauseMenu.classList.remove("hidden");
      stopMusic();
    } else {
      pauseMenu.classList.add("hidden");
      startMusic();
    }
  }

  function handleDown(e) {
    if (e.type === "keydown" && (e.code === "Space" || e.code === "ArrowUp")) {
      e.preventDefault();
    }
    if (e.type === "keydown" && e.code === "KeyP") {
      if (gameState === "playing") togglePause();
      return;
    }
    if (e.type === "keydown" && e.code === "Escape") {
      if (gameState === "playing" && paused) togglePause();
      return;
    }
    if (!inputDown) inputJustPressed = true;
    inputDown = true;
  }

  function handleUp() {
    inputDown = false;
  }

  window.addEventListener("keydown", handleDown);
  window.addEventListener("keyup", handleUp);
  canvas.addEventListener("mousedown", handleDown);
  canvas.addEventListener("mouseup", handleUp);
  canvas.addEventListener("touchstart", function (e) { e.preventDefault(); handleDown(e); }, { passive: false });
  canvas.addEventListener("touchend", function (e) { e.preventDefault(); handleUp(); }, { passive: false });

  document.getElementById("play-btn").addEventListener("click", function (e) {
    e.stopPropagation();
    startGame();
  });
  document.getElementById("retry-btn").addEventListener("click", function (e) {
    e.stopPropagation();
    restartLevel();
  });
  document.getElementById("replay-btn").addEventListener("click", function (e) {
    e.stopPropagation();
    attempts = 1;
    restartLevel();
  });
  document.getElementById("resume-btn").addEventListener("click", function (e) {
    e.stopPropagation();
    togglePause();
  });
  document.getElementById("restart-btn").addEventListener("click", function (e) {
    e.stopPropagation();
    paused = false;
    pauseMenu.classList.add("hidden");
    attempts = 1;
    restartLevel();
  });
  pauseBtn.addEventListener("click", function (e) {
    e.stopPropagation();
    if (gameState === "playing") togglePause();
  });

  function resizeCanvas() {
    const aspect = CANVAS_W / CANVAS_H;
    const ww = window.innerWidth;
    const wh = window.innerHeight;
    const wa = ww / wh;
    if (wa > aspect) {
      canvas.style.height = wh + "px";
      canvas.style.width = (wh * aspect) + "px";
    } else {
      canvas.style.width = ww + "px";
      canvas.style.height = (ww / aspect) + "px";
    }
  }

  window.addEventListener("resize", resizeCanvas);
  resizeCanvas();

  uiOverlay.style.display = "none";
  gameLoop();
})();
