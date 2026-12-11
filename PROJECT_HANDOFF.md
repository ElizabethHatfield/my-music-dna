# My Music DNA — project handoff

Updated 2026-12-11 ET.

## Current state
- Standalone static frontend prototype in the `ElizabethHatfield/my-music-dna` repository.
- Render Static Site `my-music-dna` is linked to `main` and is live at https://my-music-dna.onrender.com/.
- The empty-repository notice appeared on initial setup. After committing the app, the first deploy was manually retried and reached `live` as deploy `dep-dce4mgk9v7es73auauc0` for commit `bf3d69843d0ec5fded2aa784f86d230f256f3f94` at 2026-12-11 19:13 UTC.
- The live page was opened and its title and five-song setup UI were visible. The service is in the existing Render project environment `My project`.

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
1. Gather user feedback on the map/story/listen flow.
2. Decide whether to place the service in a separate named Render project instead of the existing `My project` environment.
3. Separately scope a server-side Common Chord integration before adding live research; keep provider credentials out of browser code.
