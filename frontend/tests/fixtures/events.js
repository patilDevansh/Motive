// Response fixtures for event imports (S3-06).
// They copy the responses of the S2-04 import service (src/event_store.py).

export const eventsCsv = () =>
  new File(["event_id,shopper_id,product_id,event,timestamp\nEV-1,s-1,SKU-1,view,2026-10-01T14:30:00-07:00\n"], "events.csv", {
    type: "text/csv",
  });

export const eventsSuccess = { inserted: 120, skipped: 4 };
export const eventsNoSkips = { inserted: 1, skipped: 0 };

export const unknownProductErrors = {
  errors: [
    { line: 3, field: "product_id", message: "Unknown product in store" },
    { line: 8, field: "timestamp", message: "Expected ISO 8601 with timezone" },
  ],
};

export const conflictingIdErrors = {
  errors: [
    { line: 5, field: "event_id", message: "Conflicting stored ID" },
    { line: 6, field: "event_id", message: "Conflicting ID in file" },
  ],
};
