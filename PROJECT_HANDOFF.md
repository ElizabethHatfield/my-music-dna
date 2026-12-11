# My Music DNA — project handoff

Updated 2026-12-11 ET.

## Current state
- Standalone static frontend prototype in the `ElizabethHatfield/my-music-dna` repository.
- Render Static Site created as `my-music-dna`, linked to the `main` branch. The initial deploy was blocked because the repository had no commit.
- This checkpoint adds the prototype source files to the empty repository. Verify the Render deploy after the commit.

## Prototype scope
- Five-song demo using the listener's previously supplied selections.
- Map, Story, and Listen views with responsive styling and YouTube listening links.
- Map connections are static sample content. The inputs do not call Common Chord or regenerate research.
- No backend, API keys, provider calls, paid research, or database changes.

## Deploy configuration
- Render Static Site.
- Build command: blank.
- Publish directory: repository root (`.`).
- Expected branch: `main`.

## Next
1. Confirm the Render deploy reaches Live and the public URL serves the UI.
2. Capture user feedback on the map/story/listen flow.
3. Separately scope a server-side Common Chord integration before adding live research; keep provider credentials out of browser code.
