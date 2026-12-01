import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import EventUpload from "../src/components/EventUpload.jsx";
import { ImportError } from "../src/services/importApi.js";
import { eventErrorKind, uploadEvents } from "../src/services/eventImportApi.js";
import { deferred, jsonResponse } from "./fixtures/imports.js";
import { conflictingIdErrors, eventsCsv, eventsNoSkips, eventsSuccess, unknownProductErrors } from "./fixtures/events.js";

function setup(upload) {
  const user = userEvent.setup({ applyAccept: false });
  render(<EventUpload storeId="store-7" upload={upload} />);
  const input = screen.getByLabelText("Event CSV file");
  const button = () => screen.getByRole("button", { name: /upload events|uploading/i });
  return { user, input, button };
}

const rowsError = (body, status = 400) => {
  const errors = body.errors;
  return new ImportError(`${errors.length} rows have problems. Nothing was imported.`, { status, kind: "rows", errors });
};

describe("S3-06 event upload screen", () => {
  test("S3-06 AC1: template link downloads an event template with the agreed header", () => {
    render(<EventUpload upload={vi.fn()} />);
    const link = screen.getByRole("link", { name: "Download CSV template" });
    expect(link).toHaveAttribute("href", "/templates/event_template.csv");
    expect(link).toHaveAttribute("download");

    const header = readFileSync(join(__dirname, "../public/templates/event_template.csv"), "utf8").split(/\r?\n/)[0];
    expect(header).toBe("event_id,shopper_id,product_id,event,timestamp");
  });

  test("S3-06 AC2: a note says the catalog comes first and links to the catalog upload", () => {
    const upload = vi.fn();
    render(<EventUpload upload={upload} />);
    expect(screen.getByText(/Import your catalog first\. Events can only refer to products/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to catalog upload" })).toHaveAttribute("href", "#catalog-upload");
    expect(upload).not.toHaveBeenCalled();
  });

  test("S3-06 AC3: the button is disabled while pending and a double submit sends one request", async () => {
    const pending = deferred();
    const upload = vi.fn(() => pending.promise);
    const { user, input, button } = setup(upload);
    await user.upload(input, eventsCsv());

    const form = button().closest("form");
    act(() => {
      fireEvent.submit(form);
      fireEvent.submit(form);
    });

    expect(button()).toBeDisabled();
    expect(button()).toHaveTextContent("Uploading…");
    expect(upload).toHaveBeenCalledTimes(1);

    await act(async () => pending.resolve(eventsSuccess));
    expect(button()).not.toBeDisabled();
  });

  test("S3-06 AC4: success shows inserted and skipped counts and an analytics link", async () => {
    const upload = vi.fn().mockResolvedValue(eventsSuccess);
    const { user, input, button } = setup(upload);
    const file = eventsCsv();
    await user.upload(input, file);
    await user.click(button());

    expect(
      await screen.findByText("Added 120 events. Skipped 4 events that were already imported.")
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View product analytics" })).toHaveAttribute("href", "#analytics");
    expect(upload).toHaveBeenCalledWith("store-7", file, expect.any(AbortSignal));
  });

  test("S3-06 AC4: no skipped sentence when nothing was skipped", async () => {
    const { user, input, button } = setup(vi.fn().mockResolvedValue(eventsNoSkips));
    await user.upload(input, eventsCsv());
    await user.click(button());
    expect(await screen.findByText("Added 1 event.")).toBeInTheDocument();
    expect(screen.queryByText(/Skipped/)).not.toBeInTheDocument();
  });

  test("S3-06 AC5: unknown products are explained and point back to the catalog upload", async () => {
    const { user, input, button } = setup(vi.fn().mockRejectedValue(rowsError(unknownProductErrors)));
    await user.upload(input, eventsCsv());
    await user.click(button());

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Nothing was imported.");
    expect(alert).toHaveTextContent("Line 3 · product_id: This product isn't in your catalog.");
    expect(alert).toHaveTextContent("Line 8 · timestamp: Expected ISO 8601 with timezone");
    expect(alert).toHaveTextContent("Some events refer to products that aren't in your catalog.");
    expect(within(alert).getByRole("link", { name: "Upload your catalog first" })).toHaveAttribute(
      "href",
      "#catalog-upload"
    );
  });

  test("S3-06 AC6: conflicting event IDs are explained and the file is reported as rejected", async () => {
    const { user, input, button } = setup(vi.fn().mockRejectedValue(rowsError(conflictingIdErrors)));
    await user.upload(input, eventsCsv());
    await user.click(button());

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Line 5 · event_id: This event ID was already imported with different details.");
    expect(alert).toHaveTextContent("Line 6 · event_id: This event ID appears earlier in the file with different details.");
    expect(alert).toHaveTextContent("The whole file was rejected");
    expect(alert).not.toHaveTextContent("aren't in your catalog");
  });

  test("S3-06 AC7: Try again resends the same file and success replaces the error", async () => {
    const upload = vi
      .fn()
      .mockRejectedValueOnce(new ImportError("The import service responded with status 503.", { status: 503 }))
      .mockResolvedValueOnce(eventsSuccess);
    const { user, input, button } = setup(upload);
    const file = eventsCsv();
    await user.upload(input, file);
    await user.click(button());

    expect(await screen.findByRole("alert")).toHaveTextContent("status 503");
    await user.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByText(/Added 120 events\./)).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(upload).toHaveBeenCalledTimes(2);
    expect(upload.mock.calls[1][1]).toBe(file);
  });
});

describe("S3-06 uploadEvents contract", () => {
  test("S3-06 AC8: posts the raw CSV as text/csv and returns the counts", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, { ...eventsSuccess, extra: "ignored" }));
    vi.stubGlobal("fetch", fetchMock);
    const file = eventsCsv();

    await expect(uploadEvents("store 7", file)).resolves.toEqual(eventsSuccess);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/stores/store%207/events/import");
    expect(init.method).toBe("POST");
    expect(init.headers["Content-Type"]).toBe("text/csv");
    expect(init.body).toBe(file);
  });

  test("S3-06 AC8: a 400 response becomes row errors that the screen recognizes", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse(400, conflictingIdErrors)));
    const err = await uploadEvents("demo", eventsCsv()).catch((e) => e);
    expect(err.kind).toBe("rows");
    expect(err.errors.map(eventErrorKind)).toEqual(["conflicting_id", "conflicting_id"]);
    expect(eventErrorKind(unknownProductErrors.errors[0])).toBe("unknown_product");
    expect(eventErrorKind(unknownProductErrors.errors[1])).toBe(null);
  });
});
