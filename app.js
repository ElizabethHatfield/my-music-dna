const demoSongs = [
  "With or Without You — U2",
  "Soulshine — The Allman Brothers Band",
  "Lie in Our Graves — Dave Matthews Band",
  "The Dark of the Matinée — Franz Ferdinand",
  "Fake Empire — The National",
];

const songInputs = [...document.querySelectorAll(".song-input-row input:first-of-type")];
const memoryInputs = [...document.querySelectorAll(".memory-input")];
const setup = document.getElementById("setup");
const demoResult = document.getElementById("result");
const researchResults = document.getElementById("research-results");
const researchStatus = document.getElementById("research-status");
const researchGroups = document.getElementById("research-groups");
const buildButton = document.getElementById("build-map");
const toast = document.getElementById("toast");
let currentResearch = null;

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  window.setTimeout(() => toast.classList.remove("show"), 2500);
}

function escapeHtml(value) {
  return String(value || "").replace(/[&<>"']/g, function (character) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character];
  });
}

function parseSong(song) {
  const match = String(song).match(/^(.+?)\s+[—–-]\s+(.+)$/);
  return { title: match ? match[1].trim() : String(song).trim(), artist: match ? match[2].trim() : "" };
}

function normalized(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function mentions(text, phrase) {
  const haystack = " " + normalized(text) + " ";
  const needle = normalized(phrase);
  return needle.length > 3 && haystack.includes(" " + needle + " ");
}

function connectionKind(text) {
  const value = String(text || "").toLowerCase();
  if (/influenc|inspired|inspiration|influence/.test(value)) return "Influence or inspiration lead";
  if (/sampl|interpolat/.test(value)) return "Sampling or interpolation lead";
  if (/cover version|covered by|cover of|cover song/.test(value)) return "Cover relationship lead";
  if (/co-wrot|co writ|songwriter|wrote the song|written by/.test(value)) return "Songwriting lead";
  if (/collaborat|performed together|worked together|recorded together|bandmate|band member/.test(value)) return "Collaborator lead";
  if (/same label|record label|producer|produced by/.test(value)) return "Shared production lead";
  return "";
}

function connectionFor(group) {
  if (group.type !== "pair") return null;
  const left = parseSong(currentResearch.songs[group.leftIndex]);
  const right = parseSong(currentResearch.songs[group.rightIndex]);
  const leftAnchors = [left.artist, left.title].filter(Boolean);
  const rightAnchors = [right.artist, right.title].filter(Boolean);
  const candidates = (group.results || []).map(function (source) {
    const searchable = [source.title, source.description, source.domain].join(" ");
    const leftFound = leftAnchors.some(function (anchor) { return mentions(searchable, anchor); });
    const rightFound = rightAnchors.some(function (anchor) { return mentions(searchable, anchor); });
    const kind = connectionKind(searchable);
    if (!leftFound || !rightFound || !kind) return null;
    return { source: source, kind: kind, note: source.description || source.title, score: 2 + (source.description ? 1 : 0) };
  }).filter(Boolean);
  candidates.sort(function (a, b) { return b.score - a.score; });
  if (!candidates.length) return null;
  return {
    leftIndex: group.leftIndex,
    rightIndex: group.rightIndex,
    kind: candidates[0].kind,
    note: candidates[0].note,
    source: candidates[0].source,
  };
}

function renderSourceGroups() {
  if (!currentResearch) return;
  researchGroups.innerHTML = currentResearch.groups.map(function (group, groupIndex) {
    const cards = (group.results || []).map(function (source) {
      let href = "";
      try {
        const url = new URL(source.url);
        if (url.protocol === "https:" || url.protocol === "http:") href = url.href;
      } catch {}
      return '<article class="source-card"><a href="' + escapeHtml(href)
        + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(source.title || source.url || "Untitled source")
        + ' <span aria-hidden="true">↗</span></a><div class="source-domain">'
        + escapeHtml(source.domain || "") + '</div><p>' + escapeHtml(source.description || "No preview text was provided.")
        + '</p></article>';
    }).join("");
    const groupError = group.error ? '<p class="source-error">' + escapeHtml(group.error) + '</p>' : "";
    const empty = !cards && !group.error ? '<p class="empty-sources">No pages surfaced for this search.</p>' : "";
    return '<section class="research-group"><div class="research-group-heading"><span>'
      + String(groupIndex + 1).padStart(2, "0") + '</span><div><h3>' + escapeHtml(group.label)
      + '</h3><small>Search: ' + escapeHtml(group.query) + '</small></div></div>'
      + groupError + '<div class="source-grid">' + cards + empty + '</div></section>';
  }).join("");
}

function calculateClusterCount() {
  const count = currentResearch.songs.length;
  const roots = Array.from({ length: count }, function (_, index) { return index; });
  function find(index) {
    if (roots[index] !== index) roots[index] = find(roots[index]);
    return roots[index];
  }
  currentResearch.connections.forEach(function (connection) {
    const a = find(connection.leftIndex);
    const b = find(connection.rightIndex);
    roots[a] = b;
  });
  return new Set(roots.map(function (_, index) { return find(index); })).size;
}

function renderMap() {
  const songsHtml = currentResearch.songs.map(function (song, index) {
    return '<article class="dynamic-song-node"><span class="node-index">' + String(index + 1).padStart(2, "0")
      + '</span><div><b>' + escapeHtml(song) + '</b><small>' + escapeHtml(currentResearch.memories[index] ? "Your note: " + currentResearch.memories[index] : "Chosen song") + '</small></div>'
      + '<a href="' + escapeHtml("https://www.youtube.com/results?search_query=" + encodeURIComponent(song))
      + '" target="_blank" rel="noopener noreferrer" aria-label="Find ' + escapeHtml(song) + ' on YouTube">▶</a></article>';
  }).join("");
  const connectionsHtml = currentResearch.connections.length
    ? currentResearch.connections.map(function (connection) {
        return '<article class="dynamic-connection"><div class="connection-endpoints"><b>'
          + escapeHtml(currentResearch.songs[connection.leftIndex]) + '</b><span>↔</span><b>'
          + escapeHtml(currentResearch.songs[connection.rightIndex]) + '</b></div><span class="connection-kind">'
          + escapeHtml(connection.kind) + '</span><p>' + escapeHtml(connection.note) + '</p>'
          + '<a class="connection-source" href="' + escapeHtml(connection.source.url)
          + '" target="_blank" rel="noopener noreferrer">See source: ' + escapeHtml(connection.source.title) + ' ↗</a>'
          + '</article>';
      }).join("")
    : '<p class="empty-map">Your songs are on the map. This search did not surface a clear connection lead between them. You can still explore every song below.</p>';
  const clusterCount = calculateClusterCount();
  document.getElementById("dynamic-map").innerHTML =
    '<div class="dynamic-map-summary"><b>' + currentResearch.songs.length + ' songs</b><span>·</span><b>'
    + currentResearch.connections.length + ' possible connection leads</b><span>·</span><b>'
    + clusterCount + ' group' + (clusterCount === 1 ? "" : "s") + '</div>'
    + '<p class="map-caveat">The map is generated automatically from search-result titles and snippets. Open Sources if you want to explore the pages; no review is required.</p>'
    + '<div class="dynamic-song-grid">' + songsHtml + '</div><div class="dynamic-connection-list">'
    + connectionsHtml + '</div>';
}

function renderStory() {
  const connections = currentResearch.connections;
  const clusterCount = calculateClusterCount();
  const memoryEntries = currentResearch.memories.map(function (memory, index) {
    return memory ? { song: currentResearch.songs[index], note: memory } : null;
  }).filter(Boolean);
  let story = '<article class="generated-story"><div class="story-kicker">YOUR SONGS, YOUR STORY</div>';
  if (!connections.length) {
    story += '<h3>' + (memoryEntries.length ? 'Your songs are personal landmarks.' : 'Your songs make a map, even when the search finds no clear bridge.') + '</h3>';
    if (memoryEntries.length) {
      story += '<p>The notes you added are the thread that ties this set together:</p>';
      story += memoryEntries.map(function (entry) {
        return '<p><b>' + escapeHtml(entry.song) + '</b> — ' + escapeHtml(entry.note) + '</p>';
      }).join("");
      story += '<p>Together, these are songs tied to your own places, people, and life chapters. Search did not surface a clear documented musical connection between them, so this story follows the personal links you shared instead of inventing a musical lineage.</p>';
    } else {
      story += '<p>This search did not surface a source snippet that clearly named both sides of a musical connection. The songs remain together here because you chose them; the app will not invent a musical history between them.</p>';
    }
  } else {
    story += '<h3>' + currentResearch.songs.length + ' songs, ' + clusterCount
      + ' connected group' + (clusterCount === 1 ? "" : "s") + ' in this search.</h3>'
      + '<p>The clearest search leads that surfaced are below. Each link opens the page behind that possible connection.</p>';
    story += connections.map(function (connection) {
      return '<p><b>' + escapeHtml(currentResearch.songs[connection.leftIndex]) + '</b> and <b>'
        + escapeHtml(currentResearch.songs[connection.rightIndex]) + '</b> appeared together in a result about '
        + escapeHtml(connection.kind.toLowerCase()) + '. ' + escapeHtml(connection.note) + ' '
        + '<a href="' + escapeHtml(connection.source.url) + '" target="_blank" rel="noopener noreferrer">'
        + 'Read “' + escapeHtml(connection.source.title) + '” ↗</a></p>';
    }).join("");
  }
  if (connections.length && memoryEntries.length) {
    story += '<div class="memory-story-notes"><h4>Your notes</h4>' + memoryEntries.map(function (entry) {
      return '<p><b>' + escapeHtml(entry.song) + ':</b> “' + escapeHtml(entry.note) + '”</p>';
    }).join("") + '</div>';
  }
  story += '<small>Automatically generated from public search results and your optional notes. Connection leads are suggestions, not verified conclusions.</small></article>';
  document.getElementById("dynamic-story").innerHTML = story;
}

function renderListen() {
  document.getElementById("dynamic-listen").innerHTML =
    '<div class="listen-panel-heading"><div><div class="eyebrow small-eyebrow">YOUR SONGS</div>'
    + '<h3>Listen through your list</h3><p>Each link opens YouTube search for the exact song and artist text you entered.</p></div></div>'
    + '<div class="listen-list">' + currentResearch.songs.map(function (song, index) {
      const href = "https://www.youtube.com/results?search_query=" + encodeURIComponent(song);
      return '<a class="listen-row" href="' + escapeHtml(href) + '" target="_blank" rel="noopener noreferrer">'
        + '<span class="track-no">' + String(index + 1).padStart(2, "0") + '</span>'
        + '<span class="track-art">♫</span><span class="track-info"><b>' + escapeHtml(song)
        + '</b><small>Search YouTube</small></span><span class="play-circle">▶</span></a>';
    }).join("") + '</div>';
}

function renderViews() {
  renderMap();
  renderStory();
  renderListen();
  renderSourceGroups();
}

function setResearchView(view) {
  document.querySelectorAll(".research-tab").forEach(function (tab) {
    const active = tab.dataset.view === view;
    tab.classList.toggle("active", active);
    tab.setAttribute("aria-selected", String(active));
  });
  ["map", "story", "listen", "sources"].forEach(function (name) {
    const panel = document.getElementById(name === "sources" ? "research-groups" : "dynamic-" + name);
    panel.hidden = name !== view;
  });
}
document.querySelectorAll(".research-tab").forEach(function (button) {
  button.addEventListener("click", function () { setResearchView(button.dataset.view); });
});

let appleMusic = null;
let appleTracks = [];
let appleSelected = new Map();
let appleSearchTimer = null;
let musicKitScriptPromise = null;
function appleStatus(message, error) {
  const status = document.getElementById('apple-picker-status');
  status.textContent = message || '';
  status.classList.toggle('is-error', Boolean(error));
}
function loadMusicKit() {
  if (window.MusicKit) return Promise.resolve();
  if (musicKitScriptPromise) return musicKitScriptPromise;
  musicKitScriptPromise = new Promise(function (resolve, reject) {
    const script = document.createElement('script');
    script.src = 'https://js-cdn.music.apple.com/musickit/v3/musickit.js';
    script.async = true;
    script.onload = resolve;
    script.onerror = function () { musicKitScriptPromise = null; reject(new Error('Apple Music sign-in could not load. Try again.')); };
    document.head.appendChild(script);
  });
  return musicKitScriptPromise;
}
function appleSongItems(response) {
  if (Array.isArray(response)) return response;
  if (response && Array.isArray(response.data)) return response.data;
  if (response && response.results && response.results.songs && Array.isArray(response.results.songs.data)) return response.results.songs.data;
  if (response && response.songs && Array.isArray(response.songs.data)) return response.songs.data;
  return [];
}
function appleTrackLabel(track) {
  const attrs = track.attributes || {};
  return { title: attrs.name || 'Untitled song', artist: attrs.artistName || 'Unknown artist' };
}
function renderAppleTracks() {
  const list = document.getElementById('apple-track-list');
  const selected = appleSelected.size;
  document.getElementById('apple-selected-count').textContent = selected + ' selected · choose 3–5';
  document.getElementById('use-apple-songs').disabled = selected < 3 || selected > 5;
  if (!appleTracks.length) { list.innerHTML = '<p class="apple-empty">No songs found. Try another search.</p>'; return; }
  list.innerHTML = appleTracks.map(function (track) {
    const details = appleTrackLabel(track);
    const title = '<b>' + escapeHtml(details.title) + '</b><small>' + escapeHtml(details.artist) + '</small>';
    return '<label class="apple-track-row"><input type="checkbox" data-apple-track="' + escapeHtml(track.id) + '"' + (appleSelected.has(track.id) ? ' checked' : '') + '><span>' + title + '</span></label>';
  }).join('');
}
async function loadAppleLibrary(query) {
  if (!appleMusic) return;
  appleStatus(query ? 'Searching your library…' : 'Loading your library…');
  try {
    const response = query
      ? await appleMusic.api.library.search(query, { types: 'library-songs', limit: 25 })
      : await appleMusic.api.library.songs({ limit: 50, offset: 0 });
    appleTracks = appleSongItems(response).filter(function (track) { return track && track.id && track.attributes; });
    appleStatus(query ? (appleTracks.length ? 'Select up to five songs from these matches.' : 'No matches. Try another title or artist.') : 'Showing up to 50 songs. Search to find other tracks in your library.');
    renderAppleTracks();
  } catch (error) { appleStatus('Couldn’t load your library. ' + (error.message || 'Try again.'), true); }
}
async function connectAppleMusic() {
  const button = document.getElementById('connect-apple-music');
  document.getElementById('apple-picker').hidden = false;
  button.disabled = true;
  button.textContent = 'Connecting…';
  appleStatus('Preparing Apple Music connection…');
  try {
    const response = await fetch('/api/apple-music/developer-token', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    const data = await response.json().catch(function () { return {}; });
    if (!response.ok) throw new Error(data.error || 'Apple Music connection could not be prepared.');
    await loadMusicKit();
    if (!appleMusic) {
      await window.MusicKit.configure({ developerToken: data.developerToken, app: { name: 'My Music DNA', build: '1.0' } });
      appleMusic = window.MusicKit.getInstance();
    }
    await appleMusic.authorize();
    button.textContent = 'Apple Music connected';
    await loadAppleLibrary('');
  } catch (error) { button.textContent = 'Connect Apple Music'; appleStatus(error.message || 'Apple Music connection failed.', true); }
  finally { button.disabled = false; }
}
let importedPlaylist = null;
let playlistSelected = new Set();

function parsePlaylistTsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') { field += '"'; index += 1; }
      else if (character === '"') quoted = false;
      else field += character;
    } else if (character === '"' && field.length === 0) quoted = true;
    else if (character === "\t") { row.push(field); field = ""; }
    else if (character === "\n" || character === "\r") {
      row.push(field); rows.push(row); row = []; field = "";
      if (character === "\r" && text[index + 1] === "\n") index += 1;
    }
    else if (character !== "\r") field += character;
  }
  if (field.length || row.length) { row.push(field); rows.push(row); }
  if (!rows.length) return [];
  const headers = rows.shift().map(function (value) { return normalized(value).replace(/\s+/g, " "); });
  const findColumn = function (names) { return headers.findIndex(function (value) { return names.indexOf(value) !== -1; }); };
  const titleColumn = findColumn(["name", "song", "track name"]);
  const artistColumn = findColumn(["artist", "artists"]);
  const composerColumn = findColumn(["composer", "songwriter", "writer"]);
  const producerColumn = findColumn(["producer"]);
  const albumColumn = findColumn(["album"]);
  const genreColumn = findColumn(["genre"]);
  const yearColumn = findColumn(["year", "release year"]);
  if (titleColumn < 0 || artistColumn < 0) throw new Error("The text export needs Name and Artist columns.");
  return rows.map(function (values) {
    return {
      title: String(values[titleColumn] || "").trim(),
      artist: String(values[artistColumn] || "").trim(),
      composer: composerColumn < 0 ? "" : String(values[composerColumn] || "").trim(),
      producer: producerColumn < 0 ? "" : String(values[producerColumn] || "").trim(),
      album: albumColumn < 0 ? "" : String(values[albumColumn] || "").trim(),
      genre: genreColumn < 0 ? "" : String(values[genreColumn] || "").trim(),
      year: yearColumn < 0 ? "" : String(values[yearColumn] || "").trim(),
    };
  }).filter(function (track) { return track.title && track.artist; });
}

