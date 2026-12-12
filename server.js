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

const MUSICBRAINZ_API = "https://musicbrainz.org/ws/2";
const WIKIDATA_QUERY_API = "https://query.wikidata.org/sparql";
const MUSICBRAINZ_USER_AGENT = "MyMusicDNA/1.0 (https://my-music-dna-api.onrender.com)";
const musicBrainzArtistCache = new Map();
let musicBrainzRequestQueue = Promise.resolve();
let musicBrainzLastRequestAt = 0;

function normalizeArtistName(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function musicBrainzSearchArtist(name) {
  const cacheKey = normalizeArtistName(name);
  if (musicBrainzArtistCache.has(cacheKey)) return musicBrainzArtistCache.get(cacheKey);
  const task = musicBrainzRequestQueue.then(async function () {
    const delay = Math.max(0, 1100 - (Date.now() - musicBrainzLastRequestAt));
    if (delay) await new Promise(function (resolve) { setTimeout(resolve, delay); });
    musicBrainzLastRequestAt = Date.now();
    const escaped = String(name).replace(/(["\\])/g, "\\\\$1");
    const url = MUSICBRAINZ_API + "/artist/?query=" + encodeURIComponent('artist:"' + escaped + '"') + "&fmt=json&limit=10";
    const response = await fetch(url, {
      headers: { "Accept": "application/json", "User-Agent": MUSICBRAINZ_USER_AGENT },
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) throw new Error("MusicBrainz returned HTTP " + response.status + ".");
    const data = await response.json();
    const exact = (Array.isArray(data.artists) ? data.artists : []).filter(function (artist) {
      return normalizeArtistName(artist.name) === cacheKey && /^[0-9a-f-]{36}$/i.test(artist.id || "");
    });
    const unique = Array.from(new Map(exact.map(function (artist) { return [artist.id, artist]; })).values());
    const result = unique.length === 1
      ? { status: "matched", inputName: name, id: unique[0].id, name: unique[0].name, disambiguation: unique[0].disambiguation || "" }
      : { status: unique.length > 1 ? "ambiguous" : "not-found", inputName: name };
    musicBrainzArtistCache.set(cacheKey, Promise.resolve(result));
    return result;
  });
  musicBrainzRequestQueue = task.catch(function () {});
  musicBrainzArtistCache.set(cacheKey, task.catch(function (error) {
    musicBrainzArtistCache.delete(cacheKey);
    throw error;
  }));
  return musicBrainzArtistCache.get(cacheKey);
}

function wikidataInfluenceQuery(mbids) {
  const values = mbids.map(function (id) { return '"' + id + '"'; }).join(" ");
  return [
    "SELECT DISTINCT ?subjectMBID ?subjectLabel ?subject ?influencerMBID ?influencerLabel ?influencer ?evidenceURL WHERE {",
    "  VALUES ?subjectMBID { " + values + " }",
    "  ?subject wdt:P434 ?subjectMBID ; rdfs:label ?subjectLabel ; p:P737 ?claim .",
    '  FILTER(LANG(?subjectLabel) = "en")',
    "  ?claim ps:P737 ?influencer ; prov:wasDerivedFrom/pr:P854 ?evidenceURL .",
    "  ?influencer wdt:P434 ?influencerMBID ; rdfs:label ?influencerLabel .",
    '  FILTER(LANG(?influencerLabel) = "en")',
    '  FILTER(STRSTARTS(STR(?evidenceURL), "https://") || STRSTARTS(STR(?evidenceURL), "http://"))',
    "}",
  ].join("\n");
}

async function handleParallelInfluences(request, response) {
  if (request.method !== "POST") {
    sendJson(response, 405, { error: "Use POST for Parallel playlist influence research." });
    return;
  }
  const apiKey = process.env.PARALLEL_API_KEY;
  if (!apiKey) {
    sendJson(response, 503, { error: "The server is missing PARALLEL_API_KEY. Add it in this Web Service's Render Environment settings." });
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
  if (!Array.isArray(rawSongs) || rawSongs.length < 1 || rawSongs.length > 100
    || rawSongs.some(function (song) { return !song || typeof song.title !== "string" || typeof song.artist !== "string" || !song.title.trim() || !song.artist.trim() || song.title.length > 250 || song.artist.length > 250; })) {
    sendJson(response, 400, { error: "Send one to one hundred playlist songs for saved Common Chord lookup." });
    return;
  }
  const rawArtists = payload && payload.artists;
  if (!Array.isArray(rawArtists) || rawArtists.length < 1 || rawArtists.length > 100
    || rawArtists.some(function (name) { return typeof name !== "string" || !name.trim() || name.length > 200; })) {
    sendJson(response, 400, { error: "Send one to one hundred artist names for Parallel influence search." });
    return;
  }
  const artists = Array.from(new Map(rawArtists.map(function (name) {
    const trimmed = name.trim();
    return [normalizeArtistName(trimmed), trimmed];
  }).filter(function (entry) { return entry[0]; }).map(function (entry) { return [entry[0], entry[1]]; })).values());
  if (!artists.length) {
    sendJson(response, 400, { error: "No artist names were provided." });
    return;
  }

  const roster = artists.join("; ");
  const angles = [
    { label: "Artist interviews", objective: "Find documented influence or inspiration statements among these playlist artists. Prioritize direct interviews and musician comments. Artist roster: " + roster, search_queries: ["artist influence interview", "musician inspired by artist", "artist cites influences"] },
    { label: "Music journalism", objective: "Find reputable music journalism documenting one playlist artist influencing or inspiring another. The source must name both artists and describe the relationship. Artist roster: " + roster, search_queries: ["music artist influence profile", "artists inspired by peers", "musician influence interview"] },
    { label: "Artist biographies", objective: "Find reliable biographies or artist profiles that document influence between artists in this playlist. Exclude genre similarity, shared credits, collaborations, and covers. Artist roster: " + roster, search_queries: ["artist biography musical influences", "musician inspiration profile", "artist influenced by musician"] },
    { label: "Recorded influences", objective: "Find explicit, source-backed statements about musical influence or inspiration between artists in this playlist, including which artist influenced which. Artist roster: " + roster, search_queries: ["musician names influence statement", "artist interview inspirations", "music influence documented"] },
    { label: "Cross-artist influence", objective: "Search for reliable pages that explicitly connect two or more artists in this playlist through influence or inspiration. Do not treat shared genre or collaboration as influence. Artist roster: " + roster, search_queries: ["artists influence each other", "musician inspired by peers", "artist cites musical influence"] },
  ];
  const settled = await Promise.allSettled(angles.map(async function (angle) {
    const upstream = await fetch("https://api.parallel.ai/v1/search", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": apiKey },
      body: JSON.stringify({
        objective: angle.objective,
        search_queries: angle.search_queries,
        mode: "fast",
        advanced_settings: { max_results: 10 },
      }),
      signal: AbortSignal.timeout(30000),
    });
    if (!upstream.ok) {
      if (upstream.status === 401 || upstream.status === 403) throw new Error("Parallel rejected the API key. Check PARALLEL_API_KEY in Render.");
      if (upstream.status === 429) throw new Error("Parallel rate limit reached. Try again later.");
      throw new Error("Parallel Search returned HTTP " + upstream.status + ".");
    }
    const result = await upstream.json();
    const results = Array.isArray(result.results) ? result.results.map(function (item) {
      let url = "";
      try {
        const parsed = new URL(item.url);
        if (parsed.protocol === "http:" || parsed.protocol === "https:") url = parsed.href;
      } catch {}
      return {
        title: item.title || url || "Untitled source",
        url: url,
        domain: (function () { try { return new URL(url).hostname; } catch { return ""; } })(),
        description: Array.isArray(item.excerpts) ? item.excerpts.join("\n\n") : "",
      };
    }).filter(function (item) { return item.url; }) : [];
    return { label: angle.label, query: angle.search_queries.join(" · "), results: results };
  }));
  const parallelGroups = settled.map(function (item, index) {
    return item.status === "fulfilled"
      ? item.value
      : { label: "Parallel · " + angles[index].label, query: angles[index].search_queries.join(" · "), results: [], error: item.reason && item.reason.message || "Parallel Search failed." };
  });
  const providerTasks = [
    ["Exa", process.env.EXA_API_KEY, async function (key) {
      const r = await fetch("https://api.exa.ai/search", { method: "POST", headers: { "Content-Type": "application/json", "x-api-key": key }, body: JSON.stringify({ query: "Documented musical influence or inspiration relationships among these artists. Name both artists and the explicit relationship; exclude similarity, collaboration, covers, and shared credits. " + roster, type: "auto", numResults: 10, contents: { highlights: true } }), signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw new Error("Exa HTTP " + r.status);
      const d = await r.json();
      return (d.results || []).map(x => ({ title: x.title || x.url, url: x.url, domain: (new URL(x.url)).hostname, description: Array.isArray(x.highlights) ? x.highlights.join("\n") : "" }));
    }],
    ["Tavily", process.env.TAVILY_API_KEY, async function (key) {
      const r = await fetch("https://api.tavily.com/search", { method: "POST", headers: { "Content-Type": "application/json", "Authorization": "Bearer " + key }, body: JSON.stringify({ query: "Documented musical influence or inspiration relationships among these artists. Name both artists and the explicit relationship; exclude similarity, collaboration, covers, and shared credits. " + roster, search_depth: "basic", max_results: 10, include_answer: false, include_raw_content: false }), signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw new Error("Tavily HTTP " + r.status);
      const d = await r.json();
      return (d.results || []).map(x => ({ title: x.title || x.url, url: x.url, domain: x.domain || "", description: x.content || "" }));
    }],
  ];
  const addedGroups = await Promise.all(providerTasks.map(async function (task) {
    if (!task[1]) return { label: task[0], query: "Key missing", results: [], error: task[0] + " API key is missing." };
    try { return { label: task[0], query: "Playlist artist influence search", results: await task[2](task[1]) }; }
    catch (error) { return { label: task[0], query: "Playlist artist influence search", results: [], error: error.message || task[0] + " search failed." }; }
  }));
  let commonChordGroup = { label: "Common Chord · saved reviewed influence", query: "Read-only saved findings", results: [], error: "" };
  const ccToken = process.env.COMMON_CHORD_SERVICE_TOKEN || "";
  const ccBase = String(process.env.COMMON_CHORD_URL || "https://common-chord.onrender.com").replace(/\/+$/, "");
  if (ccToken.length >= 32) {
    try {
      const ccResponse = await fetch(ccBase + "/api/integration/music-dna/influences", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": "Bearer " + ccToken },
        body: JSON.stringify({ songs: rawSongs.map(function (song) { return { title: song.title.trim(), artist: song.artist.trim() }; }) }),
        signal: AbortSignal.timeout(20000),
      });
      const ccData = await ccResponse.json().catch(function () { return {}; });
      if (!ccResponse.ok) throw new Error(ccData.error || "Common Chord returned HTTP " + ccResponse.status + ".");
      commonChordGroup.results = (ccData.edges || []).map(function (edge) {
        const source = edge.source || {}, target = edge.target || {};
        const url = edge.evidence_url || "";
        if (!url || !/^https:\/\//i.test(url) || !source.artist || !target.artist) return null;
        return {
          title: "Common Chord reviewed influence · " + source.artist + " → " + target.artist,
          url: url,
          domain: (function () { try { return new URL(url).hostname; } catch { return ""; } })(),
          description: "Common Chord's human-reviewed saved evidence records " + source.artist + " as influencing " + target.artist + ". " + (edge.musical_element || ""),
          commonChord: true,
          influencerArtist: source.artist,
          subjectArtist: target.artist,
        };
      }).filter(Boolean);
    } catch (error) {
      commonChordGroup.error = error && error.message || "Common Chord saved findings unavailable.";
    }
  } else {
    commonChordGroup.error = "Common Chord service connection is not configured.";
  }
  const groups = parallelGroups.concat(addedGroups, [commonChordGroup]);
  const failedSearchCount = groups.filter(function (group) { return Boolean(group.error); }).length;
  if (failedSearchCount === groups.length) {
    sendJson(response, 502, { error: groups[0].error || "All five Parallel Search requests failed." });
    return;
  }
  sendJson(response, 200, {
    groups: groups,
    searchCount: angles.length + providerTasks.length,
    providerCounts: { Parallel: angles.length, Exa: addedGroups[0].error ? 0 : 1, Tavily: addedGroups[1].error ? 0 : 1, CommonChord: commonChordGroup.error ? 0 : 1 },
    failedSearchCount: failedSearchCount,
    resultCount: groups.reduce(function (total, group) { return total + group.results.length; }, 0),
    braveSearchCount: 0,
    wikidataSearchCount: 0,
    musicBrainzSearchCount: 0,
    note: "Results are source leads. A map edge is shown only when an excerpt names both artists and explicitly mentions influence or inspiration.",
  });
}

async function handleStructuredInfluences(request, response) {
  if (request.method !== "POST") {
    sendJson(response, 405, { error: "Use POST for structured influence research." });
    return;
  }
  let payload;
  try {
    payload = await readJson(request);
  } catch (error) {
    sendJson(response, 400, { error: error.message === "Request is too large." ? error.message : "Request body must be valid JSON." });
    return;
  }
  const rawArtists = payload && payload.artists;
  if (!Array.isArray(rawArtists) || rawArtists.length < 1 || rawArtists.length > 100
    || rawArtists.some(function (name) { return typeof name !== "string" || !name.trim() || name.length > 200; })) {
    sendJson(response, 400, { error: "Send one to one hundred artist names for structured influence lookup." });
    return;
  }
  const unique = Array.from(new Map(rawArtists.map(function (name) {
    const trimmed = name.trim();
    return [normalizeArtistName(trimmed), trimmed];
  }).filter(function (entry) { return entry[0]; }).map(function (entry) { return [entry[0], entry[1]]; })).values());
  if (!unique.length) {
    sendJson(response, 400, { error: "No artist names were provided." });
    return;
  }

  const settled = await Promise.allSettled(unique.map(musicBrainzSearchArtist));
  const resolvedArtists = settled.map(function (item, index) {
    return item.status === "fulfilled"
      ? item.value
      : { status: "lookup-error", inputName: unique[index], error: item.reason && item.reason.message || "MusicBrainz lookup failed." };
  });
  const matched = resolvedArtists.filter(function (artist) { return artist.status === "matched"; });
  const mbids = Array.from(new Set(matched.map(function (artist) { return artist.id; })));
  if (!mbids.length) {
    sendJson(response, 200, {
      resolvedArtists: resolvedArtists,
      connections: [],
      matchedArtistCount: 0,
      uniqueArtistCount: unique.length,
      wikidataStatementCount: 0,
      braveSearchCount: 0,
      note: "MusicBrainz could not resolve a unique artist record for this list, so no influence edges were inferred.",
    });
    return;
  }

  const sparql = wikidataInfluenceQuery(mbids);
  const wdResponse = await fetch(WIKIDATA_QUERY_API, {
    method: "POST",
    headers: {
      "Accept": "application/sparql-results+json",
      "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
      "User-Agent": MUSICBRAINZ_USER_AGENT,
    },
    body: new URLSearchParams({ query: sparql }),
    signal: AbortSignal.timeout(30000),
  });
  if (!wdResponse.ok) throw new Error("Wikidata returned HTTP " + wdResponse.status + ".");
  const wdData = await wdResponse.json();
  const bindings = wdData && wdData.results && Array.isArray(wdData.results.bindings) ? wdData.results.bindings : [];
  const playlistMbids = new Set(mbids);
  const connections = [];
  const seen = new Set();
  bindings.forEach(function (row) {
    const subjectMBID = row.subjectMBID && row.subjectMBID.value;
    const influencerMBID = row.influencerMBID && row.influencerMBID.value;
    const sourceURL = row.evidenceURL && row.evidenceURL.value;
    if (!playlistMbids.has(subjectMBID) || !playlistMbids.has(influencerMBID) || subjectMBID === influencerMBID || !sourceURL) return;
    const key = [subjectMBID, influencerMBID, sourceURL].join("|");
    if (seen.has(key)) return;
    seen.add(key);
    const subjectQid = row.subject && row.subject.value.split("/").pop();
    const influencerQid = row.influencer && row.influencer.value.split("/").pop();
    connections.push({
      subjectMBID: subjectMBID,
      subjectLabel: row.subjectLabel && row.subjectLabel.value || "",
      subjectQid: subjectQid || "",
      influencerMBID: influencerMBID,
      influencerLabel: row.influencerLabel && row.influencerLabel.value || "",
      influencerQid: influencerQid || "",
      evidenceURL: sourceURL,
      wikidataURL: subjectQid ? "https://www.wikidata.org/wiki/" + subjectQid + "#P737" : "",
      subjectMusicBrainzURL: "https://musicbrainz.org/artist/" + subjectMBID,
      influencerMusicBrainzURL: "https://musicbrainz.org/artist/" + influencerMBID,
    });
  });
  sendJson(response, 200, {
    resolvedArtists: resolvedArtists,
    connections: connections,
    matchedArtistCount: matched.length,
    uniqueArtistCount: unique.length,
    wikidataStatementCount: connections.length,
    braveSearchCount: 0,
    note: "Edges represent cited artist-level Wikidata influence statements. They do not establish that a specific recording influenced another.",
  });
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
      '"influenced by" "inspired by" influence'].join(" ");
    return {
      type: "playlist-song",
      songIndex: song.index,
      label: "Influence history: " + song.title.trim() + " — " + song.artist.trim(),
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
    note: "Search results are influence leads. An edge is shown only when a result names both imported tracks and includes explicit influence or inspiration language.",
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
  } else if (pathname === "/api/parallel-influences") {
    handleParallelInfluences(request, response).catch(function (error) {
      if (!response.headersSent) sendJson(response, 502, { error: error && error.message || "Parallel influence search failed." });
      else response.destroy();
    });
  } else if (pathname === "/api/structured-influences") {
    handleStructuredInfluences(request, response).catch(function (error) {
      if (!response.headersSent) sendJson(response, 502, { error: error && error.message || "Structured influence lookup failed." });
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
