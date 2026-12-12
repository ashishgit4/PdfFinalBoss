export const localQpdfTools = ["protect", "unlock", "repair"] as const;
export type LocalQpdfTool = typeof localQpdfTools[number] | "inspect";
export type QpdfRequest = { tool: LocalQpdfTool; file: File; password?: string; hash?: boolean };
export type QpdfResponse =
  | { ok: true; bytes?: ArrayBuffer; encrypted?: boolean; hash?: string }
  | { ok: false; message: string; unavailable?: boolean };

export function supportsLocalQpdf() {
  return typeof Worker !== "undefined" && typeof WebAssembly !== "undefined";
}

export async function runLocalQpdf(request: QpdfRequest, signal: AbortSignal) {
  signal.throwIfAborted();
  let worker: Worker;
  try {
    worker = new Worker(new URL("./localQpdf.worker.ts", import.meta.url), { type: "module" });
  } catch {
    throw new DOMException("This browser could not start the local PDF engine.", "OperationError");
  }
  return new Promise<Extract<QpdfResponse,{ok:true}>>((resolve, reject) => {
    const cleanup = () => {
      signal.removeEventListener("abort", cancel);
      worker.terminate();
    };
    const cancel = () => { cleanup(); reject(signal.reason); };
    signal.addEventListener("abort", cancel, { once: true });
    worker.onmessage = ({data}: MessageEvent<QpdfResponse>) => {
      cleanup();
      if (data.ok) resolve(data);
      else if (data.unavailable) reject(new DOMException(data.message,"OperationError"));
      else reject(new Error(data.message));
    };
    worker.onerror = () => {
      cleanup();
      reject(new DOMException("This browser could not start the local PDF engine.", "OperationError"));
    };
    worker.postMessage(request);
  });
}

export function localPdfBlob(bytes: ArrayBuffer | undefined) {
  if (!bytes?.byteLength) throw new Error("No PDF output was created.");
  return new Blob([bytes], { type:"application/pdf" });
}
