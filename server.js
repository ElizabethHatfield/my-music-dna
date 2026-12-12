const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const PORT = Number(process.env.PORT || 10000);
const ROOT = __dirname;
const BRAVE_ENDPOINT = "https://api.search.brave.com/res/v1/web/search";
const MAX_BODY_BYTES = 64 * 1024;
const MAX_SEARCHES_PER_REQUEST = 15;
const MAX_SEARCHES_PER_UTC_DAY = 30;
const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
};

let dailyCounter = { day: new Date().toISOString().slice(0, 10), count: 0 };

function sendJson(response, status, data) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  response.end(JSON.stringify(data));
}

function parseSong(value) {
  const input = String(value).trim();
  const match = input.match(/^(.+?)\s+[—–-]\s+(.+)$/);
  return { input: input, title: (match ? match[1] : input).trim(), artist: match ? match[2].trim() : "" };
}

function buildQueries(songs) {
  const queries = [];
  for (const song of songs) {
    const terms = ['"' + song.title + '"', song.artist, "songwriter influence inspiration interview"].filter(Boolean).join(" ");
    queries.push({ type: "song", songIndex: queries.length, label: "Song history: " + song.input, query: terms });
  }
  for (let left = 0; left < songs.length; left += 1) {
    for (let right = left + 1; right < songs.length; right += 1) {
      const a = songs[left];
      const b = songs[right];
      const terms = ['"' + a.title + '"', a.artist, '"' + b.title + '"', b.artist, "connection influence collaboration"].filter(Boolean).join(" ");
      queries.push({ type: "pair", leftIndex: left, rightIndex: right, label: "Possible link: " + a.input + " ↔ " + b.input, query: terms });
    }
  }
  return queries.slice(0, MAX_SEARCHES_PER_REQUEST);
}

async function handlePlaylistConnections(request, response) {
  if (request.method !== "POST") {
    sendJson(response, 405, { error: "Use POST for playlist connection research." });
    return;
  }
  const apiKey = process.env.BRAVE_SEARCH_API_KEY;
  if (!apiKey) {
    sendJson(response, 503, { error: "The server is missing BRAVE_SEARCH_API_KEY. Add it in this Web Service's Render Environment settings." });
    return;
  }

  let payload;
  try {
    payload = await readJson(request);
  } catch (error) {
    sendJson(response, 400, { error: error.message === "Request is too large." ? error.message : "Request body must be valid JSON." });
    return;
  }

  const rawSongs = payload && payload.songs;
  if (!Array.isArray(rawSongs) || rawSongs.length < 1 || rawSongs.length > MAX_SEARCHES_PER_REQUEST) {
    sendJson(response, 400, { error: "Search one to fifteen imported songs per batch." });
    return;
  }
  if (rawSongs.some(function (song) {
    return !song || typeof song.title !== "string" || !song.title.trim() || song.title.length > 160
      || typeof song.artist !== "string" || !song.artist.trim() || song.artist.length > 160
      || !Number.isInteger(song.index) || song.index < 0 || song.index >= 100;
  })) {
    sendJson(response, 400, { error: "Each batch item needs a title, artist, and valid playlist index." });
    return;
  }

  const today = new Date().toISOString().slice(0, 10);
  if (dailyCounter.day !== today) dailyCounter = { day: today, count: 0 };
  const remaining = MAX_SEARCHES_PER_UTC_DAY - dailyCounter.count;
  if (remaining <= 0) {
    sendJson(response, 429, { error: "This server has reached its 30-search daily pilot limit. Try again tomorrow." });
    return;
  }
  const allowedSongs = rawSongs.slice(0, Math.min(MAX_SEARCHES_PER_REQUEST, remaining));
  const queries = allowedSongs.map(function (song) {
    const query = ['"' + song.title.trim() + '"', '"' + song.artist.trim() + '"',
      "influenced inspired sample interpolation cover songwriter producer collaboration"].join(" ");
    return {
      type: "playlist-song",
      songIndex: song.index,
      label: "Documented song links: " + song.title.trim() + " — " + song.artist.trim(),
      query: query,
    };
  });
  dailyCounter.count += queries.length;

  const settled = await Promise.allSettled(queries.map(async function (item) {
    return Object.assign({}, item, { results: await searchBrave(item.query, apiKey) });
  }));
  const groups = settled.map(function (item, index) {
    return item.status === "fulfilled"
      ? item.value
      : Object.assign({}, queries[index], { results: [], error: item.reason && item.reason.message || "This search failed." });
  });
  const resultCount = groups.reduce(function (total, group) { return total + group.results.length; }, 0);
  sendJson(response, 200, {
    groups: groups,
    searchCount: queries.length,
    resultCount: resultCount,
    note: "Search results are leads. A playlist edge is shown only when a result names both imported tracks and includes an explicit relationship cue.",
  });
}

