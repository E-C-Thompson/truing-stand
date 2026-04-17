// The Truing Stand — sketch.js
// Shared simulator for wheel1.html, wheel2.html, wheel3.html.
// Configuration is read from WHEEL_CONFIG defined in the host HTML file:
//   WHEEL_CONFIG.wheelNumber        — 1, 2, or 3
//   WHEEL_CONFIG.startingTension    — array of 32 kgf values
//
// Changes from spoke-tension (Exercise 11):
//   • Static tension — no autonomous drift; values come from WHEEL_CONFIG
//   • No drone — droneOscs / droneReverb / updateDrone() removed entirely
//   • Left-click tightens a spoke; right-click loosens (quarter-turn each)
//   • Neighbor effect on every adjustment (same-side ±0.5, opposite ∓0.5)
//   • Trueness indicator — two feeler-arm reference lines + max-dev readout
//   • Submit / evaluate — writes localStorage and redirects to index.html
//
// 3-cross lacing geometry (unchanged from spoke-tension):
//   Group A (i%4 == 0 or 1): hub i → rim (i+6)%32   [lean CW]
//   Group B (i%4 == 2 or 3): hub i → rim (i-6+32)%32 [lean CCW]

// ─── Rotation ─────────────────────────────────────────────────────────────────

const ROTATION_SECS  = 25;
const ROTATION_SPEED = (Math.PI * 2) / (ROTATION_SECS * 60);

let wheelAngle = 0;
let wheelScale = 1;   // recomputed each frame: min(width,height) / 800

// ─── Wheel geometry ───────────────────────────────────────────────────────────

const NUM_SPOKES   = 32;
const CROSS_N      = 3;
const RIM_OFFSET   = CROSS_N * 2;   // 6 rim holes

const RIM_R        = 320;   // px (at scale 1)
const HUB_FLANGE_R = 30;
const HUB_BODY_R   = 22;
const AXLE_R       = 8;

// ─── Tension model ────────────────────────────────────────────────────────────

const TENSION_MIN       = 70;    // kgf — critically slack below this
const TENSION_MAX       = 130;   // kgf — dangerously overtight above this
const BASELINE_DRIVE    = 120;   // kgf — healthy drive-side target
const BASELINE_NONDRIVE = 90;    // kgf — healthy non-drive target

const QUARTER_TURN  = 2.5;   // kgf per quarter-turn click
const NEIGHBOR_SAME = 0.5;   // kgf gained by same-side adjacent spokes
const NEIGHBOR_OPP  = 0.5;   // kgf lost  by opposite-side adjacent spokes

// ─── Trueness model ───────────────────────────────────────────────────────────

// mm of lateral rim deviation per kgf of drive/non-drive tension imbalance.
// At this scale: slack spoke (75 kgf, 45 kgf below BASELINE_DRIVE) produces
// ~1.8 mm peak deviation, well above the 0.3 mm target. Fixed to ~112 kgf
// brings it to ~0.28 mm — just inside the good threshold.
const DEVIATION_SCALE = 0.04;

// ─── Per-spoke tension array ──────────────────────────────────────────────────

let tension = [];   // populated from WHEEL_CONFIG.startingTension in setup()

// ─── Adjustment tracking ──────────────────────────────────────────────────────

let adjustmentMade = false;   // true after the first spoke click → shows submit button
let wheelLocked    = false;   // true after first click anywhere — wheel stops rotating

// ─── Hover state ──────────────────────────────────────────────────────────────

const HOVER_THRESHOLD = 8;   // px — max distance from spoke line that counts as hover
let hoveredSpoke = -1;

// ─── Audio state ──────────────────────────────────────────────────────────────

let audioStarted = false;
let pluckOsc,  pluckEnv;        // sawtooth + envelope for the pluck tone
let impactNoise, impactEnv;     // white-noise burst for metal-contact click

// ─── Flash / tension label ────────────────────────────────────────────────────

const FLASH_DURATION = 400;   // ms
let flashSpoke = -1;
let flashStart = 0;
let tensionLabel = null;       // { spoke, text, birth } or null

// ─── Musson text layer ────────────────────────────────────────────────────────

