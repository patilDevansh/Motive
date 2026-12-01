// Store data imports (S2-05, S2-06).
//
// Contract of the store import service (api/store.py, S2-03 and S2-04):
//
//   POST /stores/{storeId}/catalog/import   body: raw CSV text, Content-Type: text/csv
//   200 -> { inserted: number, updated: number }
//   400 -> { errors: [{ line, field, message }] }   (nothing is written)
//
// Every detail of that contract lives in this file, so the screens never need to
// change if it moves.

export class ImportError extends Error {
  constructor(message, { status = 0, kind = "api", errors = [] } = {}) {
    super(message);
    this.name = "ImportError";
    this.status = status; // 0 = no response
    this.kind = kind; // network | api | unexpected | rows
    this.errors = errors; // row-level problems when kind === "rows"
  }
}

function rowErrorsFrom(data) {
  const list = data?.errors ?? data?.detail?.errors;
  return Array.isArray(list) ? list : null;
}

function plural(n, one, many) {
  return `${n} ${n === 1 ? one : many}`;
}

export async function postCsv(url, file, signal) {
  let response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "text/csv" },
      body: file,
      signal,
    });
  } catch (err) {
    if (err?.name === "AbortError") throw err;
    throw new ImportError("We couldn't reach the import service. Check your connection and try again.", {
      kind: "network",
    });
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (response.ok) {
    if (!data || typeof data !== "object") {
      throw new ImportError("The import service sent a response Motive couldn't read.", {
        status: response.status,
        kind: "unexpected",
      });
    }
    return data;
  }

  const errors = rowErrorsFrom(data);
  if (response.status === 400 && errors && errors.length) {
    const rows = new Set(errors.map((e) => e?.line)).size; // one row can have several problems
    throw new ImportError(`${plural(rows, "row has", "rows have")} problems. Nothing was imported.`, {
      status: response.status,
      kind: "rows",
      errors,
    });
  }

  const detail =
    typeof data?.detail === "string" ? data.detail : `The import service responded with status ${response.status}.`;
  throw new ImportError(detail, { status: response.status, kind: "api" });
}

// Returns the named counts as numbers, or throws if the response lacks them.
export function readCounts(data, keys) {
  const counts = {};
  for (const key of keys) {
    const value = data?.[key];
    if (typeof value !== "number" || !Number.isFinite(value)) {
      throw new ImportError("The import service sent a response Motive couldn't read.", { kind: "unexpected" });
    }
    counts[key] = value;
  }
  return counts;
}

export async function uploadCatalog(storeId, file, signal) {
  const data = await postCsv(`/stores/${encodeURIComponent(storeId)}/catalog/import`, file, signal);
  return readCounts(data, ["inserted", "updated"]);
}
