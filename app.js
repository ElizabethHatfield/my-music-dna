const demoSongs = [
  "With or Without You — U2",
  "Soulshine — The Allman Brothers Band",
  "Lie in Our Graves — Dave Matthews Band",
  "The Dark of the Matinée — Franz Ferdinand",
  "Fake Empire — The National",
];

const songInputs = [...document.querySelectorAll(".song-input-row input:first-of-type")];
const setup = document.getElementById("setup");
const result = document.getElementById("result");
const researchResults = document.getElementById("research-results");
const researchStatus = document.getElementById("research-status");
const researchGroups = document.getElementById("research-groups");
const buildButton = document.getElementById("build-map");
const toast = document.getElementById("toast");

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

function isDemoList(songs) {
  return songs.length === demoSongs.length
    && songs.every(function (song, index) { return song.toLowerCase() === demoSongs[index].toLowerCase(); });
}

function renderResearchGroups(groups) {
  researchGroups.innerHTML = groups.map(function (group, index) {
    const cards = (group.results || []).map(function (source) {
      let href = "";
      try {
        const url = new URL(source.url);
        if (url.protocol === "https:" || url.protocol === "http:") href = url.href;
      } catch {}
      return '<article class="source-card">'
        + '<a href="' + escapeHtml(href) + '" target="_blank" rel="noopener noreferrer">'
        + escapeHtml(source.title || source.url || "Untitled source") + ' <span aria-hidden="true">↗</span></a>'
        + '<div class="source-domain">' + escapeHtml(source.domain || "") + '</div>'
        + '<p>' + escapeHtml(source.description || "No preview text was provided.") + '</p></article>';
    }).join("");
    const error = group.error ? '<p class="source-error">' + escapeHtml(group.error) + '</p>' : "";
    const empty = !cards && !error ? '<p class="empty-sources">No pages surfaced for this search.</p>' : "";
    return '<section class="research-group"><div class="research-group-heading">'
      + '<span>' + String(index + 1).padStart(2, "0") + '</span><div><h3>' + escapeHtml(group.label)
      + '</h3><small>Search: ' + escapeHtml(group.query) + '</small></div></div>'
      + error + '<div class="source-grid">' + cards + empty + '</div></section>';
  }).join("");
}

document.getElementById("demo-fill").addEventListener("click", function () {
  songInputs.forEach(function (input, index) { input.value = demoSongs[index]; });
  showToast("Demo songs loaded");
});

document.getElementById("build-map").addEventListener("click", async function () {
  const songs = songInputs.map(function (input) { return input.value.trim(); }).filter(Boolean);
  if (songs.length < 3 || songs.length > 5) {
    showToast("Enter between three and five songs");
    return;
  }

  result.hidden = true;
  if (isDemoList(songs)) {
    researchResults.hidden = true;
    result.hidden = false;
    result.scrollIntoView({ behavior: "smooth", block: "start" });
    return;
  }

  researchResults.hidden = false;
  researchGroups.innerHTML = "";
  researchStatus.textContent = "Searching public sources for song histories and possible links…";
  buildButton.disabled = true;
  researchResults.scrollIntoView({ behavior: "smooth", block: "start" });

  try {
    const response = await fetch("/api/research", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ songs: songs }),
    });
    const data = await response.json().catch(function () { return {}; });
    if (!response.ok) throw new Error(data.error || "Research request failed (" + response.status + ")");
    renderResearchGroups(data.groups || []);
    researchStatus.textContent = "Search complete · " + data.searchCount + " searches · "
      + data.resultCount + " source leads. Review the sources before treating any link as a musical connection.";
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
      const isActive = panel.id === "panel-" + button.dataset.tab;
      panel.hidden = !isActive;
      panel.classList.toggle("active", isActive);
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
document.querySelectorAll(".map-node").forEach(function (node) {
  node.addEventListener("click", function (event) {
    if (event.target.closest("a")) return;
    showToast(node.dataset.song + " · source-backed connection details");
  });
});