const PHRASES = [
  'a broad range of acceptable tension',
  'the limiting factor is the rim',
  'watch out for spoke twist',
  'get the tight side correct',
  'if it looks true then that\'s good enough',
  'the spokes should not make a sound',
  'do not ride it',
  'stress the wheel',
  'one spoke is tighter than another',
  'the wheel is finished',
];

const TEXT_MAX_VISIBLE = 3;
const TEXT_FADE_MS     = 1200;
const TEXT_HOLD_MS     = 1800;
let activeTexts  = [];
let nextTextTime = 0;

// ─── Colors ───────────────────────────────────────────────────────────────────

let COL_BG, COL_RIM, COL_HUB, COL_AXLE;
let COL_T_SLACK, COL_T_LOW, COL_T_OPTIMAL, COL_T_HIGH;

// ─── setup() ──────────────────────────────────────────────────────────────────

function setup() {
  createCanvas(windowWidth, windowHeight);

  COL_BG        = '#0d0d0f';
  COL_RIM       = '#4a4a52';
  COL_HUB       = '#2a2a2e';
  COL_AXLE      = '#111114';

  COL_T_SLACK   = color('#7a9ab5');   // < 85 kgf  — cool blue-gray
  COL_T_LOW     = color('#b0b8c1');   // 85–100    — neutral steel
  COL_T_OPTIMAL = color('#c8922a');   // 100–120   — warm amber
  COL_T_HIGH    = color('#e8b84b');   // 120–130   — bright gold

  // Read starting tensions from the host page's WHEEL_CONFIG.
  for (let i = 0; i < NUM_SPOKES; i++) {
    tension[i] = WHEEL_CONFIG.startingTension[i];
  }

  nextTextTime = millis() + random(8000, 15000);

  // Pluck — sawtooth with pitch-drop on attack (metal spoke character)
  pluckOsc = new p5.Oscillator('sawtooth');
  pluckOsc.start();
  pluckOsc.amp(0);
  pluckEnv = new p5.Envelope();

  // Impact — very short white-noise burst layered under the pluck attack
  impactNoise = new p5.Noise('white');
  impactNoise.start();
  impactNoise.amp(0);
  impactEnv = new p5.Envelope();

  // Suppress the browser context menu so right-click can loosen spokes.
  document.addEventListener('contextmenu', e => e.preventDefault());
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
}

// ─── draw() ───────────────────────────────────────────────────────────────────

function draw() {
  background(COL_BG);

  wheelScale = min(width, height) / 800;

  updateHover();

  if (!wheelLocked) wheelAngle += ROTATION_SPEED;

  // Wheel — drawn in its own transform so screen-space overlays stay fixed
  push();
    translate(width / 2, height / 2);
    scale(wheelScale);
    rotate(wheelAngle);
    drawSpokes();
    drawRim();
    drawHub();
  pop();

  // Screen-space overlays (no wheel transform)
  drawSpokeLabels();
  drawTruenessIndicator();
  drawHUD();
  drawTexts();
  drawTensionLabel();
  if (!audioStarted) drawPrompt();
}

// ─── Hover detection ──────────────────────────────────────────────────────────

function updateHover() {
  // Transform mouse into the wheel's local (pre-rotation, pre-scale) frame
  const mx   = mouseX - width  / 2;
  const my   = mouseY - height / 2;
  const cosA = Math.cos(-wheelAngle);
  const sinA = Math.sin(-wheelAngle);
  const lx   = (mx * cosA - my * sinA) / wheelScale;
  const ly   = (mx * sinA + my * cosA) / wheelScale;

  let nearest     = -1;
  let nearestDist = HOVER_THRESHOLD;

  for (let i = 0; i < NUM_SPOKES; i++) {
    const hx = HUB_FLANGE_R * cos(spokeHubAngle(i));
    const hy = HUB_FLANGE_R * sin(spokeHubAngle(i));
    const rx = RIM_R        * cos(spokeRimAngle(i));
    const ry = RIM_R        * sin(spokeRimAngle(i));
    const d  = pointToSegmentDist(lx, ly, hx, hy, rx, ry);
    if (d < nearestDist) { nearestDist = d; nearest = i; }
  }
  hoveredSpoke = nearest;
}

function pointToSegmentDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const t  = constrain(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy), 0, 1);
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

// ─── Spoke geometry ───────────────────────────────────────────────────────────

function spokeHubAngle(i) {
  return (i / NUM_SPOKES) * TWO_PI - HALF_PI;
}

function spokeRimAngle(i) {
  const group  = i % 4;
  const offset = (group < 2) ? RIM_OFFSET : -RIM_OFFSET;
  const rimIdx = ((i + offset) % NUM_SPOKES + NUM_SPOKES) % NUM_SPOKES;
  return (rimIdx / NUM_SPOKES) * TWO_PI - HALF_PI;
}

// ─── Tension color ────────────────────────────────────────────────────────────

// Clamp before mapping so out-of-range values (e.g. the 75 kgf problem spoke)
// render as pure COL_T_SLACK rather than extrapolating to an unexpected hue.
function tensionColor(t) {
  t = constrain(t, TENSION_MIN, TENSION_MAX);
  if (t < 85)  return lerpColor(COL_T_SLACK,   COL_T_LOW,     map(t,  80,  85, 0, 1));
  if (t < 100) return lerpColor(COL_T_LOW,     COL_T_OPTIMAL, map(t,  85, 100, 0, 1));
  if (t < 120) return lerpColor(COL_T_OPTIMAL, COL_T_HIGH,    map(t, 100, 120, 0, 1));
               return lerpColor(COL_T_HIGH,    COL_T_HIGH,    map(t, 120, 130, 0, 1));
}

// ─── Spoke adjustment (tighten / loosen) ─────────────────────────────────────

// direction: +1 = tighten one quarter-turn, -1 = loosen one quarter-turn.
// Applies neighbor effect: same-side adjacent spokes follow by ±NEIGHBOR_SAME,
// opposite-side adjacent spokes resist by ∓NEIGHBOR_OPP.
function adjustSpoke(i, direction) {
  const delta  = direction * QUARTER_TURN;
  const dSame  =  direction * NEIGHBOR_SAME;
  const dOpp   =  direction * NEIGHBOR_OPP;

  tension[i] = constrain(tension[i] + delta, TENSION_MIN, TENSION_MAX);

  // Same-side neighbors: 2 positions away (same flange)
  tension[(i - 2 + NUM_SPOKES) % NUM_SPOKES] =
    constrain(tension[(i - 2 + NUM_SPOKES) % NUM_SPOKES] + dSame, TENSION_MIN, TENSION_MAX);
  tension[(i + 2) % NUM_SPOKES] =
    constrain(tension[(i + 2) % NUM_SPOKES] + dSame, TENSION_MIN, TENSION_MAX);

  // Opposite-side neighbors: 1 position away (opposite flange)
  tension[(i - 1 + NUM_SPOKES) % NUM_SPOKES] =
    constrain(tension[(i - 1 + NUM_SPOKES) % NUM_SPOKES] + dOpp, TENSION_MIN, TENSION_MAX);
  tension[(i + 1) % NUM_SPOKES] =
    constrain(tension[(i + 1) % NUM_SPOKES] + dOpp, TENSION_MIN, TENSION_MAX);

  // Visual + audio feedback
  triggerPluck(i);
  flashSpoke   = i;
  flashStart   = millis();
  tensionLabel = { spoke: i, text: Math.round(tension[i]) + ' kgf', birth: millis() };

  // First adjustment reveals the submit button
  if (!adjustmentMade) {
    adjustmentMade = true;
    showSubmitButton();
  }
}

// ─── Draw spokes ──────────────────────────────────────────────────────────────

