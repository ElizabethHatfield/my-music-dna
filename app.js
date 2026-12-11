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
