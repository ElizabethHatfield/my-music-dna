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
const toast = document.getElementById("toast");

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  window.setTimeout(() => toast.classList.remove("show"), 2500);
}

document.getElementById("demo-fill").addEventListener("click", () => {
  songInputs.forEach((input, index) => { input.value = demoSongs[index]; });
  showToast("Demo songs loaded");
});

document.getElementById("build-map").addEventListener("click", () => {
  const enteredSongs = songInputs.map(input => input.value.trim()).filter(Boolean);
  if (enteredSongs.length < 3) {
    showToast("Add at least three songs to build your map");
    return;
  }
  result.hidden = false;
  result.scrollIntoView({ behavior: "smooth", block: "start" });
});

document.getElementById("edit-songs").addEventListener("click", () => {
  setup.scrollIntoView({ behavior: "smooth", block: "start" });
});

document.querySelectorAll(".tab").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach(tab => {
      tab.classList.toggle("active", tab === button);
      tab.setAttribute("aria-selected", String(tab === button));
    });
    document.querySelectorAll(".tab-panel").forEach(panel => {
      const isActive = panel.id === `panel-${button.dataset.tab}`;
      panel.hidden = !isActive;
      panel.classList.toggle("active", isActive);
    });
  });
});

document.getElementById("share-map").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(window.location.href.split("#")[0] + "#result");
    showToast("Map link copied");
  } catch {
    showToast("Use your browser’s share or copy-link option");
  }
});

document.getElementById("open-first").addEventListener("click", () => {
  window.open("https://www.youtube.com/watch?v=ujNeHIo7oTE", "_blank", "noopener,noreferrer");
});

document.querySelectorAll(".map-node").forEach(node => {
  node.addEventListener("click", event => {
    if (event.target.closest("a")) return;
    const song = node.dataset.song;
    showToast(`${song} · source-backed connection details`);
  });
});
