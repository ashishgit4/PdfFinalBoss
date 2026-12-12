import { editPdf, formFields } from "./pdfEdit";
import type { WorkerRequest, WorkerResponse } from "./pdfWorkerClient";

let files: File[] = [];
let queue = Promise.resolve();
const send = (response: WorkerResponse) => self.postMessage(response);

self.onmessage = ({ data }: MessageEvent<WorkerRequest>) => {
  if (data.type === "files") { files = data.files; return; }
  const { requestId } = data;
  queue = queue.then(async () => {
    try {
      if (data.type === "inspect") {
        send({ requestId, type: "fields", fields: await formFields(files[0]) });
      } else {
        const progress = (fraction: number) => send({ requestId, type: "progress", fraction });
        send({ requestId, type: "result", result: await editPdf(data.tool, files, data.values, progress) });
      }
    } catch (error) {
      send({ requestId, type: "error", message: error instanceof Error ? error.message : "PDF processing failed." });
    }
  });
};