function parseApplePlistValue(element) {
  const tag = element.tagName.toLowerCase();
  if (tag === "dict") {
    const result = {};
    const children = Array.from(element.children);
    for (let index = 0; index + 1 < children.length; index += 2) {
      if (children[index].tagName.toLowerCase() === "key") result[children[index].textContent] = parseApplePlistValue(children[index + 1]);
    }
    return result;
  }
  if (tag === "array") return Array.from(element.children).map(parseApplePlistValue);
  if (tag === "true") return true;
  if (tag === "false") return false;
  return element.textContent || "";
}

function parseApplePlist(text) {
  const documentXml = new DOMParser().parseFromString(text, "application/xml");
  if (documentXml.querySelector("parsererror")) throw new Error("This XML export could not be read.");
  const plist = documentXml.querySelector("plist");
  if (!plist || !plist.firstElementChild) throw new Error("This doesn’t look like an Apple Music playlist XML file.");
  const data = parseApplePlistValue(plist.firstElementChild);
  const trackMap = data.Tracks || {};
  const playlists = Array.isArray(data.Playlists) ? data.Playlists : [];
  const custom = playlists.filter(function (playlist) {
    return !playlist.Master && !playlist["All Items"] && !playlist["Distinguished Kind"]
      && Array.isArray(playlist["Playlist Items"]) && playlist["Playlist Items"].length;
  });
  const chosen = custom[0];
  const items = chosen ? chosen["Playlist Items"] : [];
  const orderedTracks = items.map(function (item) { return trackMap[String(item["Track ID"])]; }).filter(Boolean);
  const sourceTracks = orderedTracks.length ? orderedTracks : Object.keys(trackMap).map(function (id) { return trackMap[id]; });
  return {
    name: chosen && chosen.Name || "",
    songs: sourceTracks.map(function (track) {
      return {
        title: String(track.Name || "").trim(),
        artist: String(track.Artist || "").trim(),
        composer: String(track.Composer || track.Writer || "").trim(),
        producer: String(track.Producer || "").trim(),
        album: String(track.Album || "").trim(),
        genre: String(track.Genre || "").trim(),
        year: String(track.Year || "").trim(),
      };
    }).filter(function (track) { return track.title && track.artist; }),
  };
}

