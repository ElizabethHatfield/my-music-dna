# My Music DNA

A responsive song-story app with a five-song visual demo and a source-first research mode for new song lists.

## Run locally

Requires Node.js 20 or later.

    npm start

Then open http://localhost:10000.

## Render

Deploy the repository as a Node web service:

- Runtime: Node
- Build command: \`yarn\` or \`npm install\`
- Start command: \`yarn start\` or \`npm start\`
- Environment variable: \`BRAVE_SEARCH_API_KEY\` (server-side only)

The server serves the webpage and proxies bounded searches to Brave Search. The browser never receives the API key.

## Research behavior

For a new list of 3–5 songs, the app runs up to 15 Brave web searches: one song-history search per song and one query per pair. It displays result titles, URLs, and search snippets as leads to review. It does not use ChatGPT, the Common Chord engine, or an LLM to infer relationships. Search results are not verified musical connections; the reviewer must inspect sources before drawing a map or writing a story.

New lists produce a dynamic map and story from only the connections the user reviews and approves. The story uses deterministic templates and the user's own optional memory notes; it does not infer personality or claim that unreviewed songs are unrelated. The five demo songs remain a convenient sample list, not a fixed output.

The server also has an in-memory daily search ceiling. Configure a provider-side usage/spending cap before making the public endpoint widely available; the in-memory ceiling resets if the service restarts.
