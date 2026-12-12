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


## Automatic map and story flow — 2026-12-11
- Changed custom song research so the app immediately generates a map, story and listening list after Brave Search completes. No user evidence review, link approval, relationship form or confirmation is required.
- The browser selects conservative possible-connection leads from pair-search results only when a result snippet/title mentions a name from each song and includes an explicit relationship cue (influence/inspiration, sampling/interpolation, cover, songwriting, collaboration, production). It shows the result snippet and source link beside each lead. Other songs remain visible as song nodes; if no clear lead surfaces, the map/story say so without inventing one.
- Sources remain available in a secondary “Sources” tab for optional exploration. UI copy describes generated edges as possible leads, not verified conclusions. Map/story text is assembled deterministically from search results; no ChatGPT, OpenAI, Common Chord engine, or additional AI provider is called.
- Search limits and provider behavior are unchanged: existing bounded Brave Web Search fan-out remains up to 15 searches per submitted list, with the existing process-local daily pilot limit. No live Brave requests or paid research were used during this change.
- Commits: app.js 3302a28ac6ee88746b8493f6b9f6cf37edb218da; index.html cf86a857ed8d62cfd53d83f5324f4c3cebf2dca4.
- Deployment verified live on Render deploy dep-dce6tpegekts73ch91o0 at 2026-12-11 21:45:43 UTC, source commit 4971e56e2b72e70fedeeaa398c6737866e096d76. Browser confirmed the updated automatic workflow copy on the production Web Service. No live song research request was submitted during implementation.
- Limitation: Search-result snippet matching is deliberately conservative and can miss legitimate relationships when snippets omit artist/title names or relationship wording. A missed lead remains omitted; results surfaced by search should still be treated as suggestions.


## Personal-story fallback — 2026-12-11
- Review of the submitted example showed the search completed (15 requests) and all five song nodes rendered, but the conservative relation matcher found no pair result naming both songs with an explicit relation cue. This left the map without edges and the story too thin.
- Updated map nodes to show each optional personal note, and added a story path that uses the user's own notes when no sourced musical connection qualifies. It explicitly says the web search did not establish musical lineage; no connections are invented. When sourced leads do exist, the story still shows those leads and also preserves the personal notes.
- No user notes are sent to Brave; only song names are submitted by the existing frontend. No additional search provider or search request was added.
- App update commit: e7cffb90f6989979f13c5895cc899b7220547f3d. Deployed live in Render deploy dep-dce70k61egvs73fs3r20, source commit 482e4739be744ddc557dd74ec02eeaf0ee4000bf (2026-12-11 21:51:34 UTC). Browser confirmed production page is serving after deployment. We did not submit another Brave research request; live map/story result generation still needs a user submission.


## Apple Music library connection — 2026-12-11
- Added a “Connect Apple Music” button and an in-page picker for searching the signed-in user's library. Selected 3–5 tracks populate the existing song form; no library changes are made.
- Uses Apple's hosted MusicKit JS v3 in the browser for user authorization and library calls. My Music DNA does not store Music User Tokens, Apple credentials, or library data server-side. Imported song labels are placed into the current form only.
- Added a same-origin server endpoint that signs 30-minute ES256 Apple developer tokens with the server-side .p8 key, includes the production website origin claim, and rejects token requests from other origins.
- Required Render Web Service environment variables: APPLE_MUSIC_TEAM_ID, APPLE_MUSIC_KEY_ID, APPLE_MUSIC_PRIVATE_KEY. Optional APPLE_MUSIC_ORIGIN defaults to https://my-music-dna-api.onrender.com. The .p8 private key must stay in Render and can be pasted as a multiline value or with escaped newlines.
- The Render service currently has only BRAVE_SEARCH_API_KEY configured, so the button will display the missing-configuration instructions until Apple Music credentials are added. Create a MusicKit Media ID/private key in the Apple Developer account; the site owner must provide these values directly to Render.
- Apple documentation: MusicKit JS library access and user authorization are documented in Apple's MusicKit on the Web sample and Apple Music API authentication guides. Apple requires a signed ES256 developer token; the implementation uses an origin claim and short expiry.
- Commits: index.html 0ce43cf2b638014eadc7ae28f0522e2f95cbcf25; app.js 9e33bfa904de303b9d207231a819cec3124973d4; server.js 003a68db6f1ff761c204921a083695d454b70396; styles.css fb5514e74e1596bd9a119ac57414d6261d9361c4.
- No Apple sign-in or library access was attempted because the Apple Developer credentials have not been configured.


