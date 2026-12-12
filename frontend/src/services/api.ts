import type { UploadResponse, ConvertResponse } from "../types";

const API_URL = import.meta.env.VITE_API_URL || "https://pdffinalboss-1.onrender.com";

export type JobProgress = { phase: "upload" | "process" | "download"; fraction?: number };

export function requestPdf(
  route: "process-pdf" | "convert",
  file: File,
  fields: Record<string, string>,
  signal?: AbortSignal,
  onProgress?: (progress: JobProgress) => void,
): Promise<{ blob: Blob; hash: string | null; hint: string | null }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    if (signal?.aborted) { reject(signal.reason); return; }
    xhr.open("POST", `${API_URL}/api/${route}`);
    xhr.responseType = "blob";
    const abort = () => xhr.abort();
    signal?.addEventListener("abort", abort, { once: true });
    xhr.onloadend = () => signal?.removeEventListener("abort", abort);
    xhr.upload.onprogress = event => onProgress?.({
      phase: "upload", fraction: event.lengthComputable ? event.loaded / event.total : undefined,
    });
    xhr.upload.onload = () => onProgress?.({ phase: "process" });
    xhr.onprogress = event => onProgress?.({
      phase: "download", fraction: event.lengthComputable ? event.loaded / event.total : undefined,
    });
    xhr.onabort = () => reject(signal?.reason ?? new DOMException("Cancelled", "AbortError"));
    xhr.onerror = () => reject(new Error("Couldn't reach the PDF server. Please try again."));
    xhr.onload = async () => {
      const blob: Blob = xhr.response;
      if (xhr.status >= 200 && xhr.status < 300 && blob.type.startsWith("application/pdf")) {
        const hint = xhr.getResponseHeader("X-PDF-Hint");
        resolve({ blob, hash: xhr.getResponseHeader("X-PDF-Hash"), hint: hint ? decodeURIComponent(hint) : null });
        return;
      }
      const fallback = "The PDF server could not complete the request.";
      let message = fallback;
      try {
        const data = JSON.parse(await blob.text());
        if (route === "convert" && xhr.status >= 200 && xhr.status < 300 && typeof data.id === "string") {
          onProgress?.({ phase: "download" });
          try {
            resolve({ blob: await downloadConvertedPDF(data.id, signal), hash: null, hint: null });
          } catch (error) {
            reject(error);
          }
          return;
        }
        message = data.error || data.message || fallback;
      } catch { /* Hosting error responses may be HTML. */ }
      reject(new Error(message));
    };
    const form = new FormData();
    for (const [name, value] of Object.entries(fields)) form.append(name, value);
    form.append("file", file);
    onProgress?.({ phase: "upload" });
    xhr.send(form);
  });
}

/**
 * Pre-warms backend instance on initial page load to eliminate cold-start delay.
 */
export async function warmUpBackend(): Promise<void> {
  try {
    await fetch(`${API_URL}/api/health`, { method: "GET" });
  } catch (e) {
    // Silent pre-warm call failure ignore
  }
}

/**
 * Uploads a PDF file to the backend, tracking progress with a callback.
 */
export function uploadPDF(
  file: File,
  onProgress?: (percent: number) => void,
  signal?: AbortSignal,
): Promise<UploadResponse> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    if (signal?.aborted) { reject(signal.reason); return; }

    // ✅ Works for both localhost and Render
    xhr.open("POST", `${API_URL}/api/upload`);
    const abort = () => xhr.abort();
    signal?.addEventListener("abort",abort,{once:true});
    xhr.onloadend = () => signal?.removeEventListener("abort",abort);
    xhr.onabort = () => reject(signal?.reason ?? new DOMException("Cancelled","AbortError"));

    // Track upload progress
    if (onProgress) {
      xhr.upload.addEventListener("progress", (event) => {
        if (event.lengthComputable) {
          const percentComplete = Math.round(
            (event.loaded / event.total) * 100
          );
          onProgress(percentComplete);
        }
      });
    }

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const response = JSON.parse(xhr.responseText) as UploadResponse;
          resolve(response);
        } catch {
          reject(new Error("Failed to parse server response."));
        }
      } else {
        try {
          const errorData = JSON.parse(xhr.responseText);
          reject(
            new Error(
              errorData.message || `Upload failed with status ${xhr.status}`
            )
          );
        } catch {
          reject(new Error(`Upload failed with status ${xhr.status}`));
        }
      }
    };

    xhr.onerror = () => {
      reject(new Error("Network error. Please check your internet connection."));
    };

    xhr.ontimeout = () => {
      reject(new Error("Request timed out. Please try again."));
    };

    const formData = new FormData();
    formData.append("file", file);

    xhr.send(formData);
  });
}

