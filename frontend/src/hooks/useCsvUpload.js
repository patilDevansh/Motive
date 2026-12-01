import { useCallback, useEffect, useRef, useState } from "react";

// Shared upload flow for CSV imports (S2-05, reused by S2-06):
// client-side file checks, a single in-flight request, retry with the same
// file, and cancellation when the screen unmounts.

export function checkCsvFile(file) {
  if (!file) return "Choose a file to upload.";
  if (!/\.csv$/i.test(file.name || "")) return "Choose a .csv file.";
  if (file.size === 0) return "This file is empty.";
  return null;
}

export default function useCsvUpload(send) {
  const [file, setFile] = useState(null);
  const [fileError, setFileError] = useState(null);
  const [status, setStatus] = useState("idle"); // idle | pending | success | failed
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  const inFlight = useRef(false);
  const controller = useRef(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      controller.current?.abort();
    };
  }, []);

  const choose = useCallback((next) => {
    setFile(next || null);
    setFileError(next ? checkCsvFile(next) : null);
    setStatus("idle");
    setResult(null);
    setError(null);
  }, []);

  const submit = useCallback(async () => {
    if (inFlight.current) return; // never send a second request while one is pending
    const problem = checkCsvFile(file);
    if (problem) {
      setFileError(problem);
      return;
    }

    inFlight.current = true;
    const c = new AbortController();
    controller.current = c;
    setStatus("pending");
    setError(null);

    try {
      const data = await send(file, c.signal);
      if (!mounted.current || c.signal.aborted) return;
      setResult(data);
      setStatus("success");
    } catch (err) {
      if (!mounted.current || err?.name === "AbortError") return;
      setError(err);
      setStatus("failed");
    } finally {
      inFlight.current = false;
    }
  }, [file, send]);

  return {
    file,
    fileError,
    status,
    result,
    error,
    pending: status === "pending",
    choose,
    submit,
    retry: submit, // the same file is still selected, so a retry resends it
  };
}
