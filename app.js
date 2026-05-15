(function () {
  const db = window.BrainSyncDB;

  const noteList = document.getElementById("noteList");
  const noteTitle = document.getElementById("noteTitle");
  const noteContent = document.getElementById("noteContent");
  const linkSelect = document.getElementById("linkSelect");
  const newNoteBtn = document.getElementById("newNoteBtn");
  const searchInput = document.getElementById("searchInput");
  const noteCount = document.getElementById("noteCount");
  const wordCount = document.getElementById("wordCount");
  const charCount = document.getElementById("charCount");
  const saveState = document.getElementById("saveState");
  const saveNoteBtn = document.getElementById("saveNoteBtn");
  const deleteNoteBtn = document.getElementById("deleteNoteBtn");
  const statusMessage = document.getElementById("statusMessage");
  const networkContainer = document.getElementById("network");
  const graphFitBtn = document.getElementById("graphFitBtn");
  const graphStabilizeBtn = document.getElementById("graphStabilizeBtn");

  let currentNoteId = null;
  let network = null;
  let shouldFitGraph = true;
  let autosaveTimer = null;
  let hasUnsavedChanges = false;
  let cachedNotes = [];

  const nodes = new vis.DataSet([]);
  const edges = new vis.DataSet([]);

  function setStatus(message) {
    statusMessage.textContent = message;
  }

  function setSaveState(message, isActive = false) {
    saveState.textContent = message;
    saveState.classList.toggle("is-active", isActive);
  }

  function formatDate(timestamp) {
    const date = new Date(timestamp);
    return date.toLocaleString();
  }

  async function getNotes() {
    return db.notes.orderBy("updatedAt").reverse().toArray();
  }

  function updateNoteCount(filtered, total) {
    if (filtered === total) {
      noteCount.textContent = `${total} notes`;
    } else {
      noteCount.textContent = `${filtered} of ${total} notes`;
    }
  }

  function updateEditorStats() {
    const content = noteContent.value.trim();
    const words = content ? content.split(/\s+/).length : 0;
    const chars = noteTitle.value.trim().length + content.length;
    wordCount.textContent = `${words} words`;
    charCount.textContent = `${chars} chars`;
  }

  function getSelectedLinks() {
    return Array.from(linkSelect.selectedOptions).map((option) => option.value);
  }

  function clearEditor() {
    currentNoteId = null;
    noteTitle.value = "";
    noteContent.value = "";
    updateEditorStats();
    setSaveState("Not saved");
    hasUnsavedChanges = false;
    setStatus("Ready to capture a new idea.");
    renderLinkOptions([]);
    highlightActiveCard();
  }

  function highlightActiveCard() {
    document.querySelectorAll(".note-card").forEach((card) => {
      const isActive = Number(card.dataset.id) === currentNoteId;
      card.classList.toggle("active", isActive);
    });
  }

  function renderEmptyState() {
    noteList.innerHTML = "";
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = "No ideas yet. Start by creating your first note.";
    noteList.appendChild(empty);
  }

  function renderNotesList(notes, totalCount) {
    if (!notes.length) {
      noteList.innerHTML = "";
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = totalCount
        ? "No matching ideas. Try another search."
        : "No ideas yet. Start by creating your first note.";
      noteList.appendChild(empty);
      updateNoteCount(0, totalCount);
      return;
    }

    noteList.innerHTML = "";
    notes.forEach((note) => {
      const card = document.createElement("div");
      card.className = "note-card";
      card.dataset.id = note.id;

      const title = document.createElement("h3");
      title.textContent = note.title || "Untitled";

      const snippet = document.createElement("div");
      snippet.className = "snippet";
      const summary = (note.content || "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 80);
      snippet.textContent = summary || "No details yet.";

      const meta = document.createElement("p");
      meta.textContent = `Updated ${formatDate(note.updatedAt)}`;

      const metaRow = document.createElement("div");
      metaRow.className = "card-meta";

      const linkBadge = document.createElement("span");
      linkBadge.className = "badge";
      linkBadge.innerHTML = `<i class="fa-solid fa-share-nodes"></i> ${
        (note.links || []).length
      } links`;

      metaRow.appendChild(meta);
      metaRow.appendChild(linkBadge);

      card.appendChild(title);
      card.appendChild(snippet);
      card.appendChild(metaRow);

      card.addEventListener("click", () => loadNote(note.id));

      noteList.appendChild(card);
    });

    updateNoteCount(notes.length, totalCount);

    highlightActiveCard();
  }

  function renderLinkOptions(notes, selectedLinks = []) {
    linkSelect.innerHTML = "";
    if (!notes.length) {
      const option = document.createElement("option");
      option.textContent = "No other notes yet";
      option.disabled = true;
      linkSelect.appendChild(option);
      return;
    }

    notes.forEach((note) => {
      const option = document.createElement("option");
      option.value = String(note.id);
      option.textContent = note.title || `Untitled #${note.id}`;
      option.selected = selectedLinks.includes(String(note.id));
      linkSelect.appendChild(option);
    });
  }

  async function loadNote(id) {
    const note = await db.notes.get(id);
    if (!note) {
      setStatus("Note not found.");
      return;
    }

    currentNoteId = note.id;
    noteTitle.value = note.title || "";
    noteContent.value = note.content || "";

    const allNotes = await getNotes();
    const otherNotes = allNotes.filter((item) => item.id !== note.id);
    renderLinkOptions(otherNotes, note.links || []);

    highlightActiveCard();
    updateEditorStats();
    setSaveState("Saved", true);
    setStatus("Loaded note and linked ideas.");
    focusGraph(note.id);
  }

  async function saveNote(isAutosave = false) {
    const title = noteTitle.value.trim();
    const content = noteContent.value.trim();
    const links = getSelectedLinks();
    const updatedAt = Date.now();

    if (!title && !content) {
      if (!isAutosave) {
        setStatus("Add a title or content before saving.");
      }
      return;
    }

    if (currentNoteId) {
      await db.notes.update(currentNoteId, {
        title,
        content,
        links,
        updatedAt,
      });
      setStatus(isAutosave ? "Autosaved." : "Note updated.");
    } else {
      currentNoteId = await db.notes.add({
        title,
        content,
        links,
        updatedAt,
      });
      setStatus(isAutosave ? "Autosaved new note." : "New note saved.");
    }

    hasUnsavedChanges = false;
    setSaveState("Saved", true);

    await refreshUI();
    await loadNote(currentNoteId);
  }

  async function deleteNote() {
    if (!currentNoteId) {
      setStatus("Select a note to delete.");
      return;
    }

    const deleteId = currentNoteId;
    await db.notes.delete(deleteId);

    const notes = await getNotes();
    await Promise.all(
      notes.map((note) => {
        const sanitized = (note.links || []).filter(
          (linkId) => String(linkId) !== String(deleteId)
        );
        if (sanitized.length !== (note.links || []).length) {
          return db.notes.update(note.id, { links: sanitized });
        }
        return Promise.resolve();
      })
    );

    setStatus("Note deleted.");
    clearEditor();
    await refreshUI();
  }

  function buildGraph(notes) {
    const nodeData = [];
    const edgeData = [];
    const seenEdges = new Set();

    notes.forEach((note) => {
      nodeData.push({
        id: String(note.id),
        label: note.title || `Idea #${note.id}`,
        color: {
          background: "#8b5cf6",
          border: "#6d28d9",
          highlight: {
            background: "#22d3ee",
            border: "#0ea5e9",
          },
        },
        font: { color: "#0f172a", face: "Space Grotesk" },
        shape: "dot",
        size: 18,
      });

      (note.links || []).forEach((linkId) => {
        const from = String(note.id);
        const to = String(linkId);
        if (!to) return;
        const edgeKey = `${from}-${to}`;
        if (!seenEdges.has(edgeKey)) {
          edgeData.push({
            id: edgeKey,
            from,
            to,
            color: { color: "#94a3b8" },
            width: 2,
            arrows: { to: { enabled: true, scaleFactor: 0.6 } },
          });
          seenEdges.add(edgeKey);
        }
      });
    });

    nodes.clear();
    edges.clear();
    nodes.add(nodeData);
    edges.add(edgeData);
  }

  function applyGraphHighlight(noteId) {
    const updatesNodes = [];
    const updatesEdges = [];
    const activeId = noteId ? String(noteId) : null;
    const connected = new Set(activeId ? [activeId] : []);

    edges.forEach((edge) => {
      const isConnected = activeId && (edge.from === activeId || edge.to === activeId);
      if (isConnected) {
        connected.add(edge.from);
        connected.add(edge.to);
        updatesEdges.push({
          id: edge.id,
          color: { color: "#22d3ee" },
          width: 3,
        });
      } else {
        updatesEdges.push({
          id: edge.id,
          color: { color: activeId ? "rgba(148, 163, 184, 0.35)" : "#94a3b8" },
          width: activeId ? 1 : 2,
        });
      }
    });

    nodes.forEach((node) => {
      if (!activeId) {
        updatesNodes.push({
          id: node.id,
          size: 18,
          color: {
            background: "#8b5cf6",
            border: "#6d28d9",
            highlight: { background: "#22d3ee", border: "#0ea5e9" },
          },
        });
        return;
      }

      if (node.id === activeId) {
        updatesNodes.push({
          id: node.id,
          size: 26,
          color: { background: "#fbbf24", border: "#f59e0b" },
        });
      } else if (connected.has(node.id)) {
        updatesNodes.push({
          id: node.id,
          size: 20,
          color: { background: "#22d3ee", border: "#0ea5e9" },
        });
      } else {
        updatesNodes.push({
          id: node.id,
          size: 16,
          color: { background: "#475569", border: "#334155" },
        });
      }
    });

    nodes.update(updatesNodes);
    edges.update(updatesEdges);
  }

  function initNetwork() {
    const data = { nodes, edges };
    const options = {
      physics: {
        enabled: true,
        stabilization: { iterations: 120 },
      },
      nodes: {
        borderWidth: 0,
        shadow: {
          enabled: true,
          color: "rgba(0,0,0,0.25)",
          size: 12,
          x: 4,
          y: 4,
        },
      },
      edges: {
        smooth: {
          type: "dynamic",
          roundness: 0.5,
        },
      },
      interaction: {
        hover: true,
        dragView: true,
        zoomView: true,
      },
      layout: {
        improvedLayout: true,
      },
    };

    network = new vis.Network(networkContainer, data, options);
    network.on("click", (params) => {
      if (params.nodes.length) {
        loadNote(Number(params.nodes[0]));
      }
    });
    network.on("dragEnd", () => {
      shouldFitGraph = false;
    });
    network.on("zoom", () => {
      shouldFitGraph = false;
    });
  }

  function focusGraph(noteId) {
    if (!network || !noteId) return;
    const id = String(noteId);
    network.selectNodes([id]);
    network.focus(id, { scale: 1.2, animation: true });
    applyGraphHighlight(noteId);
  }

  function scheduleAutosave() {
    const hasContent = noteTitle.value.trim() || noteContent.value.trim();
    if (!hasContent) {
      hasUnsavedChanges = false;
      setSaveState("Not saved");
      return;
    }
    hasUnsavedChanges = true;
    setSaveState("Unsaved", true);
    clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(() => {
      if (!hasUnsavedChanges) return;
      saveNote(true);
    }, 900);
  }

  function applySearch(notes) {
    const term = searchInput.value.trim().toLowerCase();
    if (!term) return notes;
    return notes.filter((note) => {
      const haystack = `${note.title || ""} ${note.content || ""}`.toLowerCase();
      return haystack.includes(term);
    });
  }

  async function refreshUI() {
    cachedNotes = await getNotes();
    const filtered = applySearch(cachedNotes);
    renderNotesList(filtered, cachedNotes.length);
    renderLinkOptions(
      currentNoteId
        ? cachedNotes.filter((note) => note.id !== currentNoteId)
        : cachedNotes,
      getSelectedLinks()
    );
    buildGraph(cachedNotes);
    applyGraphHighlight(currentNoteId);

    if (network && shouldFitGraph) {
      network.fit({ animation: true });
    }
  }

  newNoteBtn.addEventListener("click", () => {
    clearEditor();
    refreshUI();
  });

  saveNoteBtn.addEventListener("click", () => saveNote(false));
  deleteNoteBtn.addEventListener("click", deleteNote);
  graphFitBtn.addEventListener("click", () => {
    if (!network) return;
    shouldFitGraph = true;
    network.fit({ animation: true });
  });
  graphStabilizeBtn.addEventListener("click", () => {
    if (!network) return;
    network.stabilize(120);
  });

  [noteTitle, noteContent].forEach((input) => {
    input.addEventListener("input", () => {
      updateEditorStats();
      scheduleAutosave();
    });
  });

  linkSelect.addEventListener("change", () => {
    scheduleAutosave();
  });

  searchInput.addEventListener("input", () => {
    renderNotesList(applySearch(cachedNotes), cachedNotes.length);
  });

  document.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
      event.preventDefault();
      saveNote(false);
    }
  });

  document.addEventListener("DOMContentLoaded", async () => {
    initNetwork();
    clearEditor();
    await refreshUI();
  });
})();