## Full playlist import and metadata map — 2026-12-12
- Added an Apple Music export importer for tab-separated `.txt` exports (including UTF-16) and Apple playlist `.xml` exports.
- The imported file is parsed in the browser and is not posted to the My Music DNA server. It renders a full-playlist map from supplied genre, year, and artist metadata, a deterministic story, a repeat-artist view, and a track directory with YouTube search links.
- Map groups are explicitly labeled as metadata-based neighborhoods, not influence or historical-relation claims. Importing a playlist does not trigger Brave searches and does not require Apple Music credentials.
- The track directory allows selection of 3–5 songs for the existing Brave-backed sourced research flow. That flow only receives the selected song names after the user clicks Research selected songs; existing request and daily search limits remain in force.
- The attached `Our 1st playlist.txt` has 70 tracks and is not stored in the repository or preloaded into the public app. The user can import the same file in the browser to view its map and story.
- No live web research or Brave request was made as part of playlist import implementation.


## Playlist import fixes and live verification — 2026-12-12
- Live browser inspection exposed two importer defects: a duplicated async modifier that caused a JavaScript parse error, and this Apple Music text export using CR-only line endings while the TSV parser only split on LF.
- Corrected the async declaration and made TSV parsing handle CR, LF, and CRLF (app.js commit 1abd733b3adb489e06ca02e78ef495f6ca08b853).
- Verified on production: imported `Our 1st playlist.txt`, generated the map and story locally, and displayed all 70 tracks. The map reports 16 genre labels, Rock (30), Pop (16), Alternative (8), years 1965–2025, 1990s as the largest decade (20 tracks), and repeat-artist clusters led by Genesis (4) and Peter Gabriel (3).
- No playlist batch was sent to Brave Search. The importer uses metadata clusters and does not claim those clusters prove influence. The exact imported result lives in the browser session; the export is not stored on the server or committed to the repository.
- Production was verified on Render deploy `dep-dce9s0tbedkc73epcig0` (source commit `2021dc47ab6965921d74ea6daa348eb75d50c8c9`).


## Influence-only map for imported playlists — 2026-12-12
- The imported-playlist results now open on an Influence map tab. The main graph includes only sourced influence/inspiration links. Exact shared artist, composer, producer, and album matches remain in a collapsed metadata context and never count as influence evidence.
- The playlist endpoint queries only influence/inspiration terms. It uses one Brave query per selected track, up to 15 per batch; batches are ordered to try tracks with shared metadata first. Only current-batch title/artist pairs are sent to the server and Brave after the user clicks. The existing 30-search-per-UTC-day process-local limit is shared with /api/research.
- A web edge requires a valid HTTP(S) source URL, the result title/snippet to name both tracks and artists, and explicit influence/inspiration language. Direction arrows are added only when the snippet's phrasing places both song titles around an unambiguous directional cue; otherwise the edge is shown without direction. Search-result snippets are leads, not independently verified conclusions. Strict matching will omit legitimate links when a result leaves out names or relationship language.
- Influence paths and story text use only those sourced edges. Songs with no sourced influence edge remain listed as unconnected. The metadata map remains available under Overview.
- No Common Chord engine or ChatGPT/OpenAI call is used. No Brave request was made during this implementation; the research button stays user-initiated.
- Commits: app.js d0c0876bd95095a4c410472532c3a85726ab9750; server.js 5bda65ade9f9de68e89c108ae3a03132ccd4e946; index.html 2f7ed0576648d680223fbaa41f640b9e71423681; styles.css ead7384dbf7db4e59a7c770d3550efefb0d782c9. Deployed live on Render deploy dep-dcejp8ugekts73c49df0, source commit f047b5015fb68dc6f23f2ede13e1eb07feeaf664 (2026-12-12 12:23 UTC). Browser confirmed the production service loads. The inspected browser session had no playlist loaded, and no Brave research request was run; the generated influence graph still needs a fresh import and user-initiated research run for live result verification.


