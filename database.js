(function () {
  const db = new Dexie("BrainSyncDB");
  db.version(1).stores({
    notes: "++id, title, updatedAt",
  });

  window.BrainSyncDB = db;
})();
