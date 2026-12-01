// Response fixtures for store data imports (S2-05, S2-06).
// They follow the contract documented in src/services/importApi.js.

export const csvFile = (name = "catalog.csv", text = "product_id,name\nSKU-1,Shoe\n") =>
  new File([text], name, { type: "text/csv" });

export const catalogSuccess = { inserted: 12, updated: 3 };
export const catalogSingular = { inserted: 1, updated: 1 };

export const catalogRowErrors = {
  errors: [
    { line: 4, field: "price", message: "Expected finite nonnegative decimal" },
    { line: 9, field: "product_id", message: "Must not be blank" },
  ],
};

// A deferred promise so a test can hold an upload "in flight".
export function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

export function jsonResponse(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
