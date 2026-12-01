import { useCallback, useId } from "react";
import useCsvUpload from "../hooks/useCsvUpload.js";
import { CONFLICTING_ID, UNKNOWN_PRODUCT, describeEventError, eventErrorKind, uploadEvents } from "../services/eventImportApi.js";
import ImportFailure from "./ImportResults.jsx";

export const EVENT_TEMPLATE_URL = "/templates/event_template.csv";

const events = (n) => `${n} ${n === 1 ? "event" : "events"}`;

export function eventSummary({ inserted, skipped }) {
  const added = `Added ${events(inserted)}.`;
  if (!skipped) return added;
  return `${added} Skipped ${events(skipped)} that ${skipped === 1 ? "was" : "were"} already imported.`;
}

function EventErrorHints({ errors }) {
  const codes = new Set(errors.map(eventErrorKind));
  return (
    <>
      {codes.has(UNKNOWN_PRODUCT) && (
        <p className="import-hint">
          Some events refer to products that aren't in your catalog.{" "}
          <a href="#catalog-upload">Upload your catalog first</a>, then upload this file again.
        </p>
      )}
      {codes.has(CONFLICTING_ID) && (
        <p className="import-hint">
          Each event needs its own ID. The whole file was rejected so no events were mixed up.
        </p>
      )}
    </>
  );
}

export default function EventUpload({ storeId = "demo", upload = uploadEvents }) {
  const inputId = useId();
  const hintId = useId();
  const send = useCallback((file, signal) => upload(storeId, file, signal), [upload, storeId]);
  const { fileError, status, result, error, pending, choose, submit, retry } = useCsvUpload(send);

  const onSubmit = (e) => {
    e.preventDefault();
    submit();
  };

  return (
    <article id="event-upload" className="import-card" aria-labelledby={`${inputId}-title`}>
      <header className="import-card-head">
        <span className="import-step">Step 2</span>
        <h3 id={`${inputId}-title`} className="import-card-title">
          Upload shopper events
        </h3>
        <p className="import-card-text">
          One row per view, cart addition or purchase. Uploading the same file twice won't double-count anything.
        </p>
        <a className="import-template" href={EVENT_TEMPLATE_URL} download>
          Download CSV template
        </a>
      </header>

      <p className="import-note">
        Import your catalog first. Events can only refer to products that are already in your catalog.{" "}
        <a href="#catalog-upload">Go to catalog upload</a>
      </p>

      <form className="import-form" onSubmit={onSubmit} noValidate>
        <label className="field-label" htmlFor={inputId}>
          Event CSV file
        </label>
        <input
          id={inputId}
          className="import-file"
          type="file"
          accept=".csv,text/csv"
          disabled={pending}
          aria-describedby={hintId}
          aria-invalid={fileError ? "true" : undefined}
          onChange={(e) => choose(e.target.files?.[0])}
        />
        <p id={hintId} className="field-hint">
          The event column is view, cart or purchase. Timestamps include a timezone offset, like 2026-10-01T14:30:00-07:00.
        </p>
        {fileError && <p className="field-error">{fileError}</p>}

        <button type="submit" className="btn-primary btn-md import-submit" disabled={pending}>
          {pending ? "Uploading…" : "Upload events"}
        </button>
      </form>

      <div className="import-outcome">
        {pending && (
          <p className="import-pending" role="status">
            Importing your events…
          </p>
        )}
        {status === "success" && result && (
          <div className="import-success" role="status">
            <p className="import-success-text">{eventSummary(result)}</p>
            <a className="btn-secondary btn-sm" href="#analytics">
              View product analytics
            </a>
          </div>
        )}
        {status === "failed" && (
          <ImportFailure error={error} onRetry={retry} describe={describeEventError}>
            {error?.kind === "rows" && <EventErrorHints errors={error.errors} />}
          </ImportFailure>
        )}
      </div>
    </article>
  );
}