async function readJson(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new Error("Request is too large.");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

async function searchBrave(query, apiKey) {
  const url = new URL(BRAVE_ENDPOINT);
  url.searchParams.set("q", query);
  url.searchParams.set("count", "5");
  url.searchParams.set("country", "US");
  url.searchParams.set("search_lang", "en");
  const response = await fetch(url, {
    headers: { "Accept": "application/json", "X-Subscription-Token": apiKey },
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) throw new Error("Brave rejected the API key. Check the key saved in Render.");
    if (response.status === 429) throw new Error("Brave search quota or rate limit reached. Try again later.");
    throw new Error("Brave search returned HTTP " + response.status + ".");
  }
  const data = await response.json();
  const results = Array.isArray(data.web && data.web.results) ? data.web.results : [];
  return results.map(function (item) {
    return {
      title: item.title || item.url || "Untitled source",
      url: item.url || "",
      domain: (item.profile && item.profile.long_name) || (item.meta_url && item.meta_url.hostname) || "",
      description: item.description || "",
    };
  }).filter(function (item) { return item.url; });
}

async function handleResearch(request, response) {
  if (request.method !== "POST") {
    sendJson(response, 405, { error: "Use POST for research." });
    return;
  }
  const apiKey = process.env.BRAVE_SEARCH_API_KEY;
  if (!apiKey) {
    sendJson(response, 503, { error: "The server is missing BRAVE_SEARCH_API_KEY. Add it in this Web Service's Render Environment settings." });
    return;
  }

  let payload;
  try {
    payload = await readJson(request);
  } catch (error) {
    sendJson(response, 400, { error: error.message === "Request is too large." ? error.message : "Request body must be valid JSON." });
    return;
  }

  const rawSongs = payload && payload.songs;
  if (!Array.isArray(rawSongs) || rawSongs.length < 3 || rawSongs.length > 5) {
    sendJson(response, 400, { error: "Enter between three and five songs." });
    return;
  }
  if (rawSongs.some(function (song) { return typeof song !== "string" || !song.trim() || song.length > 160; })) {
    sendJson(response, 400, { error: "Each song must be a non-empty title and artist under 160 characters." });
    return;
  }

  const queries = buildQueries(rawSongs.map(parseSong));
  const today = new Date().toISOString().slice(0, 10);
  if (dailyCounter.day !== today) dailyCounter = { day: today, count: 0 };
  if (dailyCounter.count + queries.length > MAX_SEARCHES_PER_UTC_DAY) {
    sendJson(response, 429, { error: "This server has reached its 30-search daily pilot limit. Try again tomorrow." });
    return;
  }
  dailyCounter.count += queries.length;

  const settled = await Promise.allSettled(queries.map(async function (item) {
    return Object.assign({}, item, { results: await searchBrave(item.query, apiKey) });
  }));
  const groups = settled.map(function (item, index) {
    return item.status === "fulfilled"
      ? item.value
      : Object.assign({}, queries[index], { results: [], error: item.reason && item.reason.message || "This search failed." });
  });
  const resultCount = groups.reduce(function (total, group) { return total + group.results.length; }, 0);
  sendJson(response, 200, {
    groups: groups,
    searchCount: queries.length,
    resultCount: resultCount,
    note: "Search results are leads for review, not verified musical connections.",
  });
}

function base64url(value) { return Buffer.from(value).toString('base64url'); }

function handleAppleDeveloperToken(request, response) {
  if (request.method !== 'POST') { sendJson(response, 405, { error: 'Use POST to prepare the Apple Music connection.' }); return; }
  const allowedOrigin = process.env.APPLE_MUSIC_ORIGIN || 'https://my-music-dna-api.onrender.com';
  if (request.headers.origin !== allowedOrigin) { sendJson(response, 403, { error: 'Apple Music connection requests must come from the My Music DNA website.' }); return; }
  const teamId = process.env.APPLE_MUSIC_TEAM_ID;
  const keyId = process.env.APPLE_MUSIC_KEY_ID;
  const privateKey = String(process.env.APPLE_MUSIC_PRIVATE_KEY || '').split('\\n').join('\n');
  if (!teamId || !keyId || !privateKey) {
    sendJson(response, 503, { error: 'Apple Music is not configured yet. Add APPLE_MUSIC_TEAM_ID, APPLE_MUSIC_KEY_ID, and APPLE_MUSIC_PRIVATE_KEY in the Render Web Service Environment settings.' });
    return;
  }
  try {
    const issuedAt = Math.floor(Date.now() / 1000);
    const header = base64url(JSON.stringify({ alg: 'ES256', kid: keyId, typ: 'JWT' }));
    const payload = base64url(JSON.stringify({ iss: teamId, iat: issuedAt, exp: issuedAt + 1800, origin: [allowedOrigin] }));
    const unsignedToken = header + '.' + payload;
    const signature = require('node:crypto').sign('sha256', Buffer.from(unsignedToken), { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url');
    sendJson(response, 200, { developerToken: unsignedToken + '.' + signature });
  } catch {
    sendJson(response, 503, { error: 'The Apple Music signing key could not be used. Check that APPLE_MUSIC_PRIVATE_KEY contains the complete .p8 key.' });
  }
}

function serveStatic(request, response) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    sendJson(response, 405, { error: "Method not allowed." });
    return;
  }
  const pathname = new URL(request.url, "http://localhost").pathname;
  let decoded;
  try { decoded = decodeURIComponent(pathname); }
  catch { sendJson(response, 400, { error: "Invalid path." }); return; }
  const relative = decoded === "/" ? "index.html" : decoded.replace(/^\/+/, "");
  const filePath = path.resolve(ROOT, relative);
  if (filePath !== ROOT && !filePath.startsWith(ROOT + path.sep)) {
    sendJson(response, 403, { error: "Forbidden." });
    return;
  }
  fs.stat(filePath, function (statError, stats) {
    if (statError || !stats.isFile()) {
      sendJson(response, 404, { error: "Not found." });
      return;
    }
    response.writeHead(200, {
      "Content-Type": mimeTypes[path.extname(filePath).toLowerCase()] || "application/octet-stream",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
    if (request.method === "HEAD") response.end();
    else fs.createReadStream(filePath).pipe(response);
  });
}

const server = http.createServer(function (request, response) {
  const pathname = new URL(request.url, "http://localhost").pathname;
  if (pathname === "/api/health") {
    sendJson(response, 200, { status: "ok" });
  } else if (pathname === "/api/apple-music/developer-token") {
    handleAppleDeveloperToken(request, response);
  } else if (pathname === "/api/research") {
    handleResearch(request, response).catch(function () {
      if (!response.headersSent) sendJson(response, 502, { error: "Research request could not be completed." });
      else response.destroy();
    });
  } else if (pathname === "/api/playlist-connections") {
    handlePlaylistConnections(request, response).catch(function () {
      if (!response.headersSent) sendJson(response, 502, { error: "Playlist connection search could not be completed." });
      else response.destroy();
    });
  } else if (pathname.startsWith("/api/")) {
    sendJson(response, 404, { error: "API route not found." });
  } else {
    serveStatic(request, response);
  }
});

server.listen(PORT, "0.0.0.0", function () {
  console.log("My Music DNA listening on port " + PORT);
});
