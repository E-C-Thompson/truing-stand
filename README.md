# The Truing Stand

A wheel truing simulator in three parts. ENG 6819 Exercise 12.

## Running locally

**Must be served over HTTP — do not open index.html directly as a file.**

Firefox (and Chrome) block `localStorage` access on `file://` URLs, which breaks
result passing between the simulator iframes and the narrative pages.

```
npx serve .
```

Then open `http://localhost:3000` (or whichever port `serve` prints).
