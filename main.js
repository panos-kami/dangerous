"use strict";

// KAMI OPS // One-page game experience, with all files in this directory.
const views = ["home", "intel", "briefing", "range", "victory"];
const totalTargets = 5;
const gameDuration = 30;

const music = document.getElementById("missionMusic");
const soundToggle = document.getElementById("soundToggle");
const soundLabel = document.getElementById("soundLabel");
const toast = document.getElementById("toast");
let audioContext = null;
let soundEnabled = false;
let currentView = "home";
let gameTimer = null;
let gameActive = false;
let hits = 0;
let timeLeft = gameDuration;
let gameWon = false;

function tell(message) {
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(tell.timeout);
  tell.timeout = setTimeout(() => toast.classList.remove("show"), 2200);
}

function tone(frequency, duration = 0.1, type = "sine", volume = 0.035, delay = 0) {
  if (!soundEnabled) return;
  const AudioClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioClass) return;

  try {
    audioContext = audioContext || new AudioClass();
    if (audioContext.state === "suspended") audioContext.resume();

    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    const start = audioContext.currentTime + delay;
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain).connect(audioContext.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.015);
  } catch (error) {
    // Sound effects are optional; gameplay stays functional.
  }
}

function effect(kind) {
  if (kind === "select") {
    tone(530, 0.075, "triangle", 0.018);
  } else if (kind === "deploy") {
    tone(220, 0.14, "sawtooth", 0.025);
    tone(440, 0.18, "triangle", 0.03, 0.14);
  } else if (kind === "hit") {
    tone(100, 0.10, "square", 0.028);
    tone(610, 0.18, "triangle", 0.024, 0.045);
  } else if (kind === "victory") {
    [392, 523.25, 659.25, 783.99].forEach((frequency, index) => {
      tone(frequency, 0.32, "triangle", 0.045, index * 0.16);
    });
  }
}

async function syncSoundtrack() {
  // Only the intro, mission briefing and extraction have music.
  const musicalScenes = ["home", "briefing", "victory"];
  if (!soundEnabled || !musicalScenes.includes(currentView)) {
    music.pause();
    return;
  }

  music.volume = 0.32;
  try {
    await music.play();
  } catch (error) {
    // Browser autoplay rules: a click on SOUND ON permits playback.
  }
}

soundToggle.addEventListener("click", async () => {
  soundEnabled = !soundEnabled;
  soundToggle.setAttribute("aria-pressed", String(soundEnabled));
  soundLabel.textContent = soundEnabled ? "SOUND ON" : "SOUND OFF";
  if (soundEnabled) {
    effect("select");
    await syncSoundtrack();
    tell("MISSION AUDIO ENABLED");
  } else {
    music.pause();
    tell("MISSION AUDIO MUTED");
  }
});

function showView(name, options = {}) {
  if (!views.includes(name)) name = "home";
  currentView = name;

  document.querySelectorAll(".view").forEach(section => {
    const visible = section.id === `view-${name}`;
    section.classList.toggle("visible", visible);
    section.setAttribute("aria-hidden", String(!visible));
  });

  document.querySelectorAll(".nav-link").forEach(button => {
    const active = button.dataset.view === name;
    button.classList.toggle("active", active);
    if (active) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });

  // Do not leak an active timer into an unrelated page.
  if (name !== "range" && gameActive) {
    stopClock();
    gameActive = false;
    showOverlay("SIMULATION INTERRUPTED", "Return to the range when you're ready.", "RESTART FINAL STAGE");
  }

  if (name === "victory" && !gameWon) {
    document.getElementById("victoryKicker").textContent = "RESTRICTED ACCESS // NOT YET CLEARED";
    document.getElementById("victoryMessage").textContent = "Finish the five-target simulation to unlock your official MVP extraction report.";
  } else if (name === "victory") {
    document.getElementById("victoryKicker").textContent = "AFTER ACTION REPORT // SUCCESS";
    document.getElementById("victoryMessage").textContent = "Five targets cleared. Extraction secured. Congratulations, Agent Kami.";
  }

  if (!options.silent) effect("select");
  syncSoundtrack();
  if (location.hash !== `#${name}`) history.replaceState(null, "", `#${name}`);
  window.scrollTo({ top: 0, behavior: "instant" });
}