/**
 * Converts non-PDF document/image/text file to PDF, tracking progress with a callback.
 */
export function convertFileToPDF(
  file: File,
  onProgress?: (percent: number) => void,
  operation?: string,
): Promise<ConvertResponse> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();

    xhr.open("POST", `${API_URL}/api/convert`);

    if (onProgress) {
      xhr.upload.addEventListener("progress", (event) => {
        if (event.lengthComputable) {
          const percentComplete = Math.round(
            (event.loaded / event.total) * 80
          );
          onProgress(percentComplete);
        }
      });
      xhr.upload.addEventListener("load", () => {
        onProgress(85);
      });
    }

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const response = JSON.parse(xhr.responseText) as ConvertResponse;
          resolve(response);
        } catch {
          reject(new Error("Failed to parse server response."));
        }
      } else {
        try {
          const errorData = JSON.parse(xhr.responseText);
          reject(
            new Error(
              errorData.error || errorData.message || `Conversion failed with status ${xhr.status}`
            )
          );
        } catch {
          reject(new Error(`Conversion failed with status ${xhr.status}`));
        }
      }
    };

    xhr.onerror = () => {
      reject(new Error("Network error. Please check your internet connection."));
    };

    xhr.ontimeout = () => {
      reject(new Error("Request timed out. Please try again."));
    };

    const formData = new FormData();
    formData.append("file", file);
    if (operation) formData.append("operation", operation);

    xhr.send(formData);
  });
}

/**
 * Downloads a converted PDF file from the server by file ID.
 */
export async function downloadConvertedPDF(id: string, signal?: AbortSignal): Promise<Blob> {
  const response = await fetch(`${API_URL}/api/download-converted`, {
    method: "POST",
    signal,
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ id }),
  });

  if (!response.ok) {
    let errorMessage = "Downloading converted PDF failed.";
    try {
      const errorJson = await response.json();
      if (errorJson?.error) {
        errorMessage = errorJson.error;
      }
    } catch {
      errorMessage = `Download failed with status ${response.status}`;
    }
    throw new Error(errorMessage);
  }

  return response.blob();
}

/**
 * Unlocks an uploaded PDF file using the provided password.
 * Returns the decrypted PDF as a Blob.
 */
export async function unlockPDF(
  id: string,
  password: string,
  signal?: AbortSignal,
): Promise<Blob> {
  const response = await fetch(`${API_URL}/api/unlock`, {
    method: "POST",
    signal,
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ id, password }),
  });

  if (!response.ok) {
    let errorMessage = "Decryption failed. Please check the password.";

    try {
      const errorJson = await response.json();

      if (errorJson?.message) {
        errorMessage = errorJson.message;
      }
    } catch {
      if (response.status === 401 || response.status === 403) {
        errorMessage = "Wrong password. Please try again.";
      } else if (response.status >= 500) {
        errorMessage = "Internal server error. Please try again later.";
      } else {
        errorMessage = `Unlocking failed with status ${response.status}`;
      }
    }

    throw new Error(errorMessage);
  }

  return response.blob();
}

/**
 * Locks an uploaded PDF file using the provided password and optional hint.
 * Returns the encrypted PDF as a Blob, plus the hash and hint from headers for local vault storage.
 */
export async function lockPDF(
  id: string,
  password: string,
  hint?: string,
  saveToVault?: boolean
): Promise<{ blob: Blob; hash: string | null; hint: string | null }> {
  const response = await fetch(`${API_URL}/api/lock`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ id, password, hint, saveToVault }),
  });

  if (!response.ok) {
    let errorMessage = "Encryption failed.";
    try {
      const errorJson = await response.json();
      if (errorJson?.message) {
        errorMessage = errorJson.message;
      }
    } catch {
      errorMessage = `Locking failed with status ${response.status}`;
    }
    throw new Error(errorMessage);
  }

  const blob = await response.blob();
  const hash = response.headers.get("X-PDF-Hash");
  const encodedHint = response.headers.get("X-PDF-Hint");
  const decodedHint = encodedHint ? decodeURIComponent(encodedHint) : null;

  return { blob, hash, hint: decodedHint };
}