function drawSpokes() {
  for (let i = 0; i < NUM_SPOKES; i++) {
    const hx = HUB_FLANGE_R * cos(spokeHubAngle(i));
    const hy = HUB_FLANGE_R * sin(spokeHubAngle(i));
    const rx = RIM_R        * cos(spokeRimAngle(i));
    const ry = RIM_R        * sin(spokeRimAngle(i));

    const isHovered = (i === hoveredSpoke);
    const baseCol   = tensionColor(tension[i]);

    let flashAmt = 0;
    if (i === flashSpoke) {
      const elapsed = millis() - flashStart;
      if (elapsed < FLASH_DURATION) {
        flashAmt = map(elapsed, 0, FLASH_DURATION, 0.85, 0);
      } else {
        flashSpoke = -1;
      }
    }

    let col;
    if (flashAmt > 0)   col = lerpColor(baseCol, color(255), flashAmt);
    else if (isHovered) col = lerpColor(baseCol, color(255), 0.3);
    else                col = baseCol;

    stroke(col);
    strokeWeight(isHovered ? 2 : 1.5);
    noFill();
    line(hx, hy, rx, ry);

    fill(col);
    noStroke();
    circle(rx, ry, 5);   // nipple dot
  }
}

// ─── Draw rim ─────────────────────────────────────────────────────────────────

function drawRim() {
  noFill();
  stroke(COL_RIM);
  strokeWeight(4);
  circle(0, 0, RIM_R * 2);
}

// ─── Draw hub ─────────────────────────────────────────────────────────────────

function drawHub() {
  fill(COL_HUB);
  stroke(COL_RIM);
  strokeWeight(1.5);
  circle(0, 0, HUB_BODY_R * 2);

  fill(COL_AXLE);
  noStroke();
  circle(0, 0, AXLE_R * 2);
}

// ─── Trueness model ───────────────────────────────────────────────────────────

// Lateral deviation (mm) for the sector between drive spoke i and its
// adjacent non-drive spoke (i+1). Positive = rim pulled toward drive side.
// Formula: (drive_excess − nondrive_excess) × DEVIATION_SCALE
function sectorDeviation(driveIdx) {
  const ni = (driveIdx + 1) % NUM_SPOKES;
  return ((tension[driveIdx] - BASELINE_DRIVE) - (tension[ni] - BASELINE_NONDRIVE))
         * DEVIATION_SCALE;
}

// Maximum absolute lateral deviation across all 16 drive/non-drive sectors.
// This is what the evaluation and readout use.
function maxLateralDeviation() {
  let max = 0;
  for (let i = 0; i < NUM_SPOKES; i += 2) {
    max = Math.max(max, Math.abs(sectorDeviation(i)));
  }
  return max;
}

// Deviation at the sector currently passing 12 o'clock in screen space.
// Animates the feeler-arm dot as the wheel rotates.
//
// Derivation: setup() applies rotate(wheelAngle), so a local spoke at angle α
// appears at screen angle α + wheelAngle. Screen-top is at −π/2. The local
// angle that maps to screen-top is therefore −π/2 − wheelAngle. We find the
// drive spoke whose hub angle is nearest that value.
function currentLateralDeviation() {
  const targetLocal = -HALF_PI - wheelAngle;
  let minDist    = Infinity;
  let nearestDrive = 0;

  for (let i = 0; i < NUM_SPOKES; i += 2) {
    const a    = spokeHubAngle(i);
    const diff = Math.abs(Math.atan2(Math.sin(a - targetLocal), Math.cos(a - targetLocal)));
    if (diff < minDist) { minDist = diff; nearestDrive = i; }
  }
  return sectorDeviation(nearestDrive);
}

// ─── Draw trueness indicator ──────────────────────────────────────────────────

