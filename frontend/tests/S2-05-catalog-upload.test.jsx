import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import CatalogUpload from "../src/components/CatalogUpload.jsx";
import { ImportError, uploadCatalog } from "../src/services/importApi.js";
import { catalogRowErrors, catalogSingular, catalogSuccess, csvFile, deferred, jsonResponse } from "./fixtures/imports.js";

function setup(upload) {
  const user = userEvent.setup({ applyAccept: false });
  render(<CatalogUpload storeId="store-7" upload={upload} />);
  const input = screen.getByLabelText("Catalog CSV file");
  const button = () => screen.getByRole("button", { name: /upload catalog|uploading/i });
  return { user, input, button };
}

describe("S2-05 catalog upload screen", () => {
  test("S2-05 AC1: template link downloads a catalog template with the agreed header", () => {
    render(<CatalogUpload upload={vi.fn()} />);
    const link = screen.getByRole("link", { name: "Download CSV template" });
    expect(link).toHaveAttribute("href", "/templates/catalog_template.csv");
    expect(link).toHaveAttribute("download");

    const path = join(__dirname, "../public/templates/catalog_template.csv");
    const header = readFileSync(path, "utf8").split(/\r?\n/)[0];
    expect(header).toBe("product_id,name,category,price,currency,available,url");
  });

  test("S2-05 AC2: a non-CSV file is rejected before upload", async () => {
    const upload = vi.fn();
    const { user, input, button } = setup(upload);
    await user.upload(input, new File(["x"], "catalog.xlsx", { type: "application/vnd.ms-excel" }));
    expect(screen.getByText("Choose a .csv file.")).toBeInTheDocument();
    await user.click(button());
    expect(upload).not.toHaveBeenCalled();
  });

  test("S2-05 AC2: an empty CSV file is rejected before upload", async () => {
    const upload = vi.fn();
    const { user, input, button } = setup(upload);
    await user.upload(input, new File([], "catalog.csv", { type: "text/csv" }));
    expect(screen.getByText("This file is empty.")).toBeInTheDocument();
    await user.click(button());
    expect(upload).not.toHaveBeenCalled();
  });

  test("S2-05 AC3: the button is disabled while pending and a double submit sends one request", async () => {
    const pending = deferred();
    const upload = vi.fn(() => pending.promise);
    const { user, input, button } = setup(upload);
    await user.upload(input, csvFile());

    const form = button().closest("form");
    act(() => {
      fireEvent.submit(form);
      fireEvent.submit(form);
    });

    expect(button()).toBeDisabled();
    expect(button()).toHaveTextContent("Uploading…");
    expect(input).toBeDisabled();
    expect(upload).toHaveBeenCalledTimes(1);

    await act(async () => pending.resolve(catalogSuccess));
    expect(button()).not.toBeDisabled();
  });

  test("S2-05 AC4: a successful upload shows counts from the response and a catalog link", async () => {
    const upload = vi.fn().mockResolvedValue(catalogSuccess);
    const { user, input, button } = setup(upload);
    const file = csvFile();
    await user.upload(input, file);
    await user.click(button());

    expect(await screen.findByText("Imported 12 new products and updated 3 existing products.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View catalog" })).toHaveAttribute("href", "#catalog");
    expect(upload).toHaveBeenCalledWith("store-7", file, expect.any(AbortSignal));
  });

  test("S2-05 AC4: counts of one use the singular", async () => {
    const { user, input, button } = setup(vi.fn().mockResolvedValue(catalogSingular));
    await user.upload(input, csvFile());
    await user.click(button());
    expect(await screen.findByText("Imported 1 new product and updated 1 existing product.")).toBeInTheDocument();
  });

  test("S2-05 AC5: row errors list line, field and message and say nothing was imported", async () => {
    const err = new ImportError("2 rows have problems. Nothing was imported.", {
      status: 400,
      kind: "rows",
      errors: catalogRowErrors.errors,
    });
    const { user, input, button } = setup(vi.fn().mockRejectedValue(err));
    await user.upload(input, csvFile());
    await user.click(button());

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Nothing was imported.");
    expect(alert).toHaveTextContent("Line 4 · price: Expected finite nonnegative decimal");
    expect(alert).toHaveTextContent("Line 9 · product_id: Must not be blank");
    expect(screen.queryByRole("link", { name: "View catalog" })).not.toBeInTheDocument();
  });

  test("S2-05 AC5: long error lists show the first 20 rows and a remainder count", async () => {
    const errors = Array.from({ length: 23 }, (_, i) => ({ line: i + 2, field: "price", message: "must be a number" }));
    const err = new ImportError("23 rows have problems. Nothing was imported.", { status: 400, kind: "rows", errors });
    const { user, input, button } = setup(vi.fn().mockRejectedValue(err));
    await user.upload(input, csvFile());
    await user.click(button());

    const alert = await screen.findByRole("alert");
    expect(alert.querySelectorAll("li")).toHaveLength(20);
    expect(alert).toHaveTextContent("…and 3 more.");
  });

  test("S2-05 AC6: Try again resends the same file and success replaces the error", async () => {
    const upload = vi
      .fn()
      .mockRejectedValueOnce(new ImportError("We couldn't reach the import service.", { kind: "network" }))
      .mockResolvedValueOnce(catalogSuccess);
    const { user, input, button } = setup(upload);
    const file = csvFile();
    await user.upload(input, file);
    await user.click(button());

    expect(await screen.findByRole("alert")).toHaveTextContent("We couldn't reach the import service.");
    await user.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByText(/Imported 12 new products/)).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(upload).toHaveBeenCalledTimes(2);
    expect(upload.mock.calls[1][1]).toBe(file);
  });
});

