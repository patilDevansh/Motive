import { useCallback, useId } from "react";
import useCsvUpload from "../hooks/useCsvUpload.js";
import { uploadCatalog } from "../services/importApi.js";
import ImportFailure from "./ImportResults.jsx";

export const CATALOG_TEMPLATE_URL = "/templates/catalog_template.csv";

const word = (n) => (n === 1 ? "product" : "products");

export function catalogSummary({ inserted, updated }) {
  return `Imported ${inserted} new ${word(inserted)} and updated ${updated} existing ${word(updated)}.`;
}

export default function CatalogUpload({ storeId = "demo", upload = uploadCatalog }) {
  const inputId = useId();
  const hintId = useId();
  const send = useCallback((file, signal) => upload(storeId, file, signal), [upload, storeId]);
  const { fileError, status, result, error, pending, choose, submit, retry } = useCsvUpload(send);

  const onSubmit = (e) => {
    e.preventDefault();
    submit();
  };

  return (
    <article id="catalog-upload" className="import-card" aria-labelledby={`${inputId}-title`}>
      <header className="import-card-head">
        <span className="import-step">Step 1</span>
        <h3 id={`${inputId}-title`} className="import-card-title">
          Upload your catalog
        </h3>
        <p className="import-card-text">
          One row per product. Re-uploading a product ID updates that product instead of adding a copy.
        </p>
        <a className="import-template" href={CATALOG_TEMPLATE_URL} download>
          Download CSV template
        </a>
      </header>

      <form className="import-form" onSubmit={onSubmit} noValidate>
        <label className="field-label" htmlFor={inputId}>
          Catalog CSV file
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
          Columns: product_id, name, category, price, currency, available, url
        </p>
        {fileError && <p className="field-error">{fileError}</p>}

        <button type="submit" className="btn-primary btn-md import-submit" disabled={pending}>
          {pending ? "Uploading…" : "Upload catalog"}
        </button>
      </form>

      <div className="import-outcome">
        {pending && (
          <p className="import-pending" role="status">
            Importing your catalog…
          </p>
        )}
        {status === "success" && result && (
          <div className="import-success" role="status">
            <p className="import-success-text">{catalogSummary(result)}</p>
            <a className="btn-secondary btn-sm" href="#catalog">
              View catalog
            </a>
          </div>
        )}
        {status === "failed" && <ImportFailure error={error} onRetry={retry} />}
      </div>
    </article>
  );
}