## Structured-source influence lookup — 2026-12-12
- Added a separate “Check Wikidata + MusicBrainz” route for imported playlists. It sends unique artist names (not the export or track list) to the app and MusicBrainz, resolves only exact normalized artist-name matches, then checks a single batched Wikidata SPARQL query for cited “influenced by” (P737) statements connecting artists present in the playlist.
- The map/story use only those cited artist-level statements and link directly to the external reference URL, Wikidata claim, and MusicBrainz artist records. Artist-level evidence does not establish that one particular song influenced another; the interface makes this distinction explicit. Unmatched names and playlists with no cited Wikidata edges remain unresolved/unconnected rather than receiving inferred links.
- MusicBrainz requests are spaced at least 1.1 seconds apart and use an identifying User-Agent. A large playlist can take about a minute or more to resolve; Wikidata is queried once after the artist lookup batch. Wikidata coverage is sparse, so no result is not evidence that no influence exists.
- This path does not call Brave and does not consume the existing 30-search pilot counter. The original 3–5-song Brave flow and the earlier playlist endpoint remain unchanged.
- Production UI loads the updated structured-source workflow. No artist lookup was submitted during this verification, and no user playlist was uploaded or transmitted. Next user test: re-import the playlist, open Influence map, and click “Check Wikidata + MusicBrainz.”
- Relevant commits: server.js endpoint 72361d0e55d3b2613a751f1e77ec78ba86770001; corrected route syntax 00284f902d987bfc67283fe3eba922ee5de3465a; app.js UI 480695be24776ab07f08721088b0dc11eb65814e, source/timing polish 85b9d396ed47edaf76d370f3465c5bb5dad96b50 and ab2d84a9c9603d99e4c1e19e627e629d9edae25b; index.html 72a4974e902172daab8381f1b0142f2498a5e9b2.
- Render deploy dep-dcekajavcj2c73chlss0 succeeded at 2026-12-12 13:00 UTC from source commit 00284f902d987bfc67283fe3eba922ee5de3465a. Render logs confirmed the Node service started on port 10000.


## Structured lookup pilot run — 2026-12-12
- Re-imported the supplied Apple Music text export into a fresh production page after confirming an already-open browser tab was still showing stale pre-deploy UI. The import contained 70 tracks and 61 unique artist names.
- Ran the new Wikidata + MusicBrainz action against that playlist. The production UI reports “Checked 20 of 61 unique artists · 0 cited artist-influence links · 0 Brave searches.” No Brave requests were made and the Brave pilot counter was not consumed.
- No cited influence edge was produced, so the graph correctly remains empty rather than treating shared artists or metadata as influence. The 20/61 figure is the app’s current result label; confirm its precise meaning before using it as a MusicBrainz match-rate metric.
- The result indicates that this strict, cited Wikidata route has sparse coverage for this playlist. It cannot establish that the artists or recordings have no influence relationships; track-level relations and uncited claims are outside this first pass.
- Fresh production page verified the updated structured-source interface and completed result. The older browser tab showed stale copy; the new tab is on https://my-music-dna-api.onrender.com/?structured-check=20261212. No changes were made to the existing Brave search flow or daily limit.


