# My Music DNA — project handoff

Updated 2026-12-11 ET.

## Current state
- Repository: ElizabethHatfield/my-music-dna, branch main.
- Existing Render Static Site remains live at https://my-music-dna.onrender.com/ and serves the original static prototype.
- New Render Node Web Service: my-music-dna-api, service srv-dce53pvf3r2c738jratg, URL https://my-music-dna-api.onrender.com/.
- Web Service deploy dep-dce5bu6gekts73cbt2ug is live for commit 533283b15cf660fa8fdf1182b4032dbe4f55185c (2026-12-11 19:59 UTC). It serves the frontend and a same-origin Brave Search proxy.

## App behavior
- The five-song Map/Story/Listen view remains fixed sample content for the original demo songs.
- For any other 3–5-song list, the new service runs source-first discovery: one song-history query per song and one possible-link query per pair, up to 15 searches total.
- Search results render as linked source leads with snippets. Users can review a pair result, select a source, describe the supported relationship, and approve that link. The app then renders a dynamic map, evidence-based template story, and YouTube search list for the current input.
- No ChatGPT API or Common Chord discovery engine is used. No LLM call is made; map and story are derived deterministically from user-reviewed links.
- Brave calls happen only after a user submits a custom song list. No live Brave call was made during this implementation.

## Render configuration
- Web Service runtime: Node; build command yarn; start command yarn start; root directory blank.
- Add BRAVE_SEARCH_API_KEY to the Web Service's Environment settings. It must not be added to the Static Site or browser code. Key presence in Render has not been confirmed.
- Per request maximum: 15 Brave searches. Process-local daily ceiling: 30 searches, resets on restart, and is not a billing guarantee. Set an account-side Brave usage/spending limit before broad public use.

## Next
1. Add BRAVE_SEARCH_API_KEY to the Web Service Environment and save/redeploy.
2. Test a new 3–5 song list in the Web Service URL and confirm source leads render.
3. User to add the Brave key and exercise the flow with a new song list. Then continue from any reported UX issues.

- Dynamic map/story commit a15098fc4c60496a84420671f21f00a6b4c559d4 is live on deploy dep-dce6gp8473hc73brnvdg (2026-12-11 21:18 UTC). A follow-up fixes memory-row alignment and the map-to-source edit action; deployment pending.

- First-screen clarity update: removed prefilled songs, renamed the optional sample action, and added a visible Enter → Review → Map workflow. This makes it clear that results appear only after research and source approval. Deployment pending.

- Copy refinement: changed the optional sample-list button to “Load example songs” after removing prefilled songs, so the entry screen no longer presents the list as a static demo. Deployment pending.