describe("S2-05 uploadCatalog contract", () => {
  test("S2-05 AC7: posts the raw CSV as text/csv to the store's catalog endpoint", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, catalogSuccess));
    vi.stubGlobal("fetch", fetchMock);
    const file = csvFile();

    await expect(uploadCatalog("store 7", file)).resolves.toEqual(catalogSuccess);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/stores/store%207/catalog/import");
    expect(init.method).toBe("POST");
    expect(init.headers["Content-Type"]).toBe("text/csv");
    expect(init.body).toBe(file);
  });

  test("S2-05 AC7: a 400 response with errors becomes row errors", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse(400, catalogRowErrors)));
    const err = await uploadCatalog("demo", csvFile()).catch((e) => e);
    expect(err).toBeInstanceOf(ImportError);
    expect(err.kind).toBe("rows");
    expect(err.errors).toEqual(catalogRowErrors.errors);
    expect(err.message).toBe("2 rows have problems. Nothing was imported.");
  });

  test("S2-05 AC7: several problems on one row count as one row", async () => {
    const errors = [
      { line: 2, field: "price", message: "Expected finite nonnegative decimal" },
      { line: 2, field: "currency", message: "Expected three uppercase ASCII letters" },
    ];
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse(400, { errors })));
    const err = await uploadCatalog("demo", csvFile()).catch((e) => e);
    expect(err.message).toBe("1 row has problems. Nothing was imported.");
    expect(err.errors).toHaveLength(2);
  });

  test("S2-05 AC7: other failures are not treated as row errors", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse(500, { detail: "Database unavailable" })));
    const serverErr = await uploadCatalog("demo", csvFile()).catch((e) => e);
    expect(serverErr.kind).toBe("api");
    expect(serverErr.message).toBe("Database unavailable");

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse(422, { detail: [{ msg: "bad body" }] })));
    const validationErr = await uploadCatalog("demo", csvFile()).catch((e) => e);
    expect(validationErr.kind).toBe("api");

    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    const netErr = await uploadCatalog("demo", csvFile()).catch((e) => e);
    expect(netErr.kind).toBe("network");

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse(200, { imported: 1, updated: 0 })));
    const badBody = await uploadCatalog("demo", csvFile()).catch((e) => e);
    expect(badBody.kind).toBe("unexpected");
  });
});