## Parallel Search playlist pilot — 2026-12-12
- Added server-side Parallel Search using the Render environment variable `PARALLEL_API_KEY` (names-only audit confirmed the variable exists; secret value was not read). The route runs five Parallel Fast searches, with up to 10 results each. It sends the 61 unique artist names from the supplied 70-track Apple Music text export; song titles and the full export remain in the browser. The pilot flow does not call Brave, Wikidata, or MusicBrainz. Existing 3–5-song Brave research and the Brave daily counter remain unchanged.
- Production deploy `dep-dceksiuq1p3s73et82ng` from commit `952e904705b5f387fc3efb56181ed856d637fc00` ran the first five-request pilot. It surfaced apparent duplicate pairs and a weak match from a multiline search excerpt. Commit `9688a1e15243839219ac1b08c704ec48a2197733` split snippets into sentence/newline segments and deduplicated leads by artist pair; deploy `dep-dceku8d9fdbs73ffimmg` is live.
- Retested the same import against the updated production deploy. UI result: 5 Parallel searches, 4 influence source leads, 0 failed requests, 0 Brave searches. Three unique pairs were clear in the displayed leads: Nirvana–Weezer (Kerrang), Bowie–Nirvana (Al Arabiya), and Bowie–Kanye (Al Arabiya). The Bowie–Kanye pair appears twice in the live map, despite the pair-deduplication logic; investigate why the UI shows this duplicate before treating the edge count as unique pairs. The snippets are search-result leads, not independently verified claims, and direction remains unclear.
- The live UI currently shows the corrected segmentation and source links. `node --check app.js` passed for the deployed deduplication patch. No tests were added. Approximate provider list-price cost is $0.005 per five-request pass before credits; two five-request passes were run for this validation cycle.
- Current production verification page: `https://my-music-dna-api.onrender.com/?parallel-final=20261212`.


## Free-first plus Parallel playlist verification — 2026-12-12
- Implemented playlist research order: call the free MusicBrainz/Wikidata endpoint first; if it returns no influence edges, run the existing five-request Parallel Fast fallback. If the free pass returns links, those are rendered without calling Parallel. This feature does not use Brave.
- Production deploy `dep-dcel1u8n74is738p95dg` is live from commit `023f16f57fec962db16a7d9bc61b65aaa3e04f8b` (includes app.js change from `6d27c0ca8b0fe3456f11d62c33115f5d327918bf`). Re-imported the same 70-track, 61-artist playlist and ran the flow.
- The free-source pass produced no mapped influence edges, so the app called Parallel. Final UI: 5 Parallel searches, 5 influence source leads, 0 failed, 0 Brave searches. Leads shown include Nirvana–Weezer (Kerrang), Bowie–Nirvana and Bowie–Kanye (Al Arabiya), plus other snippet-derived leads. The Bowie–Kanye pair still appears twice, and a Weezer–No Doubt co-mention appears as a lead although its excerpt says No Doubt's sound does not rely heavily on outside influences; tighten evidence qualification/dedup before treating those as reliable connections.
- UI caveat: the status text during research still says “Searching ... Parallel” before the free pass has finished, and a few explanatory captions still say only Parallel is used / no Wikidata calls. Update status and captions to reflect actual free-first flow. Free-source check takes noticeably longer due to sequential MusicBrainz requests across 61 artists.
- User-visible test page: `https://my-music-dna-api.onrender.com/?free-first-verify=20261212`.


## Exa and Tavily playlist search — 2026-12-12
- User requested adding Exa and Tavily while skipping free sources. Render environment variable names were checked (values were not read); `EXA_API_KEY` and `TAVILY_API_KEY` are present alongside `PARALLEL_API_KEY`.
- Playlist route now runs five capped Parallel Fast searches plus one Exa Search request and one Tavily basic Search request concurrently. Each provider returns source title, URL, and excerpt into the existing strict playlist candidate matcher. The playlist UI reports seven paid provider requests, possible provider charges, and explicitly says no free-source or Brave lookup runs.
- Changes: server provider integration commit `66c66fe980b606e1becf260f618f825bc6b84218`; client switches off the free-first route and updates status labels in `1bc43f3b99ec60539e659ff8c520dd01f9137530`; copy update `830bd174f011a720d2f7bfdd61818ba68ccb6f1c`; startup syntax correction `80c75fd4e16c67f40a23a4661ff873bbc05e890c`.
- First deployment attempt failed at Node startup due to malformed provider-group aggregation. Corrected server deploy `dep-dceoqqk9v7es73bot5eg` reached live at 2026-12-12 18:08 UTC. The earlier free-first deployment was restored as current service until this successful deploy.
- No provider searches were run as part of this code deploy, so no new search charges were incurred. Next step is to verify one playlist search across all three paid providers; keep it to this single bounded run and capture provider success/failure counts and duplicate/weak-edge examples. A five-call Parallel batch plus one Exa and one Tavily request is the current per-run cap. The duplicate Bowie–Kanye and weak Weezer–No Doubt leads from the previous pilot remain known matcher-quality issues.