// Two thin vertical reference lines flanking the rim — the "feeler arms".
// A small dot on each line oscillates up/down with the current sector deviation
// as the wheel rotates, giving a live sense of the wobble cycle.
// Max deviation is displayed as text below the left arm.
function drawTruenessIndicator() {
  const cx    = width  / 2;
  const cy    = height / 2;
  const rimPx = RIM_R * wheelScale;

  const maxDev  = maxLateralDeviation();
  const currDev = currentLateralDeviation();   // signed mm at current 12 o'clock

  // Color grades: within-spec green → borderline amber → out-of-spec red
  const devColor = maxDev < 0.3  ? color(95,  150,  85)
                 : maxDev < 0.8  ? color(195, 145,  50)
                 :                 color(175,  70,  55);

  const refColor = color(50, 50, 60);   // dim reference-line color

  // Reference line x positions: just outside the rim edge
  const FEELER_GAP = 10;    // px between rim edge and reference line
  const ARM_HALF   = 60;    // px — half-height of the reference line segment
  const lx = cx - rimPx - FEELER_GAP;
  const rx = cx + rimPx + FEELER_GAP;

  // Animated dot: moves vertically as current sector deviation changes.
  // 20 px per mm — visible but not so large it obscures the wheel.
  // Positive deviation (rim toward drive/right) → dot rises on screen.
  const DOT_SCALE  = 20;
  const dotY       = cy - currDev * DOT_SCALE;   // minus: positive dev → upward

  push();

  // ── Center needle ─────────────────────────────────────────────────
  // Vertical hairline displaced from center proportionally to the
  // deviation at the sector currently passing 12 o'clock.
  // Reads as a gauge needle: centered = true, leaning = lateral error.
  // #7a7570 (--dim) at low opacity — subtle, not dramatic.
  const NEEDLE_SCALE = 18;   // px per mm
  strokeWeight(1);
  stroke(122, 117, 112, 55); // #7a7570 at ~22% opacity
  line(cx + currDev * NEEDLE_SCALE, 0,
       cx + currDev * NEEDLE_SCALE, height);

  // ── Reference lines ──────────────────────────────────────────────
  strokeWeight(1);
  stroke(refColor);
  line(lx, cy - ARM_HALF, lx, cy + ARM_HALF);
  line(rx, cy - ARM_HALF, rx, cy + ARM_HALF);

  // Inward tick marks at midline — the "feeler tips"
  const TICK = 6;
  stroke(refColor);
  line(lx, cy, lx + TICK, cy);
  line(rx, cy, rx - TICK, cy);

  // ── Animated deviation indicator ─────────────────────────────────
  // Horizontal line connecting the two dots shows deviation as a tilt
  stroke(devColor);
  strokeWeight(1);
  line(lx, dotY, rx, dotY);

  noStroke();
  fill(devColor);
  circle(lx, dotY, 5);
  circle(rx, dotY, 5);

  // ── Text readout ─────────────────────────────────────────────────
  noStroke();
  textAlign(LEFT, TOP);
  textFont('monospace');
  textSize(10);

  const rdX = lx - 28;   // push further outboard, clear of spoke tension labels
  const rdY = cy + ARM_HALF + 12;

  fill(50, 50, 60);
  text('trueness', rdX, rdY);
  fill(devColor);
  text(maxDev.toFixed(2) + ' mm', rdX, rdY + 14);

  pop();
}

// ─── HUD — tension averages and hover readout ─────────────────────────────────

function drawHUD() {
  let driveSum = 0, nondriveSum = 0;
  for (let i = 0; i < NUM_SPOKES; i++) {
    if (i % 2 === 0) driveSum    += tension[i];
    else             nondriveSum += tension[i];
  }
  const driveAvg    = driveSum    / (NUM_SPOKES / 2);
  const nondriveAvg = nondriveSum / (NUM_SPOKES / 2);

  push();
  textAlign(LEFT, TOP);
  textFont('monospace');
  textSize(10);
  noStroke();

  const x = 20, y = 20;

  fill(50, 50, 60);
  text('drive avg',     x, y);
  text('non-drive avg', x, y + 28);

  fill(190, 190, 200);
  text(driveAvg.toFixed(1)    + ' kgf', x, y + 14);
  text(nondriveAvg.toFixed(1) + ' kgf', x, y + 42);

  // Hover: individual spoke tension
  if (hoveredSpoke >= 0) {
    fill(50, 50, 60);
    text('spoke ' + hoveredSpoke, x, y + 68);
    fill(190, 190, 200);
    text(tension[hoveredSpoke].toFixed(1) + ' kgf', x, y + 82);
  }

  // Side legend — top-right
  textAlign(RIGHT, TOP);
  fill(0,   94, 196, 160);   // #005EC4 ~63%
  text('drive',     width - 20, 20);
  fill(122, 117, 112, 160);  // #7a7570 ~63%
  text('non-drive', width - 20, 34);

  pop();
}

// ─── Musson text layer ────────────────────────────────────────────────────────

