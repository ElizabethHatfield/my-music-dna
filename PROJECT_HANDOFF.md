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
3. Connect reviewed source leads into the map and story only after link review; preserve the no-ChatGPT/no-Common-Chord direction.


## 2026-12-11 checkpoint — Node source-search service

- User created a Render Web Service from this repository. Initial deploy failed because Render used Docker (no Dockerfile); runtime was changed to Node. Current logs then failed at \`yarn start\` because the repo had no \`package.json\`.
- Added a minimal Node HTTP server and package manifest. The server serves the existing frontend and provides a same-origin \`POST /api/research\` route that calls Brave Web Search using \`BRAVE_SEARCH_API_KEY\` from the server environment.
- New-list workflow accepts 3–5 song strings, runs at most 15 web searches per request (one per song and one per song pair), and returns source titles, URLs, domains, and snippets. No model or Common Chord API is called; no provider call happens until the user submits a list.
- Frontend shows search results as unverified source leads. It explicitly warns that search snippets do not establish influence or other musical relationships. The existing Map/Story/Listen view remains sample content for the demo list; custom-list map/story generation is not complete.
- Add \`BRAVE_SEARCH_API_KEY\` to the new Node Web Service's Environment settings, never to the Static Site or browser bundle. Build command \`yarn\`; start command \`yarn start\`. The original Static Site remains unchanged and can serve as fallback.
- Safety/limits: one request has at most 15 searches; a process-local daily ceiling is 30 searches, which resets on restart and is not a billing guarantee. Set a Brave-side usage/spending limit before public use. No live Brave call or paid research was run during implementation.
- Deployment status after this commit: pending Render deploy; confirm deploy and user-provided UI flow. No tests run in accordance with current task instructions.
