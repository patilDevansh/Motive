// Shared failure display for CSV imports (S2-05, reused by S2-06).

const MAX_ROWS = 20;

export function RowErrorList({ errors, describe }) {
  const shown = errors.slice(0, MAX_ROWS);
  const hidden = errors.length - shown.length;
  return (
    <>
      <ul className="import-rows">
        {shown.map((e, i) => (
          <li key={`${e.line ?? "?"}-${e.field ?? "?"}-${i}`}>
            <span className="import-row-loc">
              Line {e.line ?? "?"} · {e.field || "row"}:
            </span>{" "}
            {describe ? describe(e) : e.message || "Invalid value."}
          </li>
        ))}
      </ul>
      {hidden > 0 && <p className="import-more">…and {hidden} more.</p>}
    </>
  );
}

export default function ImportFailure({ error, onRetry, describe, children }) {
  const rows = error?.kind === "rows";
  return (
    <div className="error-state import-failure" role="alert">
      <div className="error-body">
        <p className="error-title">{rows ? "The file wasn't imported" : "The upload didn't finish"}</p>
        <p className="error-text">{error?.message || "Something went wrong."}</p>
        {children}
        {rows ? (
          <>
            <RowErrorList errors={error.errors} describe={describe} />
            <p className="error-hint">Fix these rows, choose the corrected file, and upload again.</p>
          </>
        ) : (
          <button type="button" className="btn-secondary btn-sm" onClick={onRetry}>
            Try again
          </button>
        )}
      </div>
    </div>
  );
}