function spawnPhrase() {
  const angle = random(0, Math.PI * 2);
  const r     = (random() < 0.6 ? random(110, 210) : random(288, 336)) * wheelScale;
  activeTexts.push({
    text:     PHRASES[Math.floor(random(PHRASES.length))],
    x:        width  / 2 + r * Math.cos(angle),
    y:        height / 2 + r * Math.sin(angle),
    birth:    millis(),
    maxAlpha: random(38, 64),
  });
  nextTextTime = millis() + random(8000, 15000);
}

function drawTexts() {
  const now = millis();
  if (now >= nextTextTime && activeTexts.length < TEXT_MAX_VISIBLE) spawnPhrase();

  push();
  textAlign(CENTER, CENTER);
  textFont('monospace');
  textSize(11);
  noStroke();

  const surviving = [];
  for (const p of activeTexts) {
    const elapsed = now - p.birth;
    const total   = TEXT_FADE_MS + TEXT_HOLD_MS + TEXT_FADE_MS;
    if (elapsed >= total) continue;

    let alpha;
    if      (elapsed < TEXT_FADE_MS)                    alpha = map(elapsed, 0, TEXT_FADE_MS, 0, p.maxAlpha);
    else if (elapsed < TEXT_FADE_MS + TEXT_HOLD_MS)     alpha = p.maxAlpha;
    else                                                 alpha = map(elapsed, TEXT_FADE_MS + TEXT_HOLD_MS, total, p.maxAlpha, 0);

    fill(255, 255, 255, alpha);
    text(p.text, p.x, p.y);
    surviving.push(p);
  }
  activeTexts = surviving;
  pop();
}

// ─── Per-spoke tension labels (outside rim) ───────────────────────────────────

// Draws each spoke's current tension as small text just beyond the rim edge,
// at the angle of that spoke's rim attachment point.
// Rendered in screen space so text stays upright regardless of wheel angle.
function drawSpokeLabels() {
  push();
  textAlign(CENTER, CENTER);
  textFont('monospace');
  textSize(12);

  const LABEL_R = (RIM_R + 20) * wheelScale;

  for (let i = 0; i < NUM_SPOKES; i++) {
    const angle = spokeRimAngle(i) + wheelAngle;
    const sx = width  / 2 + LABEL_R * Math.cos(angle);
    const sy = height / 2 + LABEL_R * Math.sin(angle);

    // Dark outline so labels read against spoke lines and canvas background
    strokeWeight(3);
    stroke(13, 13, 15, 200);   // #0d0d0f at ~78% — matches canvas bg

    // Even indices = drive side (Park Tool blue); odd = non-drive (dim)
    if (i % 2 === 0) fill(0,   94, 196, 140);   // #005EC4 ~55%
    else             fill(122, 117, 112, 140);   // #7a7570 ~55%
    text(Math.round(tension[i]), sx, sy);
  }

  pop();
}

// ─── Interaction — left-click tighten, right-click loosen ─────────────────────

function mousePressed() {
  // First click locks the wheel and starts the Web Audio context
  wheelLocked = true;

  if (!audioStarted) {
    userStartAudio();
    audioStarted = true;
  }

  if (hoveredSpoke < 0) return;

  if      (mouseButton === LEFT)  adjustSpoke(hoveredSpoke, +1);   // tighten
  else if (mouseButton === RIGHT) adjustSpoke(hoveredSpoke, -1);   // loosen
}

// ─── Pluck sound ──────────────────────────────────────────────────────────────

function triggerPluck(i) {
  const freq      = map(tension[i], TENSION_MIN, TENSION_MAX, 200, 500);
  const decayTime = map(tension[i], TENSION_MIN, TENSION_MAX, 0.5, 0.2);

  // Pitch drop: spokes start sharp and settle to fundamental in ~60 ms
  const ctx = getAudioContext();
  const now = ctx.currentTime;
  pluckOsc.oscillator.frequency.cancelScheduledValues(now);
  pluckOsc.oscillator.frequency.setValueAtTime(freq * 1.022, now);
  pluckOsc.oscillator.frequency.exponentialRampToValueAtTime(freq, now + 0.06);

  pluckEnv.setADSR(0.005, decayTime, 0.0, 0.01);
  pluckEnv.setRange(0.5, 0);
  pluckEnv.play(pluckOsc);

  // Brief noise burst for the inharmonic metal-contact click
  impactEnv.setADSR(0.001, 0.028, 0.0, 0.005);
  impactEnv.setRange(0.13, 0);
  impactEnv.play(impactNoise);
}