async function readPlaylistFile(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let text;
  if (bytes[0] === 0xff && bytes[1] === 0xfe) text = new TextDecoder("utf-16le").decode(bytes);
  else if (bytes[0] === 0xfe && bytes[1] === 0xff) text = new TextDecoder("utf-16be").decode(bytes);
  else text = new TextDecoder("utf-8").decode(bytes);
  text = text.replace(/^\uFEFF/, "");
  if (file.name.toLowerCase().endsWith(".xml") || /^\s*<\?xml|^\s*<plist/i.test(text)) return parseApplePlist(text);
  return { name: "", songs: parsePlaylistTsv(text) };
}

function sharedMetadataConnections(songs) {
  const edges = [];
  const fields = [
    ["artist", "Shared artist"],
    ["composer", "Shared composer"],
    ["producer", "Shared producer"],
    ["album", "Shared album"],
  ];
  fields.forEach(function (field) {
    const groups = new Map();
    songs.forEach(function (song, index) {
      const value = String(song[field[0]] || "").trim();
      const key = normalized(value);
      if (!key) return;
      const group = groups.get(key) || { value: value, indices: [] };
      group.indices.push(index);
      groups.set(key, group);
    });
    groups.forEach(function (group) {
      for (let left = 0; left < group.indices.length; left += 1) {
        for (let right = left + 1; right < group.indices.length; right += 1) {
          edges.push({
            type: "metadata",
            leftIndex: group.indices[left],
            rightIndex: group.indices[right],
            kind: field[1],
            value: group.value,
          });
        }
      }
    });
  });
  return edges;
}

function playlistResearchOrder(songs, edges) {
  const scores = songs.map(function () { return 0; });
  edges.forEach(function (edge) {
    const weight = edge.kind === "Shared artist" ? 3 : edge.kind === "Shared composer" ? 2 : 1;
    scores[edge.leftIndex] += weight;
    scores[edge.rightIndex] += weight;
  });
  return songs.map(function (_, index) { return index; }).sort(function (left, right) {
    return scores[right] - scores[left] || left - right;
  });
}

function playlistRelationshipKind(text) {
  return /influenc|inspir/.test(String(text || "").toLowerCase())
    ? "Influence / inspiration" : "";
}

function sourceMentionsTrack(text, song) {
  const haystack = " " + normalized(text) + " ";
  const title = normalized(song.title);
  const artist = normalized(song.artist);
  return title.length > 2 && artist.length > 2
    && haystack.includes(" " + title + " ")
    && haystack.includes(" " + artist + " ");
}

function inferInfluenceDirection(text, firstIndex, secondIndex, songs) {
  const haystack = " " + normalized(text) + " ";
  const firstTitle = normalized(songs[firstIndex].title);
  const secondTitle = normalized(songs[secondIndex].title);
  const firstAt = haystack.indexOf(" " + firstTitle + " ");
  const secondAt = haystack.indexOf(" " + secondTitle + " ");
  if (firstAt < 0 || secondAt < 0 || firstAt === secondAt) return null;
  const firstEnd = firstAt + firstTitle.length + 2;
  const secondEnd = secondAt + secondTitle.length + 2;
  const forwardOrder = firstAt < secondAt;
  const between = forwardOrder
    ? haystack.slice(firstEnd, secondAt)
    : haystack.slice(secondEnd, firstAt);
  if (/influenced by|inspired by|inspiration from|influence from/.test(between)) {
    return forwardOrder ? { fromIndex: secondIndex, toIndex: firstIndex } : { fromIndex: firstIndex, toIndex: secondIndex };
  }
  if (/influenced|inspired|influence on|influence/.test(between)) {
    return forwardOrder ? { fromIndex: firstIndex, toIndex: secondIndex } : { fromIndex: secondIndex, toIndex: firstIndex };
  }
  return null;
}

function playlistSourcedConnections(groups, songs) {
  const edges = [];
  (groups || []).forEach(function (group) {
    const firstIndex = Number(group.songIndex);
    const first = songs[firstIndex];
    if (!first) return;
    (group.results || []).forEach(function (source) {
      const searchable = [source.title, source.description].join(" ");
      const kind = playlistRelationshipKind(searchable);
      if (!kind || !sourceMentionsTrack(searchable, first)) return;
      let sourceUrl = "";
      try {
        const parsed = new URL(source.url);
        if (parsed.protocol === "https:" || parsed.protocol === "http:") sourceUrl = parsed.href;
      } catch {}
      if (!sourceUrl) return;
      songs.forEach(function (second, secondIndex) {
        if (secondIndex === firstIndex || !sourceMentionsTrack(searchable, second)) return;
        const pair = [firstIndex, secondIndex].sort(function (a, b) { return a - b; });
        const direction = inferInfluenceDirection(searchable, firstIndex, secondIndex, songs);
        edges.push({
          type: "influence",
          leftIndex: pair[0],
          rightIndex: pair[1],
          fromIndex: direction && direction.fromIndex,
          toIndex: direction && direction.toIndex,
          directionKnown: Boolean(direction),
          kind: kind,
          note: source.description || source.title,
          source: { title: source.title || source.url, url: sourceUrl, domain: source.domain || "" },
        });
      });
    });
  });
  const unique = new Map();
  edges.forEach(function (edge) {
    const key = edge.leftIndex + ":" + edge.rightIndex + ":" + edge.source.url;
    if (!unique.has(key) || (!unique.get(key).directionKnown && edge.directionKnown)) unique.set(key, edge);
  });
  return Array.from(unique.values());
}

function playlistConnectionComponents(songs, edges) {
  const parents = songs.map(function (_, index) { return index; });
  function find(index) {
    if (parents[index] !== index) parents[index] = find(parents[index]);
    return parents[index];
  }
  edges.forEach(function (edge) {
    const left = find(edge.leftIndex);
    const right = find(edge.rightIndex);
    if (left !== right) parents[left] = right;
  });
  const groups = new Map();
  edges.forEach(function (edge) {
    const root = find(edge.leftIndex);
    const group = groups.get(root) || { indices: new Set(), edges: [] };
    group.indices.add(edge.leftIndex);
    group.indices.add(edge.rightIndex);
    group.edges.push(edge);
    groups.set(root, group);
  });
  const connected = new Set();
  const components = Array.from(groups.values()).map(function (group) {
    group.indices.forEach(function (index) { connected.add(index); });
    return group;
  }).sort(function (a, b) { return b.indices.size - a.indices.size; });
  return { components: components, isolated: songs.map(function (_, index) { return index; }).filter(function (index) { return !connected.has(index); }) };
}

