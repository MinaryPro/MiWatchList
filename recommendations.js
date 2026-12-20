"use strict";

// Identité locale des suggestions. Les identifiants manuels désignent des fiches,
// pas des œuvres. Deux références distinctes du même service restent distinctes.
function recommendationIndex(fold, rows = []) {
  const ids = new Map(), names = new Map();
  function reference(row) {
    const source = String(row.source || "").trim().toLowerCase();
    const id = String(row.externalId ?? "").trim();
    return source && source !== "manual" && id ? JSON.stringify([row.category, source, id]) : "";
  }
  function titles(row) {
    const aliases = Array.isArray(row.aliases) ? row.aliases : [];
    return new Set([row.title, row.originalTitle, ...aliases].filter(t => typeof t === "string")
      .map(fold).filter(Boolean).map(t => row.category + ":" + t));
  }
  function add(row) {
    const id = reference(row);
    if (id) ids.set(id, row);
    for (const name of titles(row)) {
      if (!names.has(name)) names.set(name, []);
      names.get(name).push(row);
    }
  }
  function find(row) {
    const id = reference(row);
    if (id && ids.has(id)) return ids.get(id);
    for (const name of titles(row)) {
      for (const other of names.get(name) || []) {
        if (id && reference(other) && fold(row.source) === fold(other.source)) continue;
        if (row.year && other.year && String(row.year) !== String(other.year)) continue;
        return other;
      }
    }
  }
  rows.forEach(add);
  return {add, find};
}

function createRecommendations(items, fold, includeSeen) {
  let previous, library, abandoned, finished;
  function refresh() {
    const rows = items();
    if (previous === rows) return;
    previous = rows;
    library = recommendationIndex(fold, rows);
    abandoned = recommendationIndex(fold, rows.filter(x => x.status === "abandonne"));
    finished = recommendationIndex(fold, rows.filter(x => x.status === "termine"));
  }
  function known(row) {
    refresh();
    return library.find(row);
  }
  function eligible(row) {
    refresh();
    return !abandoned.find(row) && (includeSeen() || !finished.find(row));
  }
  function unique(rows) {
    const seen = recommendationIndex(fold);
    return rows.filter(row => {
      if (seen.find(row)) return false;
      seen.add(row);
      return true;
    });
  }
  return {known, eligible, unique};
}