## Exa + Tavily playlist search pilot — 2026-12-12
- Ran the 70-track / 61-artist Apple Music export through the live three-provider flow after restoring the original file from Library. Result status: Exa, Tavily, Parallel (7 requests) · 4 influence source leads · 0 failed · 0 Brave searches. Provider responses completed successfully; the visible leads are Nirvana–Weezer (Kerrang), Bowie–Nirvana (Al Arabiya), and Bowie–Kanye (Al Arabiya, shown twice).
- Exa and Tavily did not add a distinct visible pair beyond the source leads surfaced in this run. This is only a result-snippet lead map, not verified influence research. The duplicate Bowie–Kanye pair remains a known matcher issue.
- Test page: `https://my-music-dna-api.onrender.com/?provider-run=20261212`. Seven paid-provider requests were made in this run. Exact provider billing is account/plan dependent; do not claim a precise charge without checking provider usage dashboards.
- UI polish still needed: the action button says “Search with Parallel AI,” and the map legend/no-result/unconnected labels still refer to Parallel alone. Update these labels to reflect all three providers. Also investigate why only Parallel source examples appeared and verify which provider supplied each visible result.


## Common Chord saved influence lookup — 2026-12-12
- My Music DNA now sends the imported playlist's song title/artist pairs from its server to Common Chord's dedicated, read-only `/api/integration/music-dna/influences` endpoint using a server-held Bearer token. It also sends unique artist names to the existing Exa, Tavily, and capped Parallel search providers as before. The full playlist export stays in the browser; song titles/artists are transmitted to Common Chord solely to match saved recordings.
- The service token is held only in Render environment variables on both servers; it is not returned to browser JavaScript. Common Chord performs exact normalized title+artist matches against stored recordings and returns only edges already marked human-reviewed, limited to direct influence/artist influence, with original evidence URL. It neither starts Common Chord jobs nor authorizes paid research.
- My Music DNA commits: server bridge invocation `628fcc1afc5ed3370a5fa9c0c0490ef46027a911`, UI mapping/direction/status `2cc5484c51230c4d0d6883703430cd07234a84fc`, privacy copy `dd7a0403d831bd356a0b6ff8f978be21f440fc73`. Deploy `dep-dcep1r7f3r2c73ddlgcg` confirmed live. Common Chord endpoint is live at deploy `dep-dcep1seq1p3s73f8tb1g`.
- No new paid searches were run. End-to-end service invocation with an existing saved reviewed influence pair is still unverified; test via a read-only lookup before relying on this as a validated connection. If no exact Common Chord recording matches exist, its contribution will be empty; the app keeps existing provider behavior.


