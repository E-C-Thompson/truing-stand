# The Truing Stand — Design Document
### A wheel building simulator in three parts
### ENG 6819 Exercise 12: Combinations

---

## Concept

A wheel truing simulator presented as a short narrative sequence. The user
plays a bicycle mechanic working through three wheels of increasing complexity.
Each wheel arrives with a Tracery-generated work order describing the customer
and the problem. The user works at a virtual truing stand — identifying problem
spokes by color and a lateral trueness indicator, clicking to adjust tension,
watching the rim respond. Twine handles the narrative framing, transitions, and
consequences between wheels. P5.js handles the simulator itself. Tracery
generates the work orders.

This is a direct continuation of Exercise 11's *Spoke Tension* sketch — same
spoke geometry, same tension model, same color palette — but with agency added.
The user is no longer observing a wheel. They are working on one.

This piece also draws on earlier semester work: the bicycle noise decision tree
built in Twine (Exercise 4) is the direct conceptual ancestor — mechanic
decision-making as hypertext, now with a functional simulation underneath it.
The Tracery grammar (Exercise 6) introduced bicycle failure language that feeds
directly into the work order generator here. The Park Tool blue used in
exercises 5 and 6 as a deliberate material reference to workshop atmosphere
carries forward into the Twine framing pages. The piece is in part a synthesis
of the semester's bicycle-themed work.

Conceptually: Debbie Chachra's "Beyond Making" argues that maintenance and care
work has value that pure making doesn't capture. This piece asks the user to
perform that maintenance — to attend carefully to something, to make small
corrections, to understand that a wheel can look fine and still be wrong.

---

## Technical Stack

- **Twine** (Harlowe format) — narrative framing, work orders, transitions,
  consequence text between and after wheels
- **P5.js + p5.sound** — the truing stand simulator, embedded via iframe in
  Twine pages
- **Tracery** (loaded as a JS library) — procedural work order generation,
  runs inside Twine pages before handing off to the simulator
- **Shared CSS** — consistent visual language across all three components

---

## Visual Design

### Twine pages (narrative/workshop space)
- Background: warm dark — `#111009` (slightly warmer than spoke-tension's
  near-black)
- Text: off-white — `#e8e4d9`
- Accent / links: Park Tool blue — `#005EC4` (Pantone 2935, the company's
  trademarked blue, used in exercises 5 and 6 this semester as a deliberate
  material reference to the workshop atmosphere)
- Font: monospace throughout — consistent with spoke-tension's text fragments
- Aesthetic: worn workshop. Like a job card pinned to a corkboard. Sparse.
  No decoration beyond the text and a thin rule.

### P5.js simulator (truing stand space)
- Inherits spoke-tension's palette exactly:
  - Background: `#0d0d0f`
  - Rim: `#4a4a52`
  - Hub: `#2a2a2e`
  - Tension colors: slack blue-gray → neutral steel → warm amber → bright gold
- **Trueness indicator**: a thin vertical reference line on each side of the
  rim (like the feeler arms on a real truing stand). When the rim deviates
  laterally, the gap between rim and reference line changes visibly.
- The visual shift between Twine (warm, worn) and P5 (cold, dark, precise)
  is intentional — you move from the narrative space into the work space.

---

## The Simulator Mechanics

### Core interaction
- **Left-click a spoke**: tighten by one quarter-turn increment
  (~2-3 kgf increase, realistic to actual wheel building)
- **Right-click a spoke**: loosen by one quarter-turn increment
- **Hover**: wheel rotation pauses (from spoke-tension), spoke highlights,
  current tension displayed in kgf
- Wheel rotates slowly when not interacting — spin to inspect, stop to adjust

### Neighbor effect (physical realism)
When a spoke is adjusted, adjacent spokes are slightly affected:
- Tightening a spoke pulls the rim laterally toward that spoke's flange side
- The two spokes immediately adjacent on the same side gain ~0.5 kgf
- The two spokes immediately adjacent on the opposite side lose ~0.5 kgf
- This is a simplification of real wheel physics but directionally accurate