function renderPlaylistConnections() {
  if (!importedPlaylist) return;
  const songs = importedPlaylist.songs;
  const edges = importedPlaylist.sourcedConnections;
  const graph = playlistConnectionComponents(songs, edges);
  const influenceCount = importedPlaylist.sourceClaimCount || 0;
  const searchButton = document.getElementById("research-playlist-connections");
  searchButton.disabled = importedPlaylist.isResearching || Boolean(importedPlaylist.researchComplete);
  searchButton.textContent = importedPlaylist.isResearching
    ? "Searching influence sources…"
    : importedPlaylist.researchComplete
      ? "Influence search complete"
      : "Search influence sources";
  const artistCount = importedPlaylist.uniqueArtistCount || new Set(songs.map(function (song) { return normalized(song.artist); }).filter(Boolean)).size;
  const parallelCount = importedPlaylist.parallelSearchCount || 0;
  const failureCount = importedPlaylist.failedSearchCount || 0;
  document.getElementById("playlist-connection-status").textContent = importedPlaylist.isResearching
    ? "Checking Common Chord saved influence findings, then searching " + artistCount + " artists with Exa, Tavily and five capped Parallel Fast requests. No new Common Chord research, free-source lookup or Brave search is started."
    : importedPlaylist.lastSearchError
      ? importedPlaylist.lastSearchError
      : importedPlaylist.researchComplete
        ? "Common Chord saved findings · Exa · Tavily · Parallel (" + parallelCount + " requests) · " + influenceCount + " influence links · " + failureCount + " failed · 0 Brave searches."
        : "Search Common Chord saved findings and " + artistCount + " unique artists across " + songs.length + " songs with Exa, Tavily and five capped Parallel Fast requests. Common Chord lookup is read-only; provider searches may incur charges. No free-source or Brave searches.";
  const componentHtml = graph.components.map(function (component, index) {
    const indices = Array.from(component.indices).sort(function (a, b) { return a - b; });
    const edgeHtml = component.edges.map(function (edge) {
      const fromIndex = edge.directionKnown ? edge.fromIndex : edge.leftIndex;
      const toIndex = edge.directionKnown ? edge.toIndex : edge.rightIndex;
      const from = songs[fromIndex];
      const to = songs[toIndex];
      const marker = edge.directionKnown ? "→" : "↔";
      const directionLabel = edge.directionKnown ? "Artist influence" : "Direction unclear";
      const endpoints = '<div class="playlist-edge-endpoints"><span class="playlist-edge-node"><b>' + escapeHtml(from.title) + '</b><small>' + escapeHtml(from.artist) + (from.year ? " · " + escapeHtml(from.year) : "") + '</small></span><span class="playlist-edge-link"><i></i><b>' + escapeHtml(marker + " " + directionLabel) + '</b><i></i></span><span class="playlist-edge-node"><b>' + escapeHtml(to.title) + '</b><small>' + escapeHtml(to.artist) + (to.year ? " · " + escapeHtml(to.year) : "") + '</small></span></div>';
      const artistNote = edge.influencerArtist && edge.subjectArtist
        ? '<p class="playlist-edge-note"><b>' + escapeHtml(edge.influencerArtist) + '</b> is listed as influencing <b>' + escapeHtml(edge.subjectArtist) + '</b>. This is an artist-level connection; the songs shown represent those artists.</p>'
        : '<p class="playlist-edge-note">' + escapeHtml(edge.note || "") + '</p>';
      const sourceLinks = '<a class="playlist-edge-source" href="' + escapeHtml(edge.source.url) + '" target="_blank" rel="noopener noreferrer">Source: ' + escapeHtml(edge.source.title) + ' ↗</a>'
        + (edge.source.wikidataURL ? '<a class="playlist-edge-source" href="' + escapeHtml(edge.source.wikidataURL) + '" target="_blank" rel="noopener noreferrer">Wikidata claim ↗</a>' : "")
        + (edge.source.influencerMusicBrainzURL ? '<a class="playlist-edge-source" href="' + escapeHtml(edge.source.influencerMusicBrainzURL) + '" target="_blank" rel="noopener noreferrer">Influencing artist · MusicBrainz ↗</a>' : "")
        + (edge.source.subjectMusicBrainzURL ? '<a class="playlist-edge-source" href="' + escapeHtml(edge.source.subjectMusicBrainzURL) + '" target="_blank" rel="noopener noreferrer">Influenced artist · MusicBrainz ↗</a>' : "");
      const evidenceDetail = edge.note && edge.influencerArtist
        ? '<details class="playlist-edge-evidence"><summary>What the source says</summary><p>“' + escapeHtml(edge.note) + '”</p><small>Artist-level source lead; the displayed recordings represent those artists.</small></details>'
        : "";
      const evidence = artistNote + evidenceDetail + sourceLinks + '<small class="playlist-edge-domain">' + escapeHtml(edge.source.domain || "") + '</small>';
      return '<article class="playlist-connection-edge">' + endpoints + '<div class="playlist-edge-evidence-content">' + evidence + '</div></article>';
    }).join("");
    return '<section class="playlist-connection-component"><div class="playlist-connection-component-title"><span class="eyebrow small-eyebrow">ARTIST INFLUENCE LEAD ' + String(index + 1).padStart(2, "0") + '</span><b>' + indices.length + ' songs</b></div><div class="playlist-connection-nodes">' + indices.map(function (songIndex) { return '<span class="playlist-connection-node">' + escapeHtml(songs[songIndex].title) + '<small>' + escapeHtml(songs[songIndex].artist) + (songs[songIndex].year ? " · " + escapeHtml(songs[songIndex].year) : "") + '</small></span>'; }).join("") + '</div><div class="playlist-connection-edges">' + edgeHtml + '</div></section>';
  }).join("");
  const isolatedHtml = graph.isolated.length
    ? '<details class="playlist-unconnected"><summary>' + graph.isolated.length + ' songs without a sourced influence link</summary><div>' + graph.isolated.map(function (index) { return '<span>' + escapeHtml(songs[index].title) + ' <small>· ' + escapeHtml(songs[index].artist) + (songs[index].year ? " · " + escapeHtml(songs[index].year) : "") + '</small></span>'; }).join("") + '</div></details>'
    : '<p class="playlist-all-connected">Every imported song currently appears in a sourced influence link.</p>';
  const metadataEdges = importedPlaylist.metadataConnections.map(function (edge) {
    return '<li><b>' + escapeHtml(songs[edge.leftIndex].title) + '</b> ↔ <b>' + escapeHtml(songs[edge.rightIndex].title) + '</b><small>' + escapeHtml(edge.kind) + ': ' + escapeHtml(edge.value) + ' · ' + escapeHtml(songs[edge.leftIndex].year || "year unavailable") + " ↔ " + escapeHtml(songs[edge.rightIndex].year || "year unavailable") + ' · ' + escapeHtml(importedPlaylist.fileName) + '</small></li>';
  }).join("");
  const metadataContext = metadataEdges
    ? '<details class="playlist-metadata-context"><summary>Shared metadata context · ' + importedPlaylist.metadataConnections.length + ' pairs (not influence evidence)</summary><ul>' + metadataEdges + '</ul></details>'
    : "";
  document.getElementById("playlist-connection-map").innerHTML =
    (componentHtml || '<div class="playlist-no-connections"><b>No influence source leads found yet.</b><p>Common Chord returns saved human-reviewed influence links. Exa, Tavily and Parallel Search look for additional source leads. A web lead appears only when its excerpt names both artists and describes influence or inspiration. A missing result does not mean no connection exists.</p></div>')
    + '<div class="playlist-connection-legend"><span><i class="legend-source"></i> Sourced influence evidence · song nodes represent tracks by the named artists.</span></div>'
    + (importedPlaylist.researchComplete && !influenceCount ? '<p class="playlist-method-note">No returned source clearly connected two playlist artists with influence or inspiration wording. This does not prove that no influence exists; search coverage is limited.</p>' : "")
    + isolatedHtml + metadataContext;
}

function playlistParallelConnections(data, songs) {
  const artists = Array.from(new Map(songs.map(function (song, index) {
    const name = String(song.artist || "").trim();
    return [normalized(name), { name: name, index: index }];
  }).filter(function (entry) { return entry[0] && entry[1].name.length > 2; }).map(function (entry) { return [entry[0], entry[1]]; })).values());
  const edgesByPair = new Map();
  (data.groups || []).forEach(function (group) {
    (group.results || []).forEach(function (source) {
      if (!source.url) return;
      const segments = [source.title].concat(String(source.description || "").split(/[\r\n]+/))
        .filter(Boolean)
        .flatMap(function (segment) { return segment.split(/(?<=[.!?])\s+/).filter(Boolean); });
      for (let left = 0; left < artists.length; left += 1) {
        for (let right = left + 1; right < artists.length; right += 1) {
          const a = artists[left], b = artists[right];
          const supportingText = segments.find(function (segment) {
            return mentions(segment, a.name) && mentions(segment, b.name)
              && /influenc|inspir/i.test(segment)
              && !/not\s+(?:been\s+)?influenc|did\s+not\s+influenc|never\s+influenc/i.test(segment);
          });
          if (!supportingText) continue;
          const key = [normalized(a.name), normalized(b.name)].sort().join("|");
          const directness = source.commonChord ? 3 : (/primary influence|key influence|strong influence|influenced by|inspired by/i.test(supportingText) ? 2 : 1);
          const existing = edgesByPair.get(key);
          if (existing && existing.directness >= directness) continue;
          const ccFrom = source.commonChord && source.influencerArtist
            ? artists.find(function (artist) { return normalized(artist.name) === normalized(source.influencerArtist); }) : null;
          const ccTo = source.commonChord && source.subjectArtist
            ? artists.find(function (artist) { return normalized(artist.name) === normalized(source.subjectArtist); }) : null;
          edgesByPair.set(key, {
            leftIndex: a.index,
            rightIndex: b.index,
            fromIndex: ccFrom ? ccFrom.index : a.index,
            toIndex: ccTo ? ccTo.index : b.index,
            directionKnown: Boolean(ccFrom && ccTo),
            influencerArtist: ccFrom && ccFrom.name,
            subjectArtist: ccTo && ccTo.name,
            kind: source.commonChord ? "Common Chord reviewed influence" : "Influence source lead",
            note: supportingText,
            directness: directness,
            source: { title: source.title || source.domain || "Search result", url: source.url, domain: source.domain || "", commonChord: Boolean(source.commonChord) },
          });
        }
      }
    });
  });
  return Array.from(edgesByPair.values());
}

