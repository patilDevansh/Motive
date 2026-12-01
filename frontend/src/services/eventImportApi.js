// Event imports (S3-06), built on the shared CSV helpers from S2-05.
//
// Contract of the store import service (api/store.py, S2-04):
//   POST /stores/{storeId}/events/import   body: raw CSV text, Content-Type: text/csv
//   CSV header: event_id,shopper_id,product_id,event,timestamp
//   200 -> { inserted: number, skipped: number }   (identical event IDs are skipped)
//   400 -> { errors: [{ line, field, message }] }  (nothing is written)
//
// The service has no error codes, so the two problems the screen explains are
// recognized from their field and message:
//   field "product_id", message "Unknown product in store"
//   field "event_id",   message "Conflicting ID in file" / "Conflicting stored ID"

import { postCsv, readCounts } from "./importApi.js";

export const UNKNOWN_PRODUCT = "unknown_product";
export const CONFLICTING_ID = "conflicting_id";

export async function uploadEvents(storeId, file, signal) {
  const data = await postCsv(`/stores/${encodeURIComponent(storeId)}/events/import`, file, signal);
  return readCounts(data, ["inserted", "skipped"]);
}

export function eventErrorKind(e) {
  const message = String(e?.message || "");
  if (e?.field === "product_id" && /unknown product/i.test(message)) return UNKNOWN_PRODUCT;
  if (e?.field === "event_id" && /conflicting/i.test(message)) return CONFLICTING_ID;
  return null;
}

// Plain-language explanation for one rejected event row.
export function describeEventError(e) {
  const kind = eventErrorKind(e);
  if (kind === UNKNOWN_PRODUCT) return "This product isn't in your catalog.";
  if (kind === CONFLICTING_ID) {
    return /in file/i.test(e.message)
      ? "This event ID appears earlier in the file with different details."
      : "This event ID was already imported with different details.";
  }
  return e?.message || "Invalid value.";
}
