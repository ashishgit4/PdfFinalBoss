import createQpdf from "@soulehshaikh99/qpdf-wasm";
import wasmUrl from "@soulehshaikh99/qpdf-wasm/dist/qpdf.wasm?url";
import type { QpdfRequest, QpdfResponse } from "./localQpdf";

const input = "/source/input.pdf";
const output = "/result.pdf";
const send = (message: QpdfResponse, transfers: Transferable[] = []) => self.postMessage(message, { transfer: transfers });

self.onmessage = async ({ data }: MessageEvent<QpdfRequest>) => {
  let engine;
  let diagnostic = "";
  try {
    const options = {
      locateFile: () => new URL(wasmUrl,self.location.href).href,
      print: () => {},
      printErr: (line: string) => { diagnostic = line; },
    };
    engine = await createQpdf(options);
  } catch {
    send({ ok:false, unavailable:true, message:"The local PDF engine could not load. Try server processing." });
    return;
  }
  try {
    const { file, tool, password = "" } = data;
    if (password.includes("\0") || (tool === "protect" && !password)) throw new Error("Enter a valid PDF password.");
    if (tool !== "repair" && !await file.slice(0,5).text().then(header=>header==="%PDF-")) {
      throw new Error("Choose a valid PDF file.");
    }
    engine.FS.mkdir("/source");
    engine.FS.mount(engine.WORKERFS, { blobs:[{ name:"input.pdf", data:file }] }, "/source");
    if (tool === "inspect") {
      const requires = engine.callMain(["--requires-password", input]);
      if (requires === 2 && !diagnostic) { send({ ok:true, encrypted:false }); return; }
      if (requires === 0) {
        const hash = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
        send({ ok:true, encrypted:true, hash: Array.from(new Uint8Array(hash), byte=>byte.toString(16).padStart(2,"0")).join("") });
        return;
      }
      if (requires !== 3) throw new Error("Could not read this PDF.");
    }
    const args = tool === "protect"
      ? ["--stream-data=preserve","--encrypt",password,crypto.randomUUID(),"256","--"]
      : tool === "repair" ? ["--warning-exit-0"] : ["--stream-data=preserve","--decrypt","--password="+password];
    const code = engine.callMain([...args,input,output]);
    if (code !== 0) {
      const wrongPassword = tool === "unlock" &&
        engine.callMain(["--requires-password","--password="+password,input]) === 0;
      throw new Error(wrongPassword ? "Incorrect PDF password." : "Could not process this PDF.");
    }
    if (tool === "repair" && engine.callMain(["--check", output]) !== 0) {
      throw new Error("This PDF could not be repaired.");
    }
    const view = engine.FS.readFile(output);
    const bytes = view.buffer instanceof ArrayBuffer && view.byteOffset === 0 && view.byteLength === view.buffer.byteLength
      ? view.buffer : new Uint8Array(view).buffer;
    const hash = data.hash
      ? Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), byte=>byte.toString(16).padStart(2,"0")).join("")
      : undefined;
    send({ ok:true, bytes, encrypted:false, hash }, [bytes]);
  } catch (error) {
    send({ ok:false, message:error instanceof Error ? error.message : "Could not process this PDF." });
  }
};