async function researchPlaylistInfluences() {
  if (!importedPlaylist || importedPlaylist.isResearching || importedPlaylist.researchComplete) return;
  const uniqueArtists = Array.from(new Map(importedPlaylist.songs.map(function (song) {
    const artist = String(song.artist || "").trim();
    return [normalized(artist), artist];
  }).filter(function (entry) { return entry[0]; }).map(function (entry) { return [entry[0], entry[1]]; })).values());
  if (!uniqueArtists.length) return;
  importedPlaylist.isResearching = true;
  importedPlaylist.lastSearchError = "";
  importedPlaylist.uniqueArtistCount = uniqueArtists.length;
  renderPlaylistConnections();
  try {
    const response = await fetch("/api/parallel-influences", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ artists: uniqueArtists, songs: importedPlaylist.songs.map(function (song) { return { title: String(song.title || "").trim(), artist: String(song.artist || "").trim() }; }) })
    });
    const data = await response.json().catch(function () { return {}; });
    if (!response.ok) throw new Error(data.error || "Search failed (" + response.status + ").");
    importedPlaylist.parallelSearchCount = data.searchCount || 0;
    importedPlaylist.providerCounts = data.providerCounts || {};
    importedPlaylist.failedSearchCount = data.failedSearchCount || 0;
    importedPlaylist.sourceResultCount = data.resultCount || 0;
    importedPlaylist.sourcedConnections = playlistParallelConnections(data, importedPlaylist.songs);
    importedPlaylist.sourceClaimCount = importedPlaylist.sourcedConnections.length;
    importedPlaylist.researchComplete = true;
    renderPlaylistConnections();
    renderPlaylistMap();
  } catch (error) {
    importedPlaylist.lastSearchError = error.message || "Influence search could not be completed.";
  } finally {
    importedPlaylist.isResearching = false;
    renderPlaylistConnections();
  }
}

function playlistStats(songs) {
  const genres = new Map();
  const decades = new Map();
  const artists = new Map();
  const years = [];
  songs.forEach(function (song) {
    const genre = song.genre || "Unlabeled";
    genres.set(genre, (genres.get(genre) || 0) + 1);
    const artistKey = song.artist;
    const artistEntry = artists.get(artistKey) || { count: 0, tracks: [] };
    artistEntry.count += 1;
    artistEntry.tracks.push(song.title);
    artists.set(artistKey, artistEntry);
    const year = Number(song.year);
    if (Number.isFinite(year) && year >= 1900 && year <= new Date().getFullYear()) {
      years.push(year);
      const decade = Math.floor(year / 10) * 10;
      decades.set(decade, (decades.get(decade) || 0) + 1);
    }
  });
  const sortCounts = function (map) {
    return Array.from(map.entries()).sort(function (left, right) { return right[1] - left[1] || String(left[0]).localeCompare(String(right[0])); });
  };
  return {
    genres: sortCounts(genres),
    decades: sortCounts(decades),
    artists: Array.from(artists.entries()).map(function (entry) { return { artist: entry[0], count: entry[1].count, tracks: entry[1].tracks }; })
      .filter(function (entry) { return entry.count > 1; }).sort(function (left, right) { return right.count - left.count || left.artist.localeCompare(right.artist); }),
    years: years,
  };
}


function parseAudioFeatureCsv(text) {
  const records = [];
  let row = [], field = "", quoted = false;
  const source = String(text || "").replace(/^\uFEFF/, "");
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (quoted) {
      if (char === '"' && source[index + 1] === '"') { field += '"'; index += 1; }
      else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"' && field === "") quoted = true;
    else if (char === ",") { row.push(field); field = ""; }
    else if (char === "\r" || char === "\n") {
      if (char === "\r" && source[index + 1] === "\n") index += 1;
      row.push(field);
      if (row.some(function (cell) { return cell.trim() !== ""; })) records.push(row);
      row = []; field = "";
    } else field += char;
  }
  row.push(field);
  if (row.some(function (cell) { return cell.trim() !== ""; })) records.push(row);
  if (records.length < 2) throw new Error("The CSV needs a header row and at least one song row.");
  const headers = records.shift().map(function (name) { return String(name).toLowerCase().replace(/[^a-z0-9]/g, ""); });
  const findColumn = function (names) { return headers.findIndex(function (name) { return names.indexOf(name) >= 0; }); };
  const titleIndex = findColumn(["title", "track", "trackname", "song"]);
  const artistIndex = findColumn(["artist", "artistname", "performer"]);
  const bpmIndex = findColumn(["bpm", "tempo"]);
  const energyIndex = findColumn(["energy", "energylevel", "intensity"]);
  if ([titleIndex, artistIndex, bpmIndex, energyIndex].some(function (index) { return index < 0; })) {
    throw new Error("CSV headers must include title, artist, bpm, and energy.");
  }
  return records.map(function (cells) {
    return {
      title: String(cells[titleIndex] || "").trim(),
      artist: String(cells[artistIndex] || "").trim(),
      bpm: Number(String(cells[bpmIndex] || "").trim()),
      energy: Number(String(cells[energyIndex] || "").trim()),
    };
  }).filter(function (entry) { return entry.title && entry.artist && Number.isFinite(entry.bpm) && Number.isFinite(entry.energy); });
}

