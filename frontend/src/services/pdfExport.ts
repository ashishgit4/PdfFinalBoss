import { getDocument, GlobalWorkerOptions, OPS, ImageKind } from "pdfjs-dist";
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { canvasBlob } from "./canvasBlob";
export { canvasBlob } from "./canvasBlob";

GlobalWorkerOptions.workerSrc = worker;

export async function withPdf<T>(file: File, run: (pdf: Awaited<ReturnType<typeof getDocument>["promise"]>) => Promise<T>, signal?: AbortSignal) {
  signal?.throwIfAborted();
  const bytes = await file.arrayBuffer();
  signal?.throwIfAborted();
  const task = getDocument({data: bytes, isEvalSupported: false});
  let disposal: Promise<void> | undefined;
  const dispose = () => {
    disposal ??= task.destroy().catch(() => {});
    return disposal;
  };
  const abort = () => { void dispose(); };
  signal?.addEventListener("abort",abort,{once:true});
  try {
    return await run(await task.promise);
  } finally {
    signal?.removeEventListener("abort",abort);
    await dispose();
  }
}
type Pdf = Parameters<Parameters<typeof withPdf>[1]>[0];

export async function render(pdf: Pdf, number: number, scale = 1.5) {
  const page = await pdf.getPage(number);
  const natural = page.getViewport({scale: 1});
  const viewport = page.getViewport({scale: Math.min(scale, 4096 / Math.max(natural.width, natural.height))});
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  await page.render({canvasContext: canvas.getContext("2d")!, viewport}).promise;
  return canvas;
}
type EmbeddedImage = {width:number; height:number; kind:number; bitmap?:ImageBitmap; data?:Uint8Array};

export async function extractImages(file:File, progress:(n:number)=>void, signal?: AbortSignal) {
  return withPdf(file,async pdf=>{
    const {default: JSZip} = await import("jszip");
    const zip = new JSZip();
    let count = 0;
    for (let i=1;i<=pdf.numPages;i++) {
      signal?.throwIfAborted();
      const page = await pdf.getPage(i);
      const operators = await page.getOperatorList();
      const seen = new Set<string>();
      for (const [j,op] of operators.fnArray.entries()) {
        const arg = operators.argsArray[j]?.[0];
        let image: EmbeddedImage | undefined;
        if (op === OPS.paintImageXObject || op === OPS.paintImageXObjectRepeat) {
          if (typeof arg !== "string" || seen.has(arg)) continue;
          seen.add(arg);
          const objects = arg.startsWith("g_") ? page.commonObjs : page.objs;
          image = await new Promise(resolve=>objects.get(arg,resolve));
        } else if (op === OPS.paintInlineImageXObject) image = arg;
        if (!image?.width || !image.height) continue;
        const {width,height,bitmap,data,kind} = image;
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d")!;
        if (bitmap) ctx.drawImage(bitmap,0,0);
        else if (data) {
          const rgba = ctx.createImageData(width,height);
          if (kind === ImageKind.RGBA_32BPP) rgba.data.set(data);
          else if (kind === ImageKind.RGB_24BPP || kind === ImageKind.GRAYSCALE_1BPP) {
            for (let y=0;y<height;y++) for (let x=0;x<width;x++) {
              const position = y*width+x;
              const pixel = position*4;
              if (kind === ImageKind.RGB_24BPP) rgba.data.set([data[position*3],data[position*3+1],data[position*3+2],255],pixel);
              else {
                const color = data[y*Math.ceil(width/8)+(x>>3)] & (128>>(x%8)) ? 255 : 0;
                rgba.data.set([color,color,color,255],pixel);
              }
            }
          } else continue;
          ctx.putImageData(rgba,0,0);
        } else continue;
        zip.file("page-"+i+"-image-"+(++count)+".png",await canvasBlob(canvas,"image/png"));
        canvas.width = 0;
      }
      progress(i/pdf.numPages);
    }
    if (!count) throw new Error("No supported embedded raster images were found.");
    return {blob:await zip.generateAsync({type:"blob",mimeType:"application/zip"}),ext:"zip"};
  },signal);
}
export async function readRows(pdf: Pdf, page: number) {
  const content = await (await pdf.getPage(page)).getTextContent();
  const lines: {x:number; y:number; width:number; str:string}[][] = [];
  for (const item of content.items) {
    if (!("str" in item) || !item.str.trim()) continue;
    const [,,,,x,y] = item.transform;
    const row = lines.find(existing => Math.abs(existing[0].y - y) < 3);
    const part = {x,y,width:item.width,str:item.str};
    if (row) row.push(part);
    else lines.push([part]);
  }
  return lines.sort((a,b) => b[0].y - a[0].y).map(row => {
    row.sort((a,b) => a.x - b.x);
    const cells: string[] = [];
    row.forEach((part,index) => {
      const prev = row[index-1];
      if (prev && part.x - prev.x - prev.width < 14) cells[cells.length-1] += " " + part.str;
      else cells.push(part.str);
    });
    return cells;
  });
}

