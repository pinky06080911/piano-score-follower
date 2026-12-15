# Cadence — piano score follower prototype

A tablet-friendly first slice for the piano score-following app idea.

## Try it

Open the hosted page on iPad Safari: https://pinky06080911.github.io/piano-score-follower/

Choose a PDF from Files. The viewer opens each page fitted to the screen; use the page arrows/number to navigate, the plus/minus buttons to zoom, and Fit page to return to the full page. The PDF stays in the browser and is not sent to a server.

Set repeat start and end bars if the song has a repeat. Leave both fields blank if it has no repeat. Choose the second-pass route, then use Play to preview the route sequence.

In Safari, choose Share → Add to Home Screen for an app-like shortcut.

## Included

- Responsive practice layout for tablet and phone.
- PDF page viewer with fit-to-page, zoom, and page navigation.
- Repeat bar settings with a blank state for songs with no repeat.
- Second-pass choices: skip to the second ending, repeat the first ending, or play straight through.
- Route preview transport with speed and seeking.

## Prototype boundary

The transport previews the bar route on a timer. It does not yet recognize piano notes from the microphone or MIDI, identify repeat notation in PDFs, or synchronize scrolling inside the PDF viewer. PDF rendering uses PDF.js loaded on demand from jsDelivr; the PDF itself remains local to the browser session.