// ─── Tension label (on spoke, fades with flash) ───────────────────────────────

function drawTensionLabel() {
  if (!tensionLabel) return;

  const elapsed = millis() - tensionLabel.birth;
  if (elapsed >= FLASH_DURATION) { tensionLabel = null; return; }

  // Spoke midpoint in local frame
  const i    = tensionLabel.spoke;
  const midX = (HUB_FLANGE_R * cos(spokeHubAngle(i)) + RIM_R * cos(spokeRimAngle(i))) / 2;
  const midY = (HUB_FLANGE_R * sin(spokeHubAngle(i)) + RIM_R * sin(spokeRimAngle(i))) / 2;

  // Apply the wheel's rotation + scale to get screen coordinates
  const cosA    = Math.cos(wheelAngle);
  const sinA    = Math.sin(wheelAngle);
  const screenX = width  / 2 + (midX * cosA - midY * sinA) * wheelScale;
  const screenY = height / 2 + (midX * sinA + midY * cosA) * wheelScale;

  const alpha = map(elapsed, 0, FLASH_DURATION, 160, 0);

  push();
  textAlign(CENTER, CENTER);
  textFont('monospace');
  textSize(11);
  noStroke();
  fill(255, 255, 255, alpha);
  text(tensionLabel.text, screenX, screenY);
  pop();
}

// ─── "click to begin" prompt ──────────────────────────────────────────────────

function drawPrompt() {
  push();
  textAlign(CENTER, CENTER);
  textFont('monospace');
  textSize(11);
  noStroke();
  fill(255, 255, 255, 45);
  text('click to begin', width / 2, height / 2 + RIM_R * wheelScale + 28);
  pop();
}

// ─── Submit / evaluate ────────────────────────────────────────────────────────

// Reveals the #submit-wrap DOM element defined in the host HTML.
function showSubmitButton() {
  const wrap = document.getElementById('submit-wrap');
  if (wrap) wrap.style.display = 'block';
}

// Evaluates the current wheel state.
//
// "Tension variance" is measured per side (drive range and non-drive range
// independently), not across all 32 spokes. The two flanges have different
// design tensions (120 vs 90 kgf), so the total 32-spoke range is always
// ~30 kgf even on a perfect wheel — that would make the threshold useless.
//
//   Good:       maxDev < 0.5 mm AND per-side range < 12 kgf
//   Poor:       maxDev > 1.0 mm OR per-side range > 25 kgf
//   Acceptable: everything in between
function evaluateWheel() {
  const maxDev = maxLateralDeviation();

  const driveT    = tension.filter((_, i) => i % 2 === 0);
  const nondriveT = tension.filter((_, i) => i % 2 !== 0);

  const driveRange    = Math.max(...driveT)    - Math.min(...driveT);
  const nondriveRange = Math.max(...nondriveT) - Math.min(...nondriveT);

  if (maxDev > 1.0 || driveRange > 25 || nondriveRange > 25) return 'poor';
  if (maxDev < 0.5 && driveRange < 12 && nondriveRange < 12) return 'good';
  return 'acceptable';
}

// Called by the Submit Wheel button (onclick in host HTML).
// Writes result to localStorage under the host wheel's key, then redirects
// the parent window (index.html) to the matching result passage.
//
// Per DESIGN.md result-passing spec:
//   localStorage key:  'wheel1_result' / 'wheel2_result' / 'wheel3_result'
//   Redirect target:   'index.html#result-wheel-1' (etc.)
function submitWheel() {
  const n      = WHEEL_CONFIG.wheelNumber;
  const result = evaluateWheel();
  localStorage.setItem('wheel' + n + '_result', result);
  window.parent.location.href = 'index.html#result-wheel-' + n;
}
