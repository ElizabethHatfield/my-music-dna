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
    ? "Searching with Parallel…"
    : importedPlaylist.researchComplete
      ? "Parallel search complete"
      : "Search with Parallel AI";
  const artistCount = importedPlaylist.uniqueArtistCount || new Set(songs.map(function (song) { return normalized(song.artist); }).filter(Boolean)).size;
  const parallelCount = importedPlaylist.parallelSearchCount || 0;
  const failureCount = importedPlaylist.failedSearchCount || 0;
  document.getElementById("playlist-connection-status").textContent = importedPlaylist.isResearching
    ? "Searching " + artistCount + " playlist artists in five capped Parallel Fast requests. No Brave, Wikidata, or MusicBrainz calls will be used."
    : importedPlaylist.lastSearchError
      ? importedPlaylist.lastSearchError
      : importedPlaylist.researchComplete
        ? parallelCount + " Parallel searches · " + influenceCount + " influence source leads · " + failureCount + " failed · 0 Brave searches."
        : "Ready to search " + artistCount + " unique artists across " + songs.length + " songs in five Parallel Fast requests (up to 10 results each). Estimated search cost: about $0.005 at the published Fast rate, before credits. No Brave, Wikidata, or MusicBrainz calls.";
  const componentHtml = graph.components.map(function (component, index) {
    const indices = Array.from(component.indices).sort(function (a, b) { return a - b; });
    const edgeHtml = component.edges.map(function (edge) {
      const fromIndex = edge.directionKnown ? edge.fromIndex : edge.leftIndex;
      const toIndex = edge.directionKnown ? edge.toIndex : edge.rightIndex;
      const from = songs[fromIndex];
      const to = songs[toIndex];
      const marker = edge.directionKnown ? "→" : "↔";
      const directionLabel = edge.directionKnown ? "Artist influence" : "Direction unclear";
      const endpoints = '<div class="playlist-edge-endpoints"><span class="playlist-edge-node"><b>' + escapeHtml(from.title) + '</b><small>' + escapeHtml(from.artist) + '</small></span><span class="playlist-edge-link"><i></i><b>' + escapeHtml(marker + " " + directionLabel) + '</b><i></i></span><span class="playlist-edge-node"><b>' + escapeHtml(to.title) + '</b><small>' + escapeHtml(to.artist) + '</small></span></div>';
      const artistNote = edge.influencerArtist && edge.subjectArtist
        ? '<p class="playlist-edge-note"><b>' + escapeHtml(edge.influencerArtist) + '</b> is listed as influencing <b>' + escapeHtml(edge.subjectArtist) + '</b>. This is an artist-level connection; the songs shown represent those artists.</p>'
        : '<p class="playlist-edge-note">' + escapeHtml(edge.note || "") + '</p>';
      const sourceLinks = '<a class="playlist-edge-source" href="' + escapeHtml(edge.source.url) + '" target="_blank" rel="noopener noreferrer">Source: ' + escapeHtml(edge.source.title) + ' ↗</a>'
        + (edge.source.wikidataURL ? '<a class="playlist-edge-source" href="' + escapeHtml(edge.source.wikidataURL) + '" target="_blank" rel="noopener noreferrer">Wikidata claim ↗</a>' : "")
        + (edge.source.influencerMusicBrainzURL ? '<a class="playlist-edge-source" href="' + escapeHtml(edge.source.influencerMusicBrainzURL) + '" target="_blank" rel="noopener noreferrer">Influencing artist · MusicBrainz ↗</a>' : "")
        + (edge.source.subjectMusicBrainzURL ? '<a class="playlist-edge-source" href="' + escapeHtml(edge.source.subjectMusicBrainzURL) + '" target="_blank" rel="noopener noreferrer">Influenced artist · MusicBrainz ↗</a>' : "");
      const evidence = artistNote + sourceLinks + '<small class="playlist-edge-domain">' + escapeHtml(edge.source.domain || "") + '</small>';
      return '<article class="playlist-connection-edge">' + endpoints + '<div class="playlist-edge-evidence-content">' + evidence + '</div></article>';
    }).join("");
    return '<section class="playlist-connection-component"><div class="playlist-connection-component-title"><span class="eyebrow small-eyebrow">ARTIST INFLUENCE LEAD ' + String(index + 1).padStart(2, "0") + '</span><b>' + indices.length + ' songs</b></div><div class="playlist-connection-nodes">' + indices.map(function (songIndex) { return '<span class="playlist-connection-node">' + escapeHtml(songs[songIndex].title) + '<small>' + escapeHtml(songs[songIndex].artist) + '</small></span>'; }).join("") + '</div><div class="playlist-connection-edges">' + edgeHtml + '</div></section>';
  }).join("");
  const isolatedHtml = graph.isolated.length
    ? '<details class="playlist-unconnected"><summary>' + graph.isolated.length + ' songs without a Parallel influence source lead</summary><div>' + graph.isolated.map(function (index) { return '<span>' + escapeHtml(songs[index].title) + ' <small>· ' + escapeHtml(songs[index].artist) + '</small></span>'; }).join("") + '</div></details>'
    : '<p class="playlist-all-connected">Every imported song currently appears in a Parallel source lead.</p>';
  const metadataEdges = importedPlaylist.metadataConnections.map(function (edge) {
    return '<li><b>' + escapeHtml(songs[edge.leftIndex].title) + '</b> ↔ <b>' + escapeHtml(songs[edge.rightIndex].title) + '</b><small>' + escapeHtml(edge.kind) + ': ' + escapeHtml(edge.value) + ' · ' + escapeHtml(importedPlaylist.fileName) + '</small></li>';
  }).join("");
  const metadataContext = metadataEdges
    ? '<details class="playlist-metadata-context"><summary>Shared metadata context · ' + importedPlaylist.metadataConnections.length + ' pairs (not influence evidence)</summary><ul>' + metadataEdges + '</ul></details>'
    : "";
  document.getElementById("playlist-connection-map").innerHTML =
    (componentHtml || '<div class="playlist-no-connections"><b>No influence source leads found yet.</b><p>Parallel Search looks for pages about influence or inspiration. The map shows a lead only when the same source excerpt names both playlist artists and mentions influence or inspiration. A missing result does not mean no connection exists.</p></div>')
    + '<div class="playlist-connection-legend"><span><i class="legend-source"></i> Parallel source lead · song nodes represent tracks by the named artists.</span></div>'
    + (importedPlaylist.researchComplete && !influenceCount ? '<p class="playlist-method-note">No Parallel result excerpt clearly connected two playlist artists with influence or inspiration wording. This does not prove that no influence exists; search coverage is limited.</p>' : "")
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
          const directness = /primary influence|key influence|strong influence|influenced by|inspired by/i.test(supportingText) ? 2 : 1;
          const existing = edgesByPair.get(key);
          if (existing && existing.directness >= directness) continue;
          edgesByPair.set(key, {
            leftIndex: a.index,
            rightIndex: b.index,
            fromIndex: a.index,
            toIndex: b.index,
            directionKnown: false,
            kind: "Parallel influence lead",
            note: supportingText,
            directness: directness,
            source: { title: source.title || source.domain || "Parallel Search result", url: source.url, domain: source.domain || "" },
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
    const body = { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ artists: uniqueArtists }) };
    const freeResponse = await fetch("/api/structured-influences", body);
    const freeData = await freeResponse.json().catch(function () { return {}; });
    if (!freeResponse.ok) throw new Error(freeData.error || "Free influence lookup failed.");
    const freeEdges = [];
    (freeData.connections || []).forEach(function (connection) {
      const influencer = (freeData.resolvedArtists || []).find(function (artist) { return artist.id === connection.influencerMBID; });
      const subject = (freeData.resolvedArtists || []).find(function (artist) { return artist.id === connection.subjectMBID; });
      const influencerName = influencer && influencer.inputName || connection.influencerLabel;
      const subjectName = subject && subject.inputName || connection.subjectLabel;
      const fromIndex = importedPlaylist.songs.findIndex(function (song) { return normalized(song.artist) === normalized(influencerName); });
      const toIndex = importedPlaylist.songs.findIndex(function (song) { return normalized(song.artist) === normalized(subjectName); });
      if (fromIndex < 0 || toIndex < 0 || fromIndex === toIndex) return;
      freeEdges.push({
        leftIndex: Math.min(fromIndex, toIndex), rightIndex: Math.max(fromIndex, toIndex),
        fromIndex: fromIndex, toIndex: toIndex, directionKnown: true,
        kind: "Wikidata influence statement",
        influencerArtist: influencerName, subjectArtist: subjectName,
        note: influencerName + " is listed as influencing " + subjectName + ".",
        source: { title: "Wikidata influence statement", url: connection.evidenceURL, domain: "wikidata.org", wikidataURL: connection.wikidataURL, influencerMusicBrainzURL: connection.influencerMusicBrainzURL, subjectMusicBrainzURL: connection.subjectMusicBrainzURL }
      });
    });
    importedPlaylist.structuredSearchCount = 1;
    importedPlaylist.structuredMatchedArtistCount = freeData.matchedArtistCount || 0;
    importedPlaylist.freeSourceConnections = freeEdges;
    let parallelData = { groups: [], searchCount: 0, failedSearchCount: 0, resultCount: 0 };
    if (!freeEdges.length) {
      const response = await fetch("/api/parallel-influences", body);
      parallelData = await response.json().catch(function () { return {}; });
      if (!response.ok) throw new Error(parallelData.error || "Parallel Search failed (" + response.status + ").");
    }
    importedPlaylist.parallelSearchCount = parallelData.searchCount || 0;
    importedPlaylist.failedSearchCount = parallelData.failedSearchCount || 0;
    importedPlaylist.sourceResultCount = parallelData.resultCount || 0;
    const parallelEdges = freeEdges.length ? [] : playlistParallelConnections(parallelData, importedPlaylist.songs);
    importedPlaylist.sourcedConnections = freeEdges.concat(parallelEdges);
    importedPlaylist.sourceClaimCount = importedPlaylist.sourcedConnections.length;
    importedPlaylist.researchComplete = true;
    renderPlaylistConnections();
    renderPlaylistMap();
  } catch (error) {
    importedPlaylist.lastSearchError = error.message || "Influence lookup could not be completed.";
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
  const topGenres = stats.genres.slice(0, 3).map(function (entry) { return entry[0] + " (" + entry[1] + ")"; });
  const topRepeats = stats.artists.slice(0, 3).map(function (entry) { return entry.artist + " (" + entry.count + ")"; });
  const genreSentence = topGenres.length ? "The most common genre labels are " + topGenres.join(", ") + "." : "The export has no genre labels.";
  const repeatSentence = topRepeats.length ? "Returning artists give the list familiar anchors: " + topRepeats.join(", ") + "." : "The export has no repeated artists.";
  const rangeSentence = stats.years.length ? "The release years run from " + startYear + " to " + endYear + ", with " + leadDecade + " as the largest decade." : "";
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
    const graph = playlistConnectionComponents(songs, importedPlaylist.sourcedConnections);
    const statusStory = storyEdges.length
      ? '<p>Five Parallel Search requests surfaced ' + importedPlaylist.sourceClaimCount + ' influence or inspiration leads connecting ' + (songs.length - graph.isolated.length) + ' playlist tracks through their artists. These are source-backed leads for you to inspect; they do not by themselves prove that one listed recording influenced another.</p>'
      : '<p>Parallel Search returned no excerpt that clearly named two playlist artists and described an influence or inspiration link. No Brave, Wikidata, or MusicBrainz searches were run. This does not establish that no influence exists.</p>';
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
  document.getElementById("playlist-story").innerHTML =
    '<article class="playlist-story-card"><span class="eyebrow small-eyebrow">YOUR PLAYLIST STORY</span><h3>A wide-ranging collection with a clear center of gravity</h3><p>This export holds ' + songs.length + ' songs. ' + genreSentence + ' ' + rangeSentence + ' ' + repeatSentence + '</p>' + connectionStory + '<p>The map shows two kinds of continuity: sounds and eras that sit near one another, and artists you return to more than once. The breadth of the years and genre labels leaves room for both familiar favorites and newer discoveries.</p><p class="playlist-method-note">This story is generated from the export’s titles, artists, composer, producer, album, genre, and year fields, plus any sourced track links you choose to research. It does not infer your personality or claim undocumented influence links.</p></article>';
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
  ["map", "story", "songs", "connections"].forEach(function (name) {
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
    document.getElementById("playlist-map-title").innerHTML = escapeHtml(importedPlaylist.name) + '<br /><em>influence map.</em>';
    document.getElementById("playlist-status").textContent = "Playlist map ready · " + importedPlaylist.songs.length + " songs · generated locally from the file.";
    document.getElementById("playlist-results").hidden = false;
    researchResults.hidden = true;
    demoResult.hidden = true;
    renderPlaylistMap();
    renderPlaylistSongs();
    renderPlaylistConnections();
    selectPlaylistView("connections");
    document.getElementById("playlist-results").scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (error) {
    showToast(error.message || "Could not read this playlist export.");
  }
}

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