### Trueness indicator
- Two thin reference lines flank the rim (left and right feeler arms)
- Lateral deviation of the rim is calculated from the net tension imbalance
  between left and right flange spokes in each sector
- The rim visually deviates toward the tighter side in each sector
- A small trueness readout shows maximum lateral deviation in mm
- Target: under 0.3mm (Musson's standard for a good wheel)

### Tension readout
- Drive side average and non-drive side average displayed as small text
- Individual spoke tension shown on hover (kgf value, same as spoke-tension)

### Completion condition
- No hard win/lose — consequence-based
- A "submit wheel" button appears after the user has made at least one
  adjustment
- The simulator evaluates: lateral trueness, tension range, tension variance
- Result is passed back to Twine as a URL parameter or localStorage value
  (three tiers: good / acceptable / poor)
- Twine then delivers the consequence narrative accordingly

---

## The Three Wheels

### Wheel 1 — The Commuter
**Problem**: Single slack spoke (one spoke at ~75 kgf, well below minimum).
Causing a single visible lateral wobble at that position.
**Starting state**: All other spokes within acceptable range. Wheel otherwise
well-built.
**Target**: Bring the slack spoke up to ~110-115 kgf without disturbing
neighbors significantly. Trueness within 0.3mm.
**Lesson**: Basic identification and adjustment. Color makes the problem spoke
obvious (blue-gray among gold/amber). One or two clicks fixes it.
**Consequence tiers**:
- Good: "Wheel ships. Customer emails two weeks later — smoothest commute
  they've had."
- Acceptable: "Wheel ships. No complaints."
- Poor: "Customer calls back. Clicking sound on climbs. You'll need to
  look at it again."

### Wheel 2 — The Road Bike
**Problem**: Three drive-side spokes loose (~85 kgf, below drive-side target
of ~120 kgf). Rim pulled slightly toward non-drive side as a result.
**Starting state**: Non-drive spokes correct (~90 kgf). Drive side has three
adjacent slack spokes causing lateral deviation.
**Target**: Bring drive-side spokes to ~115-125 kgf. Restore lateral trueness.
**Complication**: This is a dished rear wheel. Drive side and non-drive side
have different target tensions. Tightening drive side pulls rim that direction.
Over-tightening drive side throws trueness the other way.
**Lesson**: Dish. Understanding that the two sides of a wheel are not
symmetric and cannot be treated the same way.
**Consequence tiers**:
- Good: "Wheel ships. Customer takes it out on Sunday. No issues."
- Acceptable: "Wheel ships. Slight tension imbalance remains but within
  rideable range."
- Poor: "Wheel is true but drive-side tension is too high. Rim shows
  stress. You rebuild it from scratch."

### Wheel 3 — The Unlucky Rebuild
**Problem**: Previous mechanic made a mess. Tension is highly variable across
all spokes — some overtight (near 130 kgf), some slack (near 80 kgf). The
wheel appears roughly true because the problems roughly cancel out.
**Starting state**: Lateral deviation within 0.4mm (looks okay). But tension
variance is high — spokes ranging from 78 to 129 kgf.
**Target**: Even out tension across all spokes to within ~15 kgf variance,
while maintaining lateral trueness.
**Complication**: Correcting tension will disturb trueness. The user has to
work iteratively — adjust tension, correct trueness, adjust tension again.
This is the actual workflow of wheel building.
**Lesson**: A wheel can look true and still be badly built. Trueness and
tension quality are different things. This is Musson's central argument.
**Consequence tiers**:
- Good: "Clean build. You took your time. Wheel is straight and even.
  This one will last."
- Acceptable: "Good enough. Tension variance is within range. Customer
  won't notice."
- Poor: "The wheel looks true but the tension is still all over the place.
  Six months from now this wheel will be a problem. You know it."

---

## Twine Structure

### Pages

**Start** — Title card. Dark, sparse. "Three wheels came in today."
Link: "Begin."

**Work Order: Wheel 1** — Tracery generates a customer description and
complaint. e.g.: "Sarah T. / 2019 commuter / customer reports lateral wobble
on rear wheel / previously serviced at another shop." Short flavor text sets
the scene. Link: "Open the truing stand." → iframe to wheel1.html

**Result: Wheel 1** — Receives outcome from simulator. Delivers consequence
text (one of three tiers). Brief. Then: "Next wheel." → Work Order: Wheel 2

**Work Order: Wheel 2** — Tracery generates road bike customer. More
technical complaint language. Link to wheel2.html

**Result: Wheel 2** — Consequence text. "Last wheel of the day." → Work
Order: Wheel 3

**Work Order: Wheel 3** — Tracery generates a wheel with a history. "Came
in from another shop. Previous work visible." Link to wheel3.html

**Result: Wheel 3** — Final consequence. Then: end card.

**End** — Short. One of two versions based on cumulative performance:
- All good/acceptable: "Three wheels out the door. You did good work today."
- One or more poor: "Some days the work goes like that. You'll know better
  next time."

A Musson fragment as a final line either way:
*"the wheel is finished"*

---

## Tracery Grammar (Work Orders)

```json
{
  "customer": ["#name#"],
  "name": ["J. Morrison", "T. Nakamura", "R. Osei", "C. Dubois",
           "M. Ferreira", "A. Singh", "K. Lindqvist", "D. Okafor"],
  "bike_type": ["road bike", "commuter", "gravel bike", "touring build",
                "cyclocross build", "fixed gear conversion"],
  "complaint": ["reports lateral wobble at speed",
                "reports clicking sound on climbs",
                "reports wheel feels soft",
                "reports recent crash, wheel may be damaged",
                "reports spoke replaced by previous mechanic",
                "reports creaking under load",
                "no complaint — routine tension check requested",
                "reports rim feels out of round"],
  "history": ["previously serviced elsewhere",
              "owner-built wheel, first professional inspection",
              "unknown build history",
              "wheel came with the bike, age unknown",
              "recently purchased secondhand",
              "customer attempted repair first"],
  "work_order": ["#customer# / #bike_type# / #complaint# / #history#"]
}
```

Note: "customer attempted repair first" and "previously serviced elsewhere"
are the highest-stakes history entries — they set up Wheel 3's premise
narratively without spelling it out. The Tracery grammar from Exercise 6
used similar bicycle failure language; this grammar is a direct extension
of that work.

---

## File Structure

```
/
├── index.html          ← Twine export (entry point, GitHub Pages default)
├── wheel1.html         ← P5 simulator, Wheel 1 configuration
├── wheel2.html         ← P5 simulator, Wheel 2 configuration
├── wheel3.html         ← P5 simulator, Wheel 3 configuration
├── sketch.js           ← Shared simulator code (all three wheels use this)
├── tracery.min.js      ← Tracery library
├── style.css           ← Shared styles (Twine + simulator)
├── DESIGN.md           ← This document
└── README.md
```

The three wheel HTML files pass configuration to sketch.js via URL parameters
or a global config object — which wheel, starting tension values, problem
spokes. sketch.js reads the config and sets up accordingly. This avoids
maintaining three separate copies of the simulator code.

---

## Result Passing: Simulator → Twine (Technical Spec)

This is the trickiest integration point. Follow this pattern exactly.

### Writing results (in sketch.js, on Submit button click):
```javascript
// Each wheel writes to a distinct localStorage key
// Wheel 1: 'wheel1_result', Wheel 2: 'wheel2_result', Wheel 3: 'wheel3_result'
// Value is always one of three strings: 'good', 'acceptable', or 'poor'

function evaluateAndSubmit(wheelNumber) {
  const result = evaluateWheel(); // returns 'good', 'acceptable', or 'poor'
  localStorage.setItem('wheel' + wheelNumber + '_result', result);
  // Then redirect to the Twine result page
  window.parent.location.href = 'index.html#result-wheel-' + wheelNumber;
}
```

### Reading results (in Twine result passages, via script tag):
Harlowe allows inline JavaScript via the `<script>` tag in passages.
Each result passage reads its wheel's key and shows the appropriate text:

```html
<script>
  var result = localStorage.getItem('wheel1_result') || 'acceptable';
  var el = document.getElementById('consequence-text');
  if (result === 'good') {
    el.innerHTML = 'Wheel ships. Customer emails two weeks later — smoothest commute they\'ve had.';
  } else if (result === 'poor') {
    el.innerHTML = 'Customer calls back. Clicking sound on climbs. You\'ll need to look at it again.';
  } else {
    el.innerHTML = 'Wheel ships. No complaints.';
  }
</script>
<span id="consequence-text"></span>
```

### End card cumulative result:
```javascript
// Reads all three results to determine final ending
var results = [
  localStorage.getItem('wheel1_result'),
  localStorage.getItem('wheel2_result'),
  localStorage.getItem('wheel3_result')
];
var anyPoor = results.indexOf('poor') >= 0;
// anyPoor → bad ending, otherwise → good ending
```

### Important constraint:
The simulator pages are loaded inside iframes within Twine. localStorage
is shared across same-origin pages, so this will work correctly as long as
all files are served from the same domain (GitHub Pages). Do not use
postMessage or any cross-frame communication — localStorage is simpler
and sufficient.

---

## Build Sequence (for Claude Code)

Build in this order. Stop and review at each step.

1. **Shared CSS and visual framework** — establish the color palette, font
   choices, and basic layout that will carry across Twine and P5 pages.

2. **Twine narrative** — build all Twine pages with placeholder text where
   Tracery work orders will go. Establish navigation flow between pages.
   Export as index.html.

3. **Tracery work order integration** — add Tracery grammar to Twine pages,
   generate work orders on page load, display correctly.

4. **Simulator base (wheel1.html)** — fork spoke-tension sketch. Add
   right-click to loosen. Add trueness indicator (reference lines + deviation
   readout). Add "submit wheel" button. Remove autonomous tension drift
   (tension is now static until the user adjusts it). Remove ambient drone
   (too distracting in a task context — keep pluck sounds only).

5. **Wheel 1 configuration** — set starting tension values per the Wheel 1
   spec above. Verify problem spoke is visually obvious. Test neighbor effect.

6. **Result passing** — simulator writes outcome tier (good/acceptable/poor)
   to localStorage on submit. Twine result pages read localStorage and display
   appropriate consequence text.

7. **Wheel 2 and Wheel 3 configurations** — apply wheel2 and wheel3 specs.
   Test each. Wheel 3 requires the most testing — verify that it looks true
   but has high tension variance.

8. **Ambient sound tuning** — pluck sounds only (no drone). Verify
   userStartAudio() still works correctly.

9. **Polish** — iframe sizing, mobile considerations, transition text,
   Musson fragments on result pages, end card.

---

## Notes and Constraints

- The simulator is a simplification. Real wheel truing involves radial
  trueness, dish measurement, and spoke wind — none of which are modeled here.
  This is fine and worth acknowledging in the write-up.
- Tracery work orders add flavor and replayability but are not load-bearing
  narratively. If Tracery integration proves difficult, static work order text
  is an acceptable fallback.
- The consequence tiers should feel earned but not punishing. The poor
  outcomes are Musson's voice, not a score. "You know it" is worse than
  "you failed."
- Removing the autonomous tension drift from the simulator (present in
  spoke-tension) is important — in a task context, a wheel that keeps changing
  on its own is frustrating rather than atmospheric.
- The piece has no score, no points, no explicit win state. The only feedback
  is the consequence text and the user's own sense of whether the wheel looks
  and feels right. This is intentional.
- Keep Twine pages very short. Two or three sentences maximum per page.
  The work is in the simulator, not the text.
