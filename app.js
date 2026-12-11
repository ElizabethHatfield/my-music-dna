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

function renderSourceGroups() {
  if (!currentResearch) return;
  researchGroups.innerHTML = currentResearch.groups.map(function (group, groupIndex) {
    const cards = (group.results || []).map(function (source, sourceIndex) {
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
    const isPair = group.type === "pair" && (group.results || []).length > 0;
    const approved = isPair && currentResearch.connections.some(function (connection) {
      return connection.leftIndex === group.leftIndex && connection.rightIndex === group.rightIndex;
    });
    const review = isPair
      ? '<button class="review-pair secondary-button" data-group-index="' + groupIndex + '">'
        + (approved ? "Edit reviewed connection" : "Review sources and add a connection") + '</button>'
        + '<form class="connection-review" data-group-index="' + groupIndex + '" hidden>'
        + '<label>Connection type<select name="kind" required><option value="">Choose a type</option>'
        + '<option>Documented influence</option><option>Shared songwriter or composer</option>'
        + '<option>Shared collaborator</option><option>Sampling or interpolation</option>'
        + '<option>Cover or shared composition</option><option>Musical resemblance</option>'
        + '<option>Other documented connection</option></select></label>'
        + '<label>What does the source support?<textarea name="note" maxlength="600" required placeholder="Write a short, specific claim supported by the source."></textarea></label>'
        + '<fieldset><legend>Which source did you open and review?</legend>'
        + (group.results || []).map(function (source, sourceIndex) {
          return '<label class="source-choice"><input type="checkbox" name="source" value="' + sourceIndex + '">'
            + '<span>' + escapeHtml(source.title || source.url || "Source") + '</span></label>';
        }).join("")
        + '</fieldset><label class="review-confirm"><input type="checkbox" name="confirmed" required>'
        + '<span>I opened the selected source and confirmed it supports my note.</span></label>'
        + '<button class="primary-button" type="submit">Add reviewed connection to map</button></form>'
      : "";
    return '<section class="research-group"><div class="research-group-heading"><span>'
      + String(groupIndex + 1).padStart(2, "0") + '</span><div><h3>' + escapeHtml(group.label)
      + '</h3><small>Search: ' + escapeHtml(group.query) + '</small></div></div>'
      + groupError + '<div class="source-grid">' + cards + empty + '</div>' + review + '</section>';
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
      + '</span><div><b>' + escapeHtml(song) + '</b><small>Chosen song</small></div>'
      + '<a href="' + escapeHtml("https://www.youtube.com/results?search_query=" + encodeURIComponent(song))
      + '" target="_blank" rel="noopener noreferrer" aria-label="Find ' + escapeHtml(song) + ' on YouTube">▶</a></article>';
  }).join("");
  const connectionsHtml = currentResearch.connections.length
    ? currentResearch.connections.map(function (connection) {
        const group = currentResearch.groups.find(function (item) {
          return item.type === "pair" && item.leftIndex === connection.leftIndex && item.rightIndex === connection.rightIndex;
        });
        return '<article class="dynamic-connection"><div class="connection-endpoints"><b>'
          + escapeHtml(currentResearch.songs[connection.leftIndex]) + '</b><span>↔</span><b>'
          + escapeHtml(currentResearch.songs[connection.rightIndex]) + '</b></div><span class="connection-kind">'
          + escapeHtml(connection.kind) + '</span><p>' + escapeHtml(connection.note) + '</p>'
          + '<a class="connection-source" href="' + escapeHtml(connection.source.url)
          + '" target="_blank" rel="noopener noreferrer">Source: ' + escapeHtml(connection.source.title) + ' ↗</a>'
          + (group ? '<button class="remove-connection" data-left="' + connection.leftIndex
             + '" data-right="' + connection.rightIndex + '">Edit this connection in Sources &amp; review</button>' : "")
          + '</article>';
      }).join("")
    : '<p class="empty-map">No connections have been reviewed yet. Open <b>Sources &amp; review</b> to examine search leads and add supported links.</p>';
  const clusterCount = calculateClusterCount();
  document.getElementById("dynamic-map").innerHTML =
    '<div class="dynamic-map-summary"><b>' + currentResearch.songs.length + ' songs</b><span>·</span><b>'
    + currentResearch.connections.length + ' reviewed connections</b><span>·</span><b>'
    + clusterCount + ' connected group' + (clusterCount === 1 ? "" : "s") + '</b></div>'
    + '<p class="map-caveat">Groups reflect only links you reviewed. Separate groups mean this research pass has not established a bridge.</p>'
    + '<div class="dynamic-song-grid">' + songsHtml + '</div><div class="dynamic-connection-list">'
    + connectionsHtml + '</div>';
}

function renderStory() {
  const connections = currentResearch.connections;
  const clusterCount = calculateClusterCount();
  let story = '<article class="generated-story"><div class="story-kicker">BUILT FROM YOUR REVIEWED EVIDENCE</div>';
  if (!connections.length) {
    story += '<h3>Your map is ready for its first connection.</h3><p>Searches have surfaced source leads, but none have been reviewed and added yet. Open Sources &amp; review to check a page and record what it supports.</p>';
  } else {
    story += '<h3>' + currentResearch.songs.length + ' songs, ' + clusterCount
      + ' connected group' + (clusterCount === 1 ? "" : "s") + '.</h3>'
      + '<p>This story reflects the links you reviewed. Separate groups indicate that this pass has not established a path between them.</p>';
    story += connections.map(function (connection) {
      return '<p><b>' + escapeHtml(currentResearch.songs[connection.leftIndex]) + '</b> connects with <b>'
        + escapeHtml(currentResearch.songs[connection.rightIndex]) + '</b> through a reviewed '
        + escapeHtml(connection.kind.toLowerCase()) + ' link. Your evidence note: “'
        + escapeHtml(connection.note) + '”</p>';
    }).join("");
  }
  const memoryNotes = currentResearch.memories.map(function (memory, index) {
    return memory ? '<p><b>Your note for ' + escapeHtml(currentResearch.songs[index]) + ':</b> “'
      + escapeHtml(memory) + '”</p>' : "";
  }).filter(Boolean).join("");
  if (memoryNotes) story += '<div class="memory-story-notes"><h4>Your personal notes</h4>' + memoryNotes + '</div>';
  story += '<small>Generated from reviewed links and your own notes. The app does not infer personality or claim that unreviewed songs are unrelated.</small></article>';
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
  researchStatus.textContent = "Searching public sources for song histories and possible links…";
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
    renderViews();
    researchStatus.textContent = "Search complete · " + data.searchCount + " searches · "
      + data.resultCount + " source leads. Open Sources & review to verify and add connections.";
  } catch (error) {
    researchStatus.textContent = error.message || "Research could not be completed.";
  } finally {
    buildButton.disabled = false;
  }
});

