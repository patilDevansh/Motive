import CatalogUpload from "./CatalogUpload.jsx";
import EventUpload from "./EventUpload.jsx";
import "./import.css";

export default function ImportPage({ storeId = "demo" }) {
  return (
    <section id="import" className="import-section" aria-labelledby="import-title">
      <div className="wrap">
        <div className="import-intro">
          <h2 id="import-title" className="section-title">
            Bring your store
          </h2>
          <p>
            Upload your product catalog, then your shopper events, and Motive will recommend from your own
            products. Files are checked row by row, and nothing is saved from a file that has errors.
          </p>
        </div>
        <div className="import-grid">
          <CatalogUpload storeId={storeId} />
          <EventUpload storeId={storeId} />
        </div>
      </div>
    </section>
  );
}