## Integrated playlist influence search — 2026-12-12
- The first attempt returned the server's “Send one to one hundred playlist songs for saved Common Chord lookup” validation error. The deployed client sent the artist roster but omitted the required song title/artist pairs; server validation happens before Common Chord or any web provider is called, so that attempt started no Common Chord lookup and no paid search requests.
- Fixed the playlist client request to send trimmed title/artist pairs alongside the unique artist roster. Updated the search action and result labels to describe the integrated sources and sourced influence links. Commit `76644456c9ccb9fc1863ce4205159d523d24245f`; Render deploy `dep-dcepcct9fdbs73frre90` is live (2026-12-12 18:45:40 UTC).
- Re-imported the 70-track / 61-artist playlist and ran one combined pass. UI confirmed Common Chord saved findings + Exa + Tavily + 7 total provider requests (five Parallel Fast, one Exa, one Tavily), 0 failures, 0 Brave searches. No Common Chord saved influence link appeared in the rendered map. The map displayed four cards but only three unique artist pairs: Nirvana → Weezer (Kerrang), David Bowie → Nirvana (Al Arabiya), and David Bowie → Kanye West (Al Arabiya). Bowie–Kanye appears twice from the same article; deduplicate by normalized artist pair/source before treating card count as link count.
- These are artist-level search-result leads. Playlist song nodes are representative tracks by those artists; the excerpts do not document influence between those specific recordings. Keep this caveat visible and do not report the map as independently verified song-level influence.
- Remaining UI copy debt: the upper playlist metadata explanation still describes only five Parallel requests and says song titles stay in the browser; the new integrated flow sends song title/artist pairs to Common Chord and unique artist names to Exa, Tavily, and Parallel. Correct that privacy/provider explanation in a later UI pass.
## Tempo, energy, and source-year map — 2026-12-12
- Added a dedicated **Tempo + energy** playlist tab with a responsive BPM × energy bubble chart. Genre controls color, bubble area represents an artist's track count, and dashed labeled rings group measured tracks by repeat artist. Hover/focus exposes title, artist, BPM, imported energy score, and genre.
- The Apple Music export does not include measured BPM or energy. The chart starts with an honest empty state; users can download a local CSV template and import measured values using title, artist, BPM, and energy. Matching and parsing happen in the browser; the CSV and audio are not uploaded. Energy can be imported on a 0–1, 0–10, or 0–100 scale and is normalized only for chart display. Different providers may use different meanings for energy.
- Spotify says new Web API use cases cannot use Audio Features or Audio Analysis endpoints; Apple Music song metadata does not provide those measures. Apple's newer MusicUnderstanding APIs analyze local/complete audio assets and do not support HLS livestreams. Automatic population therefore remains out of scope until an authorized audio source and analysis provider are chosen.
- Replaced playlist-specific 1990s/Rock story copy with dynamic collective-taste narration derived from that import's leading decades, genres, repeat artists, and (when supplied) average BPM/energy. Humor is aimed at the playlist as a shared personality, not at individual contributors.
- Influence map endpoints now display release year next to each connected song (and in song nodes). Source leads show a clickable source citation and expandable supporting excerpt when available. The UI continues to describe these as artist-level influence leads when the source is artist-level, rather than claiming the specific recording was influenced.
- No external audio analysis, Spotify/Apple API audio lookup, playlist influence search, or new paid provider call was made as part of this change.
- Commits: index.html 750b10a9f66284038da5405e26dd6c192ebfc318; styles.css ddf9e67518e226c652a051f4443e48bc899ed744; app.js e3f990d3240c3b023c1e194863be5bedc395fceb.
- Live Render deploy: dep-dcesqdlg1s2s738k920g, succeeded at 2026-12-12 22:40:16 UTC from commit e3f990d3240c3b023c1e194863be5bedc395fceb.
### Follow-up deployment verification — 2026-12-12
- Live browser review found a startup error: the audio-feature CSV input is created only after a playlist import, but its change listener was attached during initial page load. This prevented subsequent page handlers, including playlist import, from registering. Changed to a delegated change listener on the permanent audio panel (commit 1a13a46aba4e606bfee6a75621f0194f2ba89e0b).
- Clarified the auto-detect label to include all accepted scales, including 0–10 (commit 40773438b707fe6c126270679a574785c01e50ad).
- Final Render deployment dep-dcest74s728c73bghc1g is live from commit 40773438b707fe6c126270679a574785c01e50ad (succeeded 2026-12-12 22:46:11 UTC).
- Browser confirmed the supplied 70-track export imports, the Story and Tempo + energy tabs render, and the chart provides the expected empty state and CSV controls. No JavaScript app.js errors appeared after the correction. No influence search, audio analysis, or external provider call was run during this verification.
- Current chart remains empty until measured BPM/energy values are imported. The Influence map remains empty until the user explicitly runs its potentially billable search.