export const xml = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,"").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"})[c]!);

async function office(rows: string[][], kind: "docx" | "xlsx") {
  const {default: JSZip} = await import("jszip");
  const zip = new JSZip();
  const word = kind === "docx";
  const main = word ? "word/document.xml" : "xl/workbook.xml";
  const ns = "http://schemas.openxmlformats.org";
  const rel = ns + "/officeDocument/2006/relationships";
  const pr = ns + "/package/2006/relationships";
  const mime = "application/vnd.openxmlformats-officedocument.";
  zip.file("[Content_Types].xml", '<Types xmlns="'+ns+'/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/'+main+'" ContentType="'+mime+(word ? "wordprocessingml.document" : "spreadsheetml.sheet")+'.main+xml"/>'+(word ? "" : '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="'+mime+'spreadsheetml.worksheet+xml"/>')+'</Types>');
  zip.file("_rels/.rels", '<Relationships xmlns="'+pr+'"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="'+main+'"/></Relationships>');
  if (word) {
    const paragraphs = rows.map(row => '<w:p><w:r><w:t xml:space="preserve">'+xml(row.join("  "))+'</w:t></w:r></w:p>').join("");
    zip.file(main, '<w:document xmlns:w="'+ns+'/wordprocessingml/2006/main"><w:body>'+paragraphs+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1080" w:bottom="1080" w:left="1080" w:right="1080"/></w:sectPr></w:body></w:document>');
  } else {
    const sheet = ns+"/spreadsheetml/2006/main";
    zip.file(main, '<workbook xmlns="'+sheet+'" xmlns:r="'+rel+'"><sheets><sheet name="Extracted data" sheetId="1" r:id="rId1"/></sheets></workbook>');
    zip.file("xl/_rels/workbook.xml.rels", '<Relationships xmlns="'+pr+'"><Relationship Id="rId1" Type="'+rel+'/worksheet" Target="worksheets/sheet1.xml"/></Relationships>');
    zip.file("xl/worksheets/sheet1.xml", '<worksheet xmlns="'+sheet+'"><sheetData>'+rows.map((row,i) => '<row r="'+(i+1)+'">'+row.map(cell => '<c t="inlineStr"><is><t xml:space="preserve">'+xml(cell)+'</t></is></c>').join("")+'</row>').join("")+'</sheetData></worksheet>');
  }
  return zip.generateAsync({type:"blob", compression:"DEFLATE", mimeType: mime+(word?"wordprocessingml.document":"spreadsheetml.sheet")});
}

export async function exportPdf(file: File, format: string, progress: (n:number)=>void, options: {
  signal?: AbortSignal;
  onPreview?: (blob: Blob) => void;
} = {}) {
  const {signal,onPreview} = options;
  return withPdf(file, async pdf => {
    if (["txt","html","md","csv","docx","xlsx"].includes(format)) {
      const pages: string[][][] = [];
      for (let i=1;i<=pdf.numPages;i+=2) {
        signal?.throwIfAborted();
        const batch = i < pdf.numPages ? [i,i+1] : [i];
        pages.push(...await Promise.all(batch.map(page => readRows(pdf,page))));
        progress(pages.length/pdf.numPages);
      }
      if (!pages.some(page => page.length)) throw new Error("This PDF has no selectable text. Run OCR before extracting text.");
      const rows = pages.flat();
      if (format === "docx" || format === "xlsx") return {blob:await office(rows,format), ext:format};
      const plain = (row:string[]) => row.join("  ");
      const csv = (cell:string) => '"'+(/^[\s\u0000-\u001f]*[=+@-]/.test(cell) ? "'" : "")+cell.replace(/"/g,'""')+'"';
      const text = format === "csv" ? "\uFEFF"+rows.map(row => row.map(csv).join(",")).join("\r\n")
        : format === "html" ? '<!doctype html><meta charset="utf-8"><title>Extracted PDF text</title><main>'+pages.map((page,i) => '<section><h2>Page '+(i+1)+'</h2><pre>'+xml(page.map(plain).join("\n"))+'</pre></section>').join("")+'</main>'
        : pages.map((page,i) => (format === "md" ? "## Page "+(i+1)+"\n\n" : "")+page.map(plain).join("\n")).join("\n\n");
      return {blob:new Blob([text],{type:format === "html" ? "text/html" : "text/plain"}),ext:format};
    }
    const slides = format === "pptx" ? new (await import("pptxgenjs")).default() : null;
    const zip = !slides && (pdf.numPages > 1 || format === "zip") ? new (await import("jszip")).default() : null;
    if (slides) slides.layout = "LAYOUT_WIDE";
    const ext = format === "zip" ? "png" : format;
    let single: Blob | undefined;
    for (let i=1;i<=pdf.numPages;i++) {
      signal?.throwIfAborted();
      const canvas = await render(pdf,i);
      if (slides) {
        const slide = slides.addSlide();
        const scale = Math.min(13.333 / canvas.width, 7.5 / canvas.height);
        const w = canvas.width * scale, h = canvas.height * scale;
        slide.addImage({data:canvas.toDataURL("image/png"),x:(13.333-w)/2,y:(7.5-h)/2,w,h});
      } else if (ext === "svg") {
        single = new Blob(['<svg xmlns="http://www.w3.org/2000/svg" width="'+canvas.width+'" height="'+canvas.height+'"><image width="'+canvas.width+'" height="'+canvas.height+'" href="'+canvas.toDataURL("image/png")+'"/></svg>'],{type:"image/svg+xml"});
      } else if (ext === "tiff") {
        const {default: UTIF} = await import("utif");
        single = new Blob([UTIF.encodeImage(canvas.getContext("2d")!.getImageData(0,0,canvas.width,canvas.height).data.buffer,canvas.width,canvas.height)],{type:"image/tiff"});
      } else single = await canvasBlob(canvas, ext === "jpg" ? "image/jpeg" : "image/"+ext, 0.92);
      canvas.width = 0;
      if (i === 1 && single && /^(image\/jpeg|image\/png|image\/webp)$/.test(single.type)) onPreview?.(single);
      if (zip && single) zip.file("page-"+String(i).padStart(String(pdf.numPages).length,"0")+"."+ext,single);
      progress(i/pdf.numPages);
    }
    if (slides) return {blob:await slides.write({outputType:"blob"}) as Blob,ext:format};
    if (pdf.numPages === 1 && format !== "zip") return {blob:single!,ext};
    return {blob:await zip!.generateAsync({type:"blob",mimeType:"application/zip"}),ext:"zip"};
  },signal);
}
