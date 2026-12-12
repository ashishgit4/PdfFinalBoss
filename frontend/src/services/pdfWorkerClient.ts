export type WorkerRequest =
  | { type: "files"; files: File[] }
  | { type: "inspect"; requestId: number }
  | { type: "edit"; requestId: number; tool: string; values: Record<string, string> };

export type WorkerResponse =
  | { requestId: number; type: "progress"; fraction: number }
  | { requestId: number; type: "fields"; fields: string[] }
  | { requestId: number; type: "result"; result: { blob: Blob; ext: string } }
  | { requestId: number; type: "error"; message: string };

const renderedEdits = new Set(["tables", "images", "blank", "links", "compare", "compress", "target", "grayscale", "redact", "qr"]);
export function canRunInWorker(tool: string) {
  return typeof Worker !== "undefined" && !renderedEdits.has(tool);
}

export function openPdfWorker(files: File[]) {
  const worker = new Worker(new URL("./pdfEdit.worker.ts", import.meta.url), { type: "module" });
  type Outcome = Extract<WorkerResponse, { type: "fields" | "result" }>;
  const pending = new Map<number, {
    resolve: (response: Outcome) => void;
    reject: (error: Error) => void;
    progress?: (fraction: number) => void;
  }>();
  let sequence = 0;
  let closed = false;

  function close(reason = new DOMException("Cancelled", "AbortError")) {
    if (closed) return;
    closed = true;
    worker.terminate();
    for (const task of pending.values()) task.reject(reason);
    pending.clear();
  }
  worker.onmessage = ({ data }: MessageEvent<WorkerResponse>) => {
    const task = pending.get(data.requestId);
    if (!task) return;
    if (data.type === "progress") { task.progress?.(data.fraction); return; }
    pending.delete(data.requestId);
    if (data.type === "error") task.reject(new Error(data.message));
    else task.resolve(data);
  };
  worker.onerror = () => close(new DOMException("The PDF worker could not start.", "OperationError"));
  worker.postMessage({ type: "files", files } satisfies WorkerRequest);

  function request(message: Exclude<WorkerRequest, {type: "files"}>, progress?: (fraction: number) => void) {
    return new Promise<Outcome>((resolve, reject) => {
      if (closed) { reject(new DOMException("The PDF worker is closed.", "OperationError")); return; }
      pending.set(message.requestId, { resolve, reject, progress });
      worker.postMessage(message);
    });
  }
  return {
    close,
    async inspect() {
      const data = await request({ type: "inspect", requestId: ++sequence });
      return data.type === "fields" ? data.fields : [];
    },
    async edit(tool: string, values: Record<string, string>, progress: (fraction: number) => void, signal: AbortSignal) {
      signal.throwIfAborted();
      const abort = () => close();
      signal.addEventListener("abort", abort, { once: true });
      try {
        const data = await request({ type: "edit", requestId: ++sequence, tool, values }, progress);
        if (data.type !== "result") throw new Error("Unexpected response from the PDF worker.");
        return data.result;
      } finally {
        signal.removeEventListener("abort", abort);
      }
    },
  };
}
