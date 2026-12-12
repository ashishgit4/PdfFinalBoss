import { ParseSpeeds, PDFDocument, PDFName, PDFRef, StandardFonts, degrees, rgb, PDFTextField, PDFCheckBox, PDFDropdown, PDFRadioGroup, PDFOptionList } from "pdf-lib";

const pdfBlob = (bytes: Uint8Array) => new Blob([
  bytes.buffer instanceof ArrayBuffer ? new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength) : new Uint8Array(bytes),
],{type:"application/pdf"});
const inWorker = typeof document === "undefined";
const load = async (file:File) => PDFDocument.load(await file.arrayBuffer(),{
  updateMetadata:false,
  parseSpeed: inWorker ? ParseSpeeds.Fastest : ParseSpeeds.Slow,
});
const save = (doc:PDFDocument) => doc.save({ objectsPerTick: inWorker ? Infinity : 50 });
const sizes: Record<string,[number,number]> = {A4:[595.28,841.89],A3:[841.89,1190.55],LETTER:[612,792]};
const inspectedForms = new WeakMap<File, PDFDocument>();

function pageList(value: string, total: number, optional = false) {
  if (!value?.trim() && optional) return Array.from({length:total},(_,i)=>i);
  if (!value?.trim()) throw new Error("Enter a page number or range.");
  const selected = new Set<number>();
  for (const entry of value.split(",")) {
    const range = /^\s*(\d+)(?:\s*-\s*(\d+))?\s*$/.exec(entry);
    if (!range) throw new Error("Use page numbers and ranges, such as 1, 3-5.");
    const first = Number(range[1]), last = Number(range[2] ?? range[1]);
    if (first < 1 || last < first || last > total) throw new Error("Page selection must be between 1 and "+total+".");
    for (let i=first;i<=last;i++) selected.add(i-1);
  }
  return [...selected];
}

async function take(source:PDFDocument, indices:number[]) {
  if (!indices.length) throw new Error("At least one page must remain.");
  const out = await PDFDocument.create();
  for (const page of await out.copyPages(source,indices)) out.addPage(page);
  return out;
}

export async function formFields(file:File) {
  const doc = await load(file);
  const names = doc.getForm().getFields().map(field=>field.getName());
  inspectedForms.set(file, doc);
  return names;
}