researchGroups.addEventListener("click", function (event) {
  const reviewButton = event.target.closest(".review-pair");
  if (!reviewButton) return;
  const form = researchGroups.querySelector('.connection-review[data-group-index="' + reviewButton.dataset.groupIndex + '"]');
  if (form) form.hidden = !form.hidden;
});

document.getElementById("dynamic-map").addEventListener("click", function (event) {
  const editButton = event.target.closest(".remove-connection");
  if (!editButton || !currentResearch) return;
  const leftIndex = Number(editButton.dataset.left);
  const rightIndex = Number(editButton.dataset.right);
  const groupIndex = currentResearch.groups.findIndex(function (item) {
    return item.type === "pair" && item.leftIndex === leftIndex && item.rightIndex === rightIndex;
  });
  if (groupIndex >= 0) {
    setResearchView("sources");
    const form = researchGroups.querySelector('.connection-review[data-group-index="' + groupIndex + '"]');
    if (form) form.hidden = false;
  }
});

researchGroups.addEventListener("submit", function (event) {
  const form = event.target.closest(".connection-review");
  if (!form) return;
  event.preventDefault();
  const group = currentResearch.groups[Number(form.dataset.groupIndex)];
  const formData = new FormData(form);
  const selected = formData.getAll("source").map(Number);
  const confirmed = form.querySelector('input[name="confirmed"]').checked;
  const note = String(formData.get("note") || "").trim();
  const kind = String(formData.get("kind") || "");
  if (!selected.length || !confirmed || !note || !kind) {
    showToast("Review a source, choose a type, and add an evidence note");
    return;
  }
  const source = group.results[selected[0]];
  const connection = {
    leftIndex: group.leftIndex,
    rightIndex: group.rightIndex,
    kind: kind,
    note: note,
    source: source,
  };
  const existing = currentResearch.connections.findIndex(function (item) {
    return item.leftIndex === connection.leftIndex && item.rightIndex === connection.rightIndex;
  });
  if (existing >= 0) currentResearch.connections[existing] = connection;
  else currentResearch.connections.push(connection);
  renderViews();
  setResearchView("map");
  researchStatus.textContent = "Connection added to your map from a source you reviewed.";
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