function csvEscape(value) {
  return '"' + String(value == null ? "" : value).replace(/"/g, '""') + '"';
}

function downloadAudioFeatureTemplate() {
  if (!importedPlaylist) return;
  const lines = [["title", "artist", "bpm", "energy"].map(csvEscape).join(",")];
  importedPlaylist.songs.forEach(function (song) {
    lines.push([song.title, song.artist, "", ""].map(csvEscape).join(","));
  });
  const blob = new Blob([lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = (importedPlaylist.name || "playlist").replace(/[^a-z0-9-_]+/gi, "-") + "-audio-features.csv";
  link.click();
  URL.revokeObjectURL(url);
}

async function importAudioFeatureCsv(file) {
  if (!importedPlaylist || !file) return;
  try {
    const rows = parseAudioFeatureCsv(await file.text());
    if (!rows.length) throw new Error("The CSV needs at least one complete song row.");
    if (rows.some(function (entry) { return entry.bpm < 30 || entry.bpm > 300 || entry.energy < 0 || entry.energy > 100; })) {
      throw new Error("Use BPM from 30–300 and energy on a 0–100 scale (or choose 0–1 / 0–10 below).");
    }
    const scaleControl = document.getElementById("playlist-energy-scale");
    const chosenScale = scaleControl ? scaleControl.value : "auto";
    const maximum = Math.max.apply(null, rows.map(function (entry) { return entry.energy; }));
    const divisor = chosenScale === "auto" ? (maximum <= 1 ? 1 : maximum <= 10 ? 10 : 100) : Number(chosenScale);
    if (!Number.isFinite(divisor) || divisor <= 0 || maximum > divisor) {
      throw new Error("The energy values exceed the selected scale. Choose the matching scale and import again.");
    }
    const queues = new Map();
    importedPlaylist.songs.forEach(function (song, index) {
      const key = normalized(song.title) + "|" + normalized(song.artist);
      const queue = queues.get(key) || [];
      queue.push(index);
      queues.set(key, queue);
    });
    const matches = [];
    let unmatched = 0;
    rows.forEach(function (entry) {
      const queue = queues.get(normalized(entry.title) + "|" + normalized(entry.artist));
      if (!queue || !queue.length) { unmatched += 1; return; }
      matches.push({ songIndex: queue.shift(), bpm: entry.bpm, energy: entry.energy / divisor * 100 });
    });
    if (!matches.length) throw new Error("No CSV rows matched this playlist. Use the downloaded template so titles and artists match.");
    importedPlaylist.audioFeatures = matches;
    importedPlaylist.audioFeatureSource = file.name;
    importedPlaylist.audioFeatureScale = chosenScale;
    importedPlaylist.audioFeatureUnmatched = unmatched;
    renderPlaylistAudioMap();
    renderPlaylistMap();
    showToast("Matched audio features for " + matches.length + " of " + importedPlaylist.songs.length + " songs.");
  } catch (error) {
    showToast(error.message || "Could not read the audio feature CSV.");
  }
}

function renderPlaylistAudioMap() {
  if (!importedPlaylist) return;
  const panel = document.getElementById("playlist-audio");
  if (!panel) return;
  const songs = importedPlaylist.songs;
  const features = importedPlaylist.audioFeatures || [];
  const genres = Array.from(new Set(songs.map(function (song) { return song.genre || "Unlabeled"; }))).sort();
  const palette = ["#58dfb1", "#a998ff", "#ffc27b", "#66bce8", "#ff8fa6", "#c7df72", "#e29bed", "#75d5d0", "#f19c69", "#a7c3f2", "#e8d46f", "#87c991"];
  const colors = new Map(genres.map(function (genre, index) { return [genre, palette[index % palette.length]]; }));
  const artistCounts = new Map();
  songs.forEach(function (song) {
    const key = normalized(song.artist);
    artistCounts.set(key, (artistCounts.get(key) || 0) + 1);
  });
  const energyScale = importedPlaylist.audioFeatureScale || "auto";
  const options = [["auto", "Auto detect (0–1, 0–10, or 0–100)"], ["1", "0–1"], ["10", "0–10"], ["100", "0–100"]]
    .map(function (entry) { return '<option value="' + entry[0] + '"' + (energyScale === entry[0] ? " selected" : "") + ">" + entry[1] + "</option>"; }).join("");
  const toolbar = '<div class="audio-map-toolbar"><div><span class="eyebrow small-eyebrow">AUDIO FEATURES</span><h3>Tempo × energy</h3><p>Bubble area scales with how often that artist appears; dashed rings group repeat artists. Color shows the export’s genre label.</p></div><div class="audio-map-actions"><label class="audio-scale-control">Energy scale<select id="playlist-energy-scale">' + options + '</select></label><button id="download-audio-template" class="secondary-button" type="button">Download CSV template</button><button id="import-audio-features" class="primary-button" type="button">Import BPM + energy CSV</button><input id="audio-feature-file-input" type="file" accept=".csv,text/csv" hidden></div></div>';
  const status = features.length
    ? '<p class="audio-map-status">Matched ' + features.length + ' of ' + songs.length + ' tracks · ' + (importedPlaylist.audioFeatureUnmatched || 0) + ' CSV rows unmatched · Energy normalized to 0–100 for display from ' + escapeHtml(importedPlaylist.audioFeatureSource || "CSV") + '.</p>'
    : '<p class="audio-map-status">The Apple Music export has no BPM or energy values. Download the template, add measured values from one consistent source, and import it here. Matching happens locally; the CSV and audio stay in this browser.</p>';
  const width = 900, height = 500, left = 74, right = 30, top = 24, bottom = 66;
  const innerWidth = width - left - right, innerHeight = height - top - bottom;
  const bpmValues = features.map(function (feature) { return feature.bpm; });
  const minBpm = bpmValues.length ? Math.min(40, Math.floor(Math.min.apply(null, bpmValues) / 10) * 10) : 40;
  const maxBpm = bpmValues.length ? Math.max(220, Math.ceil(Math.max.apply(null, bpmValues) / 10) * 10) : 220;
  const x = function (bpm) { return left + (bpm - minBpm) / (maxBpm - minBpm) * innerWidth; };
  const y = function (energy) { return top + (100 - energy) / 100 * innerHeight; };
  const featureGroupsByArtist = new Map();
  features.forEach(function (feature) {
    const song = songs[feature.songIndex];
    if (!song) return;
    const key = normalized(song.artist);
    const group = featureGroupsByArtist.get(key) || { artist: song.artist, points: [] };
    group.points.push({ x: x(feature.bpm), y: y(feature.energy) });
    featureGroupsByArtist.set(key, group);
  });
  const artistOrbits = Array.from(featureGroupsByArtist.values()).filter(function (group) {
    return group.points.length > 1;
  }).map(function (group) {
    const centerX = group.points.reduce(function (sum, point) { return sum + point.x; }, 0) / group.points.length;
    const centerY = group.points.reduce(function (sum, point) { return sum + point.y; }, 0) / group.points.length;
    const radiusX = Math.min(88, Math.max(15, Math.max.apply(null, group.points.map(function (point) { return Math.abs(point.x - centerX); })) + 13));
    const radiusY = Math.min(62, Math.max(15, Math.max.apply(null, group.points.map(function (point) { return Math.abs(point.y - centerY); })) + 13));
    return '<g aria-hidden="true"><ellipse class="audio-artist-orbit" cx="' + centerX + '" cy="' + centerY + '" rx="' + radiusX + '" ry="' + radiusY + '"><title>' + escapeHtml(group.artist + " · " + group.points.length + " measured tracks") + '</title></ellipse><text class="audio-artist-label" x="' + centerX + '" y="' + (centerY - radiusY - 4) + '" text-anchor="middle">' + escapeHtml(group.artist.length > 22 ? group.artist.slice(0, 19) + "…" : group.artist) + '</text></g>';
  }).join("");
  const yTicks = [0, 25, 50, 75, 100].map(function (value) {
    const cy = y(value);
    return '<g><line class="audio-grid-line" x1="' + left + '" y1="' + cy + '" x2="' + (width - right) + '" y2="' + cy + '"></line><text class="audio-tick" x="' + (left - 12) + '" y="' + (cy + 4) + '" text-anchor="end">' + value + '</text></g>';
  }).join("");
  const xStep = Math.ceil((maxBpm - minBpm) / 5 / 10) * 10;
  const xTicks = [];
  for (let value = Math.ceil(minBpm / xStep) * xStep; value <= maxBpm; value += xStep) {
    const cx = x(value);
    xTicks.push('<g><line class="audio-grid-line" x1="' + cx + '" y1="' + top + '" x2="' + cx + '" y2="' + (height - bottom) + '"></line><text class="audio-tick" x="' + cx + '" y="' + (height - bottom + 24) + '" text-anchor="middle">' + value + "</text></g>");
  }
  const bubbles = features.slice().sort(function (leftFeature, rightFeature) {
    const leftSong = songs[leftFeature.songIndex], rightSong = songs[rightFeature.songIndex];
    return (artistCounts.get(normalized(rightSong.artist)) || 1) - (artistCounts.get(normalized(leftSong.artist)) || 1);
  }).map(function (feature) {
    const song = songs[feature.songIndex], genre = song.genre || "Unlabeled";
    const radius = 4.8 * Math.sqrt(artistCounts.get(normalized(song.artist)) || 1);
    const label = song.title + " — " + song.artist + " · " + Math.round(feature.bpm) + " BPM · energy " + Math.round(feature.energy) + "/100 · " + genre;
    return '<g class="audio-bubble" tabindex="0" role="img" aria-label="' + escapeHtml(label) + '"><circle cx="' + x(feature.bpm) + '" cy="' + y(feature.energy) + '" r="' + radius + '" fill="' + colors.get(genre) + '"><title>' + escapeHtml(label) + '</title></circle></g>';
  }).join("");
  const svg = '<div class="audio-chart-wrap"><svg class="audio-chart-svg" viewBox="0 0 ' + width + " " + height + '" role="img" aria-label="Playlist songs by tempo and energy">' + yTicks + xTicks.join("") + artistOrbits + '<line class="audio-axis" x1="' + left + '" y1="' + top + '" x2="' + left + '" y2="' + (height - bottom) + '"></line><line class="audio-axis" x1="' + left + '" y1="' + (height - bottom) + '" x2="' + (width - right) + '" y2="' + (height - bottom) + '"></line>' + bubbles + '<text class="audio-axis-label" x="' + (left + innerWidth / 2) + '" y="' + (height - 14) + '" text-anchor="middle">Tempo · beats per minute</text><text class="audio-axis-label" transform="rotate(-90 18 ' + (top + innerHeight / 2) + ')" x="18" y="' + (top + innerHeight / 2) + '" text-anchor="middle">Energy · 0–100</text>' + (!features.length ? '<text class="audio-empty-label" x="' + (left + innerWidth / 2) + '" y="' + (top + innerHeight / 2) + '" text-anchor="middle">Add measured audio features to place the songs</text>' : "") + '</svg></div>';
  const legend = '<div class="audio-map-legend">' + genres.map(function (genre) {
    const count = songs.filter(function (song) { return (song.genre || "Unlabeled") === genre; }).length;
    return '<span><i style="background:' + colors.get(genre) + '"></i>' + escapeHtml(genre) + ' · ' + count + '</span>';
  }).join("") + '</div><p class="audio-size-note">Bubble area represents the artist’s track count; dashed rings outline repeat-artist groups. Hover or focus a bubble for its song, artist, BPM, imported energy score, and genre. Energy is normalized for display; different providers may define it differently.</p>';
  panel.innerHTML = toolbar + status + svg + legend;
}

function renderPlaylistMap() {
  const songs = importedPlaylist.songs;
  const stats = playlistStats(songs);
  const genreCards = stats.genres.slice(0, 6).map(function (entry) {
    const genre = entry[0];
    const matches = songs.filter(function (song) { return (song.genre || "Unlabeled") === genre; });
    const sample = matches.slice(0, 4).map(function (song) {
      return '<li><b>' + escapeHtml(song.title) + '</b><small>' + escapeHtml(song.artist) + (song.year ? " · " + escapeHtml(song.year) : "") + '</small></li>';
    }).join("");
    const remaining = matches.length - Math.min(matches.length, 4);
    return '<article class="playlist-cluster"><div class="playlist-cluster-head"><h3>' + escapeHtml(genre) + '</h3><span>' + matches.length + ' songs</span></div><ul>' + sample + '</ul>'
      + (remaining ? '<p class="playlist-more">+' + remaining + ' more in this cluster</p>' : "") + '</article>';
  }).join("");
  const decadeBars = stats.decades.map(function (entry) {
    const percent = Math.round(entry[1] / Math.max(1, stats.years.length) * 100);
    return '<div class="playlist-decade"><span>' + entry[0] + 's</span><div class="playlist-bar"><i style="width:' + percent + '%"></i></div><b>' + entry[1] + '</b></div>';
  }).join("");
  const repeats = stats.artists.length
    ? stats.artists.slice(0, 8).map(function (entry) {
        return '<article class="playlist-repeat"><b>' + escapeHtml(entry.artist) + '</b><span>' + entry.count + ' tracks</span><small>' + entry.tracks.map(escapeHtml).join(" · ") + '</small></article>';
      }).join("")
    : '<p class="playlist-empty">No artist appears more than once.</p>';
  const startYear = stats.years.length ? Math.min.apply(null, stats.years) : "";
  const endYear = stats.years.length ? Math.max.apply(null, stats.years) : "";
  const leadGenre = stats.genres.length ? stats.genres[0][0] : "Unlabeled";
  const leadDecade = stats.decades.length ? stats.decades[0][0] + "s" : "multiple eras";
  document.getElementById("playlist-map").innerHTML =
    '<div class="playlist-stat-grid"><article><b>' + songs.length + '</b><span>songs</span></article><article><b>' + stats.genres.length + '</b><span>genre labels</span></article><article><b>' + (startYear && endYear ? startYear + "–" + endYear : "—") + '</b><span>year span</span></article><article><b>' + escapeHtml(leadGenre) + '</b><span>largest genre</span></article></div>'
    + '<div class="playlist-map-section"><div class="playlist-section-title"><div><span class="eyebrow small-eyebrow">SOUND NEIGHBORHOODS</span><h3>Genre clusters</h3></div><small>Largest labels in the export</small></div><div class="playlist-cluster-grid">' + genreCards + '</div></div>'
    + '<div class="playlist-map-columns"><section class="playlist-map-section"><div class="playlist-section-title"><div><span class="eyebrow small-eyebrow">TIME</span><h3>When these songs land</h3></div><small>Most represented: ' + escapeHtml(leadDecade) + '</small></div><div class="playlist-decades">' + (decadeBars || '<p class="playlist-empty">No release years in this export.</p>') + '</div></section>'
    + '<section class="playlist-map-section"><div class="playlist-section-title"><div><span class="eyebrow small-eyebrow">REPEAT ARTISTS</span><h3>Returning voices</h3></div><small>Artists with multiple tracks</small></div><div class="playlist-repeats">' + repeats + '</div></section></div>'
    + '<p class="playlist-method-note">Map edges here mean shared genre, era, or artist metadata. They are listening-map clusters, not claims that one artist influenced another.</p>';
  const artistCount = new Set(songs.map(function (song) { return normalized(song.artist); }).filter(Boolean)).size;
  const recent = (stats.decades.find(function (entry) { return entry[0] === 2010; }) || [0, 0])[1] + (stats.decades.find(function (entry) { return entry[0] === 2020; }) || [0, 0])[1];
  const repeatLine = stats.artists.length
    ? "Our longest-running relationships are " + stats.artists.slice(0, 3).map(function (entry) { return entry.artist + " (" + entry.count + ")"; }).join(", ") + "."
    : "We keep moving before any artist gets too comfortable.";
  const sourceFeatures = importedPlaylist.audioFeatures || [];
  const audioLine = sourceFeatures.length
    ? '<p>On the measured tracks, our average pace is ' + Math.round(sourceFeatures.reduce(function (sum, feature) { return sum + feature.bpm; }, 0) / sourceFeatures.length) + ' BPM, with imported energy averaging ' + Math.round(sourceFeatures.reduce(function (sum, feature) { return sum + feature.energy; }, 0) / sourceFeatures.length) + '/100. We even gave the vibe a spreadsheet.</p>'
    : '<p>Tempo and energy can join this story once measured values are added. The Apple Music export did not include them, so we are saving the fake precision for someone else.</p>';
  const averageBpm = sourceFeatures.length
    ? Math.round(sourceFeatures.reduce(function (sum, feature) { return sum + feature.bpm; }, 0) / sourceFeatures.length)
    : null;
  const averageEnergy = sourceFeatures.length
    ? Math.round(sourceFeatures.reduce(function (sum, feature) { return sum + feature.energy; }, 0) / sourceFeatures.length)
    : null;
  const genreSummary = stats.genres.slice(0, 3).map(function (entry) {
    return entry[0] + " (" + entry[1] + ")";
  }).join(", ") || "an impressively mysterious genre mix";
  const topGenreCount = stats.genres.length ? stats.genres[0][1] : 0;
  const genreDetours = Math.max(0, songs.length - topGenreCount);
  const tasteHeadline = sourceFeatures.length
    ? averageEnergy >= 65
      ? "A high-energy crew with one volume setting: emotionally committed."
      : averageEnergy <= 38
        ? "A low-key crew that prefers its drama with excellent pacing."
        : "A balanced crew, allegedly capable of both a pulse and a pause."
    : "A " + leadDecade + " heart, a " + leadGenre.toLowerCase() + " backbone, and the genre loyalty of a cat near an open door.";
  const tasteRead = sourceFeatures.length
    ? averageBpm >= 120
      ? "The pace says we like to keep things moving; sitting still was apparently an optional feature."
      : averageBpm <= 85
        ? "The pace says we know how to take our time; urgency can wait outside."
        : "The pace lands in the middle, which is suspiciously reasonable for a playlist."
    : genreDetours
      ? "We put " + topGenreCount + " tracks in the biggest genre, then wandered off for " + genreDetours + " side quests. Focus is clearly a subscription tier."
      : "We committed to one main genre with the confidence of people who have never once opened the shuffle button.";
  let connectionStory = "";
  if (importedPlaylist && importedPlaylist.researchComplete) {
    const storySeen = new Set();
    const storyEdges = importedPlaylist.sourcedConnections.filter(function (edge) {
      const pairArtists = [normalized(songs[edge.leftIndex].artist), normalized(songs[edge.rightIndex].artist)].sort();
      const key = pairArtists.join("|");
      if (storySeen.has(key)) return false;
      storySeen.add(key);
      return true;
    }).slice(0, 6);
    const statusStory = storyEdges.length
      ? '<p>Common Chord and the seven web-provider requests surfaced ' + importedPlaylist.sourceClaimCount + ' influence leads connecting tracks through their artists. The sources are linked; the playlist tracks are our representatives, not proof of recording-to-recording influence.</p>'
      : '<p>The influence search found no source lead that met the app’s matching rules. That is a coverage result, not a verdict on whether influences exist.</p>';
    const threadItems = storyEdges.map(function (edge) {
      const from = songs[edge.directionKnown ? edge.fromIndex : edge.leftIndex];
      const to = songs[edge.directionKnown ? edge.toIndex : edge.rightIndex];
      const wording = edge.influencerArtist && edge.subjectArtist
        ? '<b>' + escapeHtml(edge.influencerArtist) + '</b> is listed as influencing <b>' + escapeHtml(edge.subjectArtist) + '</b>; the displayed songs are examples by those artists.'
        : 'A source lead connects <b>' + escapeHtml(from.artist) + '</b> and <b>' + escapeHtml(to.artist) + '</b>; check the excerpt for direction and context.';
      const evidence = '<a href="' + escapeHtml(edge.source.url) + '" target="_blank" rel="noopener noreferrer">Cited source ↗</a>';
      return '<li>' + wording + ' ' + evidence + '</li>';
    }).join("");
    connectionStory = statusStory + (threadItems
      ? '<div class="playlist-story-threads"><h4>Artist influence paths in this map</h4><ul>' + threadItems + '</ul></div>'
      : "");
  }
  const decadeStory = stats.decades.length
    ? "Our biggest decade is " + stats.decades[0][0] + "s (" + stats.decades[0][1] + " tracks); the 2010s and 2020s contribute " + recent + " more."
    : "The export has no release-year data, so the time machine is temporarily parked.";
  document.getElementById("playlist-story").innerHTML =
    '<article class="playlist-story-card"><span class="eyebrow small-eyebrow">OUR SHARED PLAYLIST STORY</span><h3>' + escapeHtml(tasteHeadline) + '</h3>'
    + '<p>Our leading genres are ' + escapeHtml(genreSummary) + '. We fit ' + songs.length + ' songs across ' + artistCount + ' artists, so apparently “just one more favorite” is a lifestyle. ' + escapeHtml(decadeStory) + '</p>'
    + '<p>' + escapeHtml(repeatLine) + ' We call that range; the repeat button has other thoughts. ' + escapeHtml(tasteRead) + '</p>'
    
    + audioLine + connectionStory
    + '<p class="playlist-method-note">A playful read of our combined musical taste, generated from playlist metadata and optional measured audio features. No one gets psychoanalyzed; the playlist has enough drama already.</p></article>';

}

function updatePlaylistSelection() {
  const count = playlistSelected.size;
  const countLabel = document.getElementById("playlist-selection-count");
  const researchButton = document.getElementById("research-playlist-selection");
  if (countLabel) countLabel.textContent = count + " selected · choose 3–5 for sourced song research";
  if (researchButton) researchButton.disabled = count < 3 || count > 5;
}

function renderPlaylistSongs() {
  const list = importedPlaylist.songs.map(function (song, index) {
    const checked = playlistSelected.has(index);
    const searchUrl = "https://www.youtube.com/results?search_query=" + encodeURIComponent(song.title + " " + song.artist);
    return '<label class="playlist-song-row"><input type="checkbox" data-playlist-song="' + index + '"' + (checked ? " checked" : "") + '><span class="playlist-song-index">' + String(index + 1).padStart(2, "0") + '</span><span class="playlist-song-info"><b>' + escapeHtml(song.title) + '</b><small>' + escapeHtml(song.artist) + (song.year ? " · " + escapeHtml(song.year) : "") + '</small></span><a href="' + escapeHtml(searchUrl) + '" target="_blank" rel="noopener noreferrer">▶ Listen</a></label>';
  }).join("");
  document.getElementById("playlist-songs").innerHTML =
    '<div class="playlist-songs-toolbar"><p>All ' + importedPlaylist.songs.length + ' tracks from ' + escapeHtml(importedPlaylist.fileName) + '</p><span id="playlist-selection-count">0 selected · choose 3–5 for sourced song research</span></div>'
    + '<div class="playlist-songs-list">' + list + '</div><div class="playlist-songs-footer"><p>Choose 3–5 tracks to send through the app’s existing web research flow.</p><button id="research-playlist-selection" class="primary-button" type="button" disabled>Research selected songs <span>→</span></button></div>';
  document.getElementById("research-playlist-selection").addEventListener("click", function () {
    if (playlistSelected.size < 3 || playlistSelected.size > 5) return;
    const selected = Array.from(playlistSelected).sort(function (x, y) { return x - y; }).map(function (index) { return importedPlaylist.songs[index]; });
    songInputs.forEach(function (input, index) {
      const song = selected[index];
      input.value = song ? song.title + " — " + song.artist : "";
      memoryInputs[index].value = "";
    });
    document.getElementById("playlist-results").hidden = true;
    buildButton.click();
  });
  updatePlaylistSelection();
}

function selectPlaylistView(view) {
  document.querySelectorAll(".playlist-tab").forEach(function (tab) {
    const active = tab.dataset.playlistView === view;
    tab.classList.toggle("active", active);
    tab.setAttribute("aria-selected", String(active));
  });
  ["map", "story", "audio", "songs", "connections"].forEach(function (name) {
    document.getElementById("playlist-" + name).hidden = name !== view;
  });
}

async function importPlaylistFile(file) {
  try {
    const parsed = await readPlaylistFile(file);
    if (!parsed.songs || parsed.songs.length < 3) throw new Error("The export needs at least three songs with both a title and artist.");
    importedPlaylist = {
      name: parsed.name || file.name.replace(/\.(txt|xml)$/i, ""),
      fileName: file.name,
      songs: parsed.songs,
      audioFeatures: [],
      audioFeatureSource: "",
      audioFeatureScale: "auto",
      audioFeatureUnmatched: 0,
      metadataConnections: sharedMetadataConnections(parsed.songs),
      sourcedConnections: [],
      resolvedArtists: [],
      matchedArtistCount: 0,
      uniqueArtistCount: 0,
      researchedArtistCount: 0,
      sourceClaimCount: 0,
      researchComplete: false,
      isResearching: false,
    };
    playlistSelected.clear();
    document.getElementById("playlist-map-title").innerHTML = escapeHtml(importedPlaylist.name) + '<br /><em>sound map.</em>';
    document.getElementById("playlist-status").textContent = "Playlist map ready · " + importedPlaylist.songs.length + " songs · generated locally from the file.";
    document.getElementById("playlist-results").hidden = false;
    researchResults.hidden = true;
    demoResult.hidden = true;
    renderPlaylistMap();
    renderPlaylistSongs();
    renderPlaylistConnections();
    renderPlaylistAudioMap();
    selectPlaylistView("connections");
    document.getElementById("playlist-results").scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (error) {
    showToast(error.message || "Could not read this playlist export.");
  }
}

document.getElementById("playlist-audio").addEventListener("click", function (event) {
  if (event.target.closest("#download-audio-template")) downloadAudioFeatureTemplate();
  if (event.target.closest("#import-audio-features")) document.getElementById("audio-feature-file-input").click();
});
document.getElementById("playlist-audio").addEventListener("change", function (event) {
  if (!event.target.matches("#audio-feature-file-input")) return;
  const file = event.target.files && event.target.files[0];
  if (file) importAudioFeatureCsv(file);
  event.target.value = "";
});
document.getElementById("import-playlist").addEventListener("click", function () {
  document.getElementById("playlist-file-input").click();
});
document.getElementById("playlist-file-input").addEventListener("change", function (event) {
  const file = event.target.files && event.target.files[0];
  if (file) importPlaylistFile(file);
  event.target.value = "";
});
document.querySelectorAll(".playlist-tab").forEach(function (button) {
  button.addEventListener("click", function () { selectPlaylistView(button.dataset.playlistView); });
});
document.getElementById("research-playlist-connections").addEventListener("click", researchPlaylistInfluences);
document.getElementById("playlist-songs").addEventListener("change", function (event) {
  const checkbox = event.target.closest("[data-playlist-song]");
  if (!checkbox) return;
  const index = Number(checkbox.dataset.playlistSong);
  if (checkbox.checked) {
    if (playlistSelected.size >= 5) { checkbox.checked = false; showToast("Choose up to five songs"); return; }
    playlistSelected.add(index);
  } else playlistSelected.delete(index);
  updatePlaylistSelection();
});
document.getElementById("edit-playlist").addEventListener("click", function () {
  setup.scrollIntoView({ behavior: "smooth", block: "start" });
});

document.getElementById('connect-apple-music').addEventListener('click', connectAppleMusic);
document.getElementById('close-apple-picker').addEventListener('click', function () { document.getElementById('apple-picker').hidden = true; });
document.getElementById('apple-library-search').addEventListener('input', function (event) {
  window.clearTimeout(appleSearchTimer);
  const query = event.target.value.trim();
  appleSearchTimer = window.setTimeout(function () { loadAppleLibrary(query); }, query ? 350 : 0);
});
document.getElementById('apple-track-list').addEventListener('change', function (event) {
  const input = event.target.closest('[data-apple-track]');
  if (!input) return;
  const track = appleTracks.find(function (item) { return String(item.id) === input.dataset.appleTrack; });
  if (!track) return;
  if (input.checked && appleSelected.size >= 5) { input.checked = false; showToast('Choose up to five songs'); return; }
  if (input.checked) appleSelected.set(track.id, track); else appleSelected.delete(track.id);
  renderAppleTracks();
});
document.getElementById('use-apple-songs').addEventListener('click', function () {
  if (appleSelected.size < 3 || appleSelected.size > 5) return;
  const selected = Array.from(appleSelected.values());
  songInputs.forEach(function (input, index) {
    const track = selected[index];
    const details = track ? appleTrackLabel(track) : null;
    input.value = details ? details.title + ' — ' + details.artist : '';
    memoryInputs[index].value = '';
  });
  document.getElementById('apple-picker').hidden = true;
  appleSelected.clear();
  renderAppleTracks();
  showToast(selected.length + ' Apple Music songs added');
});

document.getElementById("demo-fill").addEventListener("click", function () {
  songInputs.forEach(function (input, index) { input.value = demoSongs[index]; });
  showToast("Demo songs loaded");
});

document.getElementById("build-map").addEventListener("click", async function () {
  const entries = songInputs.map(function (input, index) {
    return { song: input.value.trim(), memory: memoryInputs[index].value.trim() };
  }).filter(function (entry) { return Boolean(entry.song); });
  const songs = entries.map(function (entry) { return entry.song; });
  if (songs.length < 3 || songs.length > 5) {
    showToast("Enter between three and five songs");
    return;
  }
  currentResearch = {
    songs: songs,
    memories: entries.map(function (entry) { return entry.memory; }),
    groups: [],
    connections: [],
  };
  demoResult.hidden = true;
  researchResults.hidden = false;
  researchGroups.innerHTML = "";
  researchStatus.textContent = "Searching public sources and building your map and story…";
  buildButton.disabled = true;
  setResearchView("map");
  renderViews();
  researchResults.scrollIntoView({ behavior: "smooth", block: "start" });

  try {
    const response = await fetch("/api/research", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ songs: songs }),
    });
    const data = await response.json().catch(function () { return {}; });
    if (!response.ok) throw new Error(data.error || "Research request failed (" + response.status + ")");
    currentResearch.groups = data.groups || [];
    currentResearch.connections = currentResearch.groups.map(connectionFor).filter(Boolean);
    renderViews();
    researchStatus.textContent = "Your map and story are ready · " + currentResearch.connections.length
      + " possible connection leads from " + data.searchCount + " searches. Sources are optional.";
  } catch (error) {
    researchStatus.textContent = error.message || "Research could not be completed.";
  } finally {
    buildButton.disabled = false;
  }
});

document.getElementById("edit-research-songs").addEventListener("click", function () {
  setup.scrollIntoView({ behavior: "smooth", block: "start" });
});
document.getElementById("edit-songs").addEventListener("click", function () {
  setup.scrollIntoView({ behavior: "smooth", block: "start" });
});
document.querySelectorAll(".tab").forEach(function (button) {
  button.addEventListener("click", function () {
    document.querySelectorAll(".tab").forEach(function (tab) {
      tab.classList.toggle("active", tab === button);
      tab.setAttribute("aria-selected", String(tab === button));
    });
    document.querySelectorAll(".tab-panel").forEach(function (panel) {
      const active = panel.id === "panel-" + button.dataset.tab;
      panel.hidden = !active;
      panel.classList.toggle("active", active);
    });
  });
});
document.getElementById("share-map").addEventListener("click", async function () {
  try {
    await navigator.clipboard.writeText(window.location.href.split("#")[0] + "#result");
    showToast("Map link copied");
  } catch {
    showToast("Use your browser’s share or copy-link option");
  }
});
document.getElementById("open-first").addEventListener("click", function () {
  window.open("https://www.youtube.com/watch?v=ujNeHIo7oTE", "_blank", "noopener,noreferrer");
});