export async function editPdf(id:string, files:File[], values:Record<string,string>, progress:(n:number)=>void, signal?: AbortSignal) {
  signal?.throwIfAborted();
  const result = (blob:Blob,ext="pdf") => ({blob,ext});
  if (id === "tables") return (await import("./pdfExport")).exportPdf(files[0],"csv",progress,{ signal });
  if (id === "images") return (await import("./pdfExport")).extractImages(files[0],progress,signal);
  if (["blank","links","compare","compress","target","grayscale","redact"].includes(id)) {
    const {withPdf, render, readRows, canvasBlob} = await import("./pdfExport");
    return withPdf(files[0],async pdf => {
      if (id === "links") {
        const links = [];
        for (let i=1;i<=pdf.numPages;i++) {
          for (const a of await (await pdf.getPage(i)).getAnnotations()) {
            if (a.subtype === "Link") links.push({page:i,url:a.url ?? null,destination:a.dest ?? null});
          }
        }
        return result(new Blob([JSON.stringify(links,null,2)],{type:"application/json"}),"json");
      }
      if (id === "compare") {
        const text = async (source:typeof pdf) => {
          const pages = [];
          for (let i=1;i<=source.numPages;i++) pages.push((await readRows(source,i)).map(row=>row.join(" ")).join("\n"));
          return pages;
        };
        const [before,after] = await Promise.all([text(pdf), withPdf(files[1],text,signal)]);
        if (![...before,...after].some(Boolean)) throw new Error("Neither PDF has selectable text to compare.");
        const changes = Array.from({length:Math.max(before.length,after.length)},(_,i)=>i).filter(i=>before[i]!==after[i]);
        const report = changes.map(i=>"Page "+(i+1)+"\nBefore:\n"+(before[i] ?? "(no page)")+"\nAfter:\n"+(after[i] ?? "(no page)")).join("\n\n");
        return result(new Blob([report || "No extracted text differences."],{type:"text/plain"}),"txt");
      }
      if (id === "blank") {
        const keep = [];
        for (let i=1;i<=pdf.numPages;i++) {
          const canvas = await render(pdf,i,0.65);
          const data = canvas.getContext("2d")!.getImageData(0,0,canvas.width,canvas.height).data;
          if (data.some((value,index)=>index%4!==3 && value<245)) keep.push(i-1);
          canvas.width=0;
          progress(i/pdf.numPages);
        }
        return result(pdfBlob(await (await take(await load(files[0]),keep)).save()));
      }
      const rasterize = async (quality:number, scale:number) => {
        const out = await PDFDocument.create();
        const redacted = id === "redact" ? pageList(values.pages,pdf.numPages) : [];
        const rect = values.rect?.split(",").map(value=>value.trim() ? Number(value) : NaN) ?? [];
        if (id === "redact" && (rect.length!==4 || rect.some(value=>!Number.isFinite(value) || value<0) || rect[2]<=0 || rect[3]<=0 || rect[0]+rect[2]>100 || rect[1]+rect[3]>100)) {
          throw new Error("Use a box inside the page, with four percentage values and a positive size.");
        }
        for (let i=1;i<=pdf.numPages;i++) {
          const canvas = await render(pdf,i,scale);
          if (redacted.includes(i-1)) {
            const context = canvas.getContext("2d")!;
            const left = Math.floor(rect[0]*canvas.width/100);
            const top = Math.floor(rect[1]*canvas.height/100);
            const right = Math.ceil((rect[0]+rect[2])*canvas.width/100);
            const bottom = Math.ceil((rect[1]+rect[3])*canvas.height/100);
            context.fillStyle = "black";
            context.fillRect(left,top,right-left,bottom-top);
          }
          if (id === "grayscale") {
            const context = canvas.getContext("2d")!;
            const data = context.getImageData(0,0,canvas.width,canvas.height);
            for (let k=0;k<data.data.length;k+=4) {
              const shade = 0.2126*data.data[k]+0.7152*data.data[k+1]+0.0722*data.data[k+2];
              data.data[k]=data.data[k+1]=data.data[k+2]=shade;
            }
            context.putImageData(data,0,0);
          }
          const bytes = await (await canvasBlob(canvas,id==="redact"?"image/png":"image/jpeg",quality)).arrayBuffer();
          const image = id === "redact" ? await out.embedPng(bytes) : await out.embedJpg(bytes);
          canvas.width=0;
          const {width,height} = (await pdf.getPage(i)).getViewport({scale:1});
          out.addPage([width,height]).drawImage(image,{width,height});
          progress(i/pdf.numPages);
        }
        return pdfBlob(await out.save());
      };
      if (id === "target") {
        const target = Number(values.kb)*1024;
        if (!Number.isFinite(target) || target<=0) throw new Error("Enter a positive target size.");
        if (files[0].size<=target) return result(files[0]);
        for (const [quality,scale] of [[.82,1.5],[.62,1.2],[.46,1],[.36,.8],[.25,.6],[.18,.45]]) {
          const blob = await rasterize(quality,scale);
          if (blob.size<=target) return result(blob);
        }
        throw new Error("Could not reach that size with the available quality settings.");
      }
      const quality = id === "compress" ? Number(values.quality)/100 : .9;
      if (quality<.01 || quality>1 || !Number.isFinite(quality)) throw new Error("Enter a quality between 1 and 100.");
      const blob = await rasterize(quality,1.5);
      if (id === "compress" && blob.size>=files[0].size) throw new Error("Compression did not reduce this file. Try a lower quality.");
      return result(blob);
    },signal);
  }

  const inspected = id === "fill" ? inspectedForms.get(files[0]) : undefined;
  if (inspected) inspectedForms.delete(files[0]);
  let doc = inspected ?? await load(files[0]);
  const indices = doc.getPageIndices();
  const selected = pageList(values.pages,indices.length,!["organize","remove","extract","replace","duplicate"].includes(id));
  if (id === "merge") {
    for (const file of files.slice(1)) {
      const added = await load(file);
      for (const page of await doc.copyPages(added,added.getPageIndices())) doc.addPage(page);
    }
  } else if (id === "split") {
    const {default: JSZip} = await import("jszip");
    const zip = new JSZip();
    for (const index of indices) {
      zip.file("page-"+(index+1)+".pdf",await save(await take(doc,[index])));
      progress((index+1)/indices.length);
    }
    return result(await zip.generateAsync({type:"blob",mimeType:"application/zip"}),"zip");
  } else if (id === "reverse") doc = await take(doc,indices.reverse());
  else if (id === "remove") doc = await take(doc,indices.filter(i=>!selected.includes(i)));
  else if (id === "extract") doc = await take(doc,selected);
  else if (id === "organize") {
    if (selected.length !== indices.length) throw new Error("Include every page exactly once.");
    doc = await take(doc,selected);
  } else if (id === "duplicate") doc = await take(doc,indices.flatMap(i=>selected.includes(i)?[i,i]:[i]));
  else if (id === "replace") {
    const replacement = await load(files[1]);
    if (replacement.getPageCount()!==selected.length) throw new Error("The replacement PDF must contain one page per selected page.");
    const out = await PDFDocument.create();
    const original = await out.copyPages(doc,indices);
    const replacements = await out.copyPages(replacement,replacement.getPageIndices());
    indices.forEach(i=>out.addPage(selected.includes(i)?replacements[selected.indexOf(i)]:original[i]));
    doc=out;
  } else if (id === "booklet") {
    const out = await PDFDocument.create();
    const count = Math.ceil(indices.length/4)*4;
    for (let sheet=0;sheet<count/4;sheet++) {
      const order = [[count-1-sheet*2,sheet*2],[sheet*2+1,count-2-sheet*2]];
      for (const side of order) {
        const page = out.addPage([842,595]);
        for (const [slot,index] of side.entries()) {
          if (index>=indices.length) continue;
          const source = doc.getPage(index);
          if (!source.node.Contents()) continue;
          if (source.getRotation().angle%360) throw new Error("Normalize rotated pages before making a booklet.");
          const bounds = source.getCropBox();
          const image = await out.embedPage(source,{left:bounds.x,bottom:bounds.y,right:bounds.x+bounds.width,top:bounds.y+bounds.height});
          const scale = Math.min(405/image.width,571/image.height);
          const width = image.width*scale, height = image.height*scale;
          page.drawPage(image,{width,height,x:421*slot+(421-width)/2,y:(595-height)/2});
        }
      }
    }
    doc=out;
  } else if (id === "flatten") {
    const form = doc.getForm();
    if (!form.getFields().length) throw new Error("This PDF has no interactive form fields.");
    form.flatten();
  } else if (id === "fill") {
    const fields: unknown = JSON.parse(values.text);
    if (!fields || typeof fields !== "object" || Array.isArray(fields) || !Object.keys(fields).length) throw new Error("Enter a JSON object with at least one field.");
    const form = doc.getForm();
    for (const [name,value] of Object.entries(fields)) {
      const field = form.getField(name);
      if (field instanceof PDFTextField && typeof value === "string") field.setText(value);
      else if (field instanceof PDFCheckBox && typeof value === "boolean") {
        if (value) field.check(); else field.uncheck();
      } else if ((field instanceof PDFDropdown || field instanceof PDFRadioGroup || field instanceof PDFOptionList) && typeof value === "string") field.select(value);
      else throw new Error("Unsupported field value for "+name+".");
    }
  } else if (id === "strip") {
    const info = doc.context.trailerInfo.Info;
    if (info instanceof PDFRef) doc.context.delete(info);
    doc.context.trailerInfo.Info = undefined;
    const key = PDFName.of("Metadata");
    for (const node of [doc.catalog,...doc.getPages().map(page=>page.node)]) {
      const metadata = node.get(key);
      if (metadata instanceof PDFRef) doc.context.delete(metadata);
      node.delete(key);
    }
  } else if (id === "metadata") {
    if (values.title) doc.setTitle(values.title);
    if (values.author) doc.setAuthor(values.author);
    if (values.subject) doc.setSubject(values.subject);
  } else if (id === "qr") {
    const content = values.text?.trim();
    if (!content) throw new Error("Enter a URL or text to encode.");
    const {default: QRCode} = await import("qrcode");
    const canvas = document.createElement("canvas");
    await QRCode.toCanvas(canvas,content,{scale:5,errorCorrectionLevel:"M"});
    const png = await new Promise<Blob>((resolve,reject) =>
      canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Could not encode QR code.")), "image/png"),
    );
    const image = await doc.embedPng(await png.arrayBuffer());
    for (const index of selected) {
      const page = doc.getPage(index);
      const {x,y,width,height} = page.getCropBox();
      if (Math.min(width,height)<120) throw new Error("The selected page is too small for a readable QR code.");
      page.drawImage(image,{x:x+width-108,y:y+16,width:92,height:92});
    }
  } else {
    const font = await doc.embedFont(id === "sign" ? StandardFonts.TimesRomanItalic : StandardFonts.Helvetica);
    for (const index of selected) {
      const page = doc.getPage(index);
      const {x,y,width,height} = page.getCropBox();
      if (id === "rotate") {
        const angle = Number(values.angle);
        if (![90,180,270].includes(angle)) throw new Error("Choose 90, 180 or 270 degrees.");
        page.setRotation(degrees((page.getRotation().angle+angle)%360));
      } else if (id === "crop") {
        const margin = Number(values.margin);
        if (!Number.isFinite(margin) || margin<=0 || margin*2>=Math.min(width,height)) throw new Error("The crop margin must fit within every selected page.");
        page.setCropBox(x+margin,y+margin,width-margin*2,height-margin*2);
      } else if (id === "resize") {
        const size = sizes[values.size.trim().toUpperCase()];
        if (!size) throw new Error("Choose A4, A3 or LETTER.");
        const ratio = Math.min(size[0]/page.getWidth(),size[1]/page.getHeight());
        page.scale(ratio,ratio);
        page.setSize(...size);
      } else {
        const text = id === "numbers" ? String(index+1) : values.text?.trim();
        if (!text) throw new Error("Enter text to place on the PDF.");
        const size = id === "watermark" ? 28 : id === "sign" ? 20 : 12;
        const w = font.widthOfTextAtSize(text,size);
        const left = id === "edit" ? Number(values.x) : (width-w)/2;
        const bottom = id === "edit" ? Number(values.y) : id === "watermark" ? height/2 : 24;
        if (!Number.isFinite(left+bottom) || left<0 || bottom<0 || left+w>width || bottom+size>height) throw new Error("The text does not fit inside the selected page.");
        page.drawText(text,{x:x+left,y:y+bottom,font,size,color:rgb(.13,.16,.21),opacity:id==="watermark"?.32:1});
      }
    }
  }
  return result(pdfBlob(await save(doc)));
}