document.querySelectorAll("[data-view]").forEach(control => {
  control.addEventListener("click", event => {
    event.preventDefault();
    showView(control.dataset.view);
  });
});

window.addEventListener("hashchange", () => {
  showView(location.hash.slice(1), { silent: true });
});

const arena = document.getElementById("arena");
const arenaOverlay = document.getElementById("arenaOverlay");
const hitCount = document.getElementById("hitCount");
const timeLabel = document.getElementById("timeLeft");
const statusLabel = document.getElementById("gameStatus");
const goExtraction = document.getElementById("goExtraction");
const hitFlash = document.getElementById("hitFlash");

function stopClock() {
  clearInterval(gameTimer);
  gameTimer = null;
}

function showOverlay(title, message, buttonText) {
  arenaOverlay.classList.remove("hidden");
  document.getElementById("overlayTitle").textContent = title;
  document.getElementById("overlayMessage").textContent = message;
  document.getElementById("startGame").innerHTML = `${buttonText} <span>↗</span>`;
}

function hideOverlay() {
  arenaOverlay.classList.add("hidden");
}

function removeTargets() {
  arena.querySelectorAll(".sim-target").forEach(target => target.remove());
}

function spawnTarget() {
  if (!gameActive) return;
  removeTargets();
  const target = document.createElement("button");
  target.type = "button";
  target.className = "sim-target";
  target.setAttribute("aria-label", `Hit simulation target ${hits + 1} of ${totalTargets}`);
  target.textContent = "◎";

  // Keep the entire target inside the arena, including mobile widths.
  const padding = 22;
  const leftMax = Math.max(padding, arena.clientWidth - targetSize() - padding);
  const topMax = Math.max(70, arena.clientHeight - targetSize() - 34);
  const left = padding + Math.random() * Math.max(0, leftMax - padding);
  const top = 60 + Math.random() * Math.max(0, topMax - 60);
  target.style.left = `${left}px`;
  target.style.top = `${top}px`;

  target.addEventListener("click", () => {
    if (!gameActive) return;
    hits += 1;
    hitCount.textContent = String(hits);
    effect("hit");
    hitFlash.classList.add("active");
    setTimeout(() => hitFlash.classList.remove("active"), 90);
    target.remove();

    if (hits >= totalTargets) {
      completeMission();
    } else {
      spawnTarget();
    }
  });
  arena.append(target);
}

function targetSize() {
  return 70;
}

function startMission() {
  stopClock();
  hits = 0;
  timeLeft = gameDuration;
  hitCount.textContent = "0";
  timeLabel.textContent = `${timeLeft}s`;
  statusLabel.textContent = "ACTIVE";
  gameActive = true;
  gameWon = false;
  goExtraction.disabled = true;
  goExtraction.classList.add("locked");
  goExtraction.innerHTML = "EXTRACTION LOCKED <span>⌁</span>";
  hideOverlay();
  removeTargets();
  effect("deploy");
  spawnTarget();

  gameTimer = setInterval(() => {
    timeLeft -= 1;
    timeLabel.textContent = `${timeLeft}s`;
    if (timeLeft <= 0) {
      stopClock();
      gameActive = false;
      statusLabel.textContent = "FAILED";
      removeTargets();
      showOverlay("TIME EXPIRED", `You hit ${hits} of ${totalTargets} targets. Run the simulation again.`, "TRY AGAIN");
    }
  }, 1000);
}

function completeMission() {
  stopClock();
  gameActive = false;
  gameWon = true;
  statusLabel.textContent = "CLEARED";
  effect("victory");
  showOverlay("MISSION COMPLETE", `${totalTargets}/${totalTargets} targets cleared with ${timeLeft}s remaining. Extraction unlocked.`, "REPLAY SIMULATION");
  goExtraction.disabled = false;
  goExtraction.classList.remove("locked");
  goExtraction.innerHTML = "CLAIM MVP REPORT <span>↗</span>";
  tell("✓ FINAL LEVEL CLEARED");
}

document.getElementById("startGame").addEventListener("click", startMission);
document.getElementById("restartGame").addEventListener("click", startMission);
goExtraction.addEventListener("click", () => {
  if (gameWon) showView("victory");
});
document.getElementById("replayMission").addEventListener("click", () => {
  showView("range");
  startMission();
});

showView(location.hash.slice(1) || "home", { silent: true });
