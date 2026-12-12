import { canvasBlob } from "./canvasBlob";

async function imageFrames(file: File): Promise<Blob[]> {
  const ext = file.name.split(".").pop()?.toLowerCase();
  if (ext === "png" || ext === "jpeg" || ext === "jpg") return [file];
  if (ext === "heic" || ext === "heif") return [(await (await import("heic-to/csp")).heicTo({blob:file,type:"image/png"}))];
  const canvas = document.createElement("canvas");
  if (ext === "tif" || ext === "tiff") {
    const UTIF = (await import("utif")).default;
    const buffer = await file.arrayBuffer();
    const frames = UTIF.decode(buffer);
    const images: Blob[] = [];
    for (const frame of frames) {
      UTIF.decodeImage(buffer,frame);
      canvas.width=frame.width;
      canvas.height=frame.height;
      canvas.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(UTIF.toRGBA8(frame)),frame.width,frame.height),0,0);
      images.push(await canvasBlob(canvas,"image/png"));
    }
    if (!images.length) throw new Error("No TIFF images found.");
    return images;
  }
  let source: Blob = file;
  if (ext === "svg") {
    const doc = new DOMParser().parseFromString(await file.text(),"image/svg+xml");
    if (doc.documentElement.localName !== "svg" || doc.querySelector("parsererror")) throw new Error("Invalid SVG.");
    source = new Blob([new XMLSerializer().serializeToString(doc.documentElement)],{type:"image/svg+xml"});
  }
  const url = URL.createObjectURL(source);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1,4096/Math.max(image.naturalWidth,image.naturalHeight));
    canvas.width = Math.max(1,Math.round(image.naturalWidth*scale));
    canvas.height = Math.max(1,Math.round(image.naturalHeight*scale));
    canvas.getContext("2d")!.drawImage(image,0,0,canvas.width,canvas.height);
    return [await canvasBlob(canvas,"image/png")];
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function createPdf(files: File[], format: string, progress: (n:number)=>void, signal?: AbortSignal) {
  signal?.throwIfAborted();
  if (["jpg","png","webp","svg","tiff","bmp","heic","images"].includes(format)) {
    const {PDFDocument} = await import("pdf-lib");
    const pdf = await PDFDocument.create();
    for (const [index,file] of files.entries()) {
      signal?.throwIfAborted();
      for (const frame of await imageFrames(file)) {
        signal?.throwIfAborted();
        const bytes = await frame.arrayBuffer();
        const image = /\.jpe?g$/i.test(file.name) ? await pdf.embedJpg(bytes) : await pdf.embedPng(bytes);
        const page = pdf.addPage(image.width > image.height ? [842,595] : [595,842]);
        const ratio = Math.min((page.getWidth()-64)/image.width,(page.getHeight()-64)/image.height,1);
        const width = image.width*ratio, height = image.height*ratio;
        page.drawImage(image,{width,height,x:(page.getWidth()-width)/2,y:(page.getHeight()-height)/2});
      }
      progress((index+1)/files.length);
    }
    const bytes = await pdf.save();
    return new Blob([bytes.buffer instanceof ArrayBuffer ? new Uint8Array(bytes.buffer,bytes.byteOffset,bytes.byteLength) : new Uint8Array(bytes)],{type:"application/pdf"});
  }
  const file = files[0];
  const conversion = await import("./documentConverters");
  if (format === "csv") return conversion.convertCsvToPdfBlob(file);
  let html = "";
  const escape = (s:string) => s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
  if (format === "epub") {
    const {default: JSZip} = await import("jszip");
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    const parse = (value:string,type:DOMParserSupportedType) => new DOMParser().parseFromString(value,type);
    const container = parse(await zip.file("META-INF/container.xml")?.async("string") ?? "","application/xml");
    const root = container.querySelector("rootfile")?.getAttribute("full-path");
    if (!root || !zip.file(root)) throw new Error("Invalid EPUB manifest.");
    const manifest = parse(await zip.file(root)!.async("string"),"application/xml");
    const items = new Map(Array.from(manifest.querySelectorAll("manifest item"), item => [item.getAttribute("id"),item.getAttribute("href")]));
    const chapters = [];
    for (const item of manifest.querySelectorAll("spine itemref")) {
      const href = items.get(item.getAttribute("idref"));
      if (!href) continue;
      const url = new URL(href,"https://epub.invalid/"+root);
      if (url.origin !== "https://epub.invalid") throw new Error("External EPUB chapters are unsupported.");
      const chapter = zip.file(decodeURIComponent(url.pathname.slice(1)));
      if (chapter) chapters.push(await chapter.async("string"));
    }
    if (!chapters.length) throw new Error("No readable EPUB chapters were found.");
    html = chapters.join("<hr>");
  } else {
    let content = await file.text();
    if (format === "json") content = JSON.stringify(JSON.parse(content),null,2);
    if (format === "xml" && new DOMParser().parseFromString(content,"application/xml").querySelector("parsererror")) throw new Error("Invalid XML.");
    if (format === "html") html = content;
    else if (format === "md") html = await (await import("marked")).marked.parse(content);
    else html = '<pre style="white-space:pre-wrap;overflow-wrap:anywhere">'+escape(content)+'</pre>';
  }
  signal?.throwIfAborted();
  return conversion.convertHtmlToPdfBlob(new File([html],file.name+".html"));
}
