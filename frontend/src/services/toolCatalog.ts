export type Group = "Convert from PDF" | "Convert to PDF" | "Organize" | "Edit" | "Optimize" | "Security";
export type Field = [name: string, label: string, initial?: string];
export type Tool = { id: string; title: string; group: Group; accept: string; fields?: Field[]; multiple?: boolean; server?: boolean; note?: string };

const from = "Convert from PDF";
const to = "Convert to PDF";
const pdf = ".pdf";
const images = ".jpg,.jpeg,.png,.webp,.bmp,.svg,.tiff,.tif,.heic,.heif";
const pages: Field = ["pages", "Pages (e.g. 1, 3-5)"];
const message: Field = ["text", "Text"];
const margins: Field = ["margin", "Margin on each edge (points)", "24"];
const size: Field = ["size", "Page size (A4, A3, LETTER)", "A4"];

export const tools: Tool[] = [
  ...[
    ["docx", "Word", "Editable text in reading order. Complex page layouts and images are omitted."],
    ["xlsx", "Excel", "Exports text rows and columns inferred from spacing. Review the extracted data."],
    ["pptx", "PowerPoint", "Preserves the appearance of each page as a slide image."],
    ["jpg", "JPG"], ["png", "PNG"], ["webp", "WebP"], ["svg", "SVG", "Each SVG contains a rendered page image."],
    ["txt", "TXT"], ["html", "HTML", "Exports readable text as HTML."], ["md", "Markdown", "Exports readable text with page headings."],
    ["csv", "CSV", "Infers columns from the PDF’s text positions. Scans need OCR first."],
    ["tiff", "TIFF"], ["zip", "ZIP", "Exports all pages as PNG images in a ZIP."],
  ].map(([ext, label, note]) => ({id: "from-" + ext, title: "PDF → " + label, group: from, accept: pdf, note} as Tool)),
  ...[
    ["word","Word",".doc,.docx",true], ["excel","Excel",".xls,.xlsx",true], ["powerpoint","PowerPoint",".ppt,.pptx",true],
    ["jpg","JPG",".jpg,.jpeg"], ["png","PNG",".png"], ["webp","WebP",".webp"], ["svg","SVG",".svg"],
    ["txt","TXT",".txt"], ["html","HTML",".html,.htm"], ["md","Markdown",".md"],
    ["csv","CSV",".csv"], ["json","JSON",".json"], ["xml","XML",".xml"],
    ["tiff","TIFF",".tif,.tiff"], ["bmp","BMP",".bmp"], ["heic","HEIC",".heic,.heif"],
    ["rtf","RTF",".rtf",true], ["odt","ODT",".odt",true], ["ods","ODS",".ods",true], ["odp","ODP",".odp",true],
    ["epub","EPUB",".epub"], ["images","Multiple images",images],
  ].map(([id, label, accept, server]) => ({
    id: "to-" + id, title: label + " → PDF", group: to, accept, server, multiple: id === "images",
    note: id === "epub" ? "Converts readable chapters. Embedded images and publisher styles are omitted."
      : id === "html" || id === "md" ? "Supports text and tables. External assets are omitted." : undefined,
  } as Tool)),
  {id:"merge", title:"Merge PDF", group:"Organize", accept:pdf, multiple:true},
  {id:"split", title:"Split PDF", group:"Organize", accept:pdf, note:"Download one PDF per page in a ZIP."},
  {id:"organize", title:"Organize pages", group:"Organize", accept:pdf, fields:[["pages","New page order (e.g. 3, 1, 2)"]]},
  {id:"remove", title:"Remove pages", group:"Organize", accept:pdf, fields:[pages]},
  {id:"extract", title:"Extract pages", group:"Organize", accept:pdf, fields:[pages]},
  {id:"replace", title:"Replace pages", group:"Organize", accept:pdf, multiple:true, fields:[pages], note:"Select the source PDF first and a replacement PDF with one page per selected page second."},
  {id:"duplicate", title:"Duplicate pages", group:"Organize", accept:pdf, fields:[pages]},
  {id:"reverse", title:"Reverse pages", group:"Organize", accept:pdf},
  {id:"blank", title:"Remove blank pages", group:"Organize", accept:pdf, note:"Checks rendered pages and keeps pages with visible marks."},
  {id:"booklet", title:"Booklet maker", group:"Organize", accept:pdf, note:"Print landscape, double sided, flipping on the short edge."},
  {id:"edit", title:"Edit PDF", group:"Edit", accept:pdf, fields:[pages,message,["x","Left (points)","36"],["y","From bottom (points)","72"]], note:"Place text on selected pages."},
  {id:"rotate", title:"Rotate PDF", group:"Edit", accept:pdf, fields:[pages,["angle","Rotation (90, 180 or 270)","90"]]},
  {id:"crop", title:"Crop PDF", group:"Edit", accept:pdf, fields:[pages,margins]},
  {id:"resize", title:"Resize pages", group:"Edit", accept:pdf, fields:[size]},
  {id:"numbers", title:"Add page numbers", group:"Edit", accept:pdf},
  {id:"watermark", title:"Add watermark", group:"Edit", accept:pdf, fields:[message]},
  {id:"flatten", title:"Flatten PDF forms", group:"Edit", accept:pdf},
  {id:"fill", title:"Fill PDF forms", group:"Edit", accept:pdf, fields:[["text","Field values (JSON, e.g. {\"Name\":\"Jane\"})","{}"]], note:"Available field names appear after selecting a PDF."},
  {id:"grayscale", title:"Grayscale PDF", group:"Edit", accept:pdf, note:"Renders pages as grayscale images. Text will no longer be selectable."},
  {id:"sign", title:"Sign PDF", group:"Security", accept:pdf, fields:[pages,["text","Name to sign"]], note:"Adds a visible typed signature."},
  {id:"links", title:"Extract links", group:"Edit", accept:pdf},
  {id:"images", title:"Extract images", group:"Edit", accept:pdf, note:"Exports embedded raster images to a ZIP. Vector artwork remains in the source PDF."},
  {id:"qr", title:"Add QR codes", group:"Edit", accept:pdf, fields:[pages,["text","URL or text to encode"]]},
  {id:"tables", title:"Extract tables", group:"Edit", accept:pdf, note:"Exports inferred columns as CSV."},
  {id:"metadata", title:"Edit metadata", group:"Edit", accept:pdf, fields:[["title","Document title"],["author","Author"],["subject","Subject"]]},
  {id:"strip", title:"Remove metadata", group:"Security", accept:pdf, note:"Removes document properties and XMP metadata."},
  {id:"compress", title:"Compress PDF", group:"Optimize", accept:pdf, fields:[["quality","Image quality (1–100)","70"]], note:"Renders pages as JPEGs. Text and links will no longer be interactive."},
  {id:"target", title:"Target-size compression", group:"Optimize", accept:pdf, fields:[["kb","Maximum size (KB)","500"]], note:"Renders pages as JPEGs and reports if the target cannot be reached."},
  {id:"compare", title:"Compare PDFs", group:"Edit", accept:pdf, multiple:true, note:"Creates a report of differences in the two PDFs’ extracted text."},
  {id:"redact", title:"Redact PDF", group:"Security", accept:pdf, fields:[pages,["rect","Redaction box as percentages from the top left: x, y, width, height","10, 10, 40, 10"]], note:"Applies an opaque box to the selected pages and rebuilds the PDF from images. Check the preview before sharing."},
  {id:"repair", title:"Repair PDF", group:"Optimize", accept:pdf, server:true, note:"Rebuilds recoverable PDF structure. Some damaged files cannot be recovered."},
  {id:"ocr", title:"OCR PDF", group:"Optimize", accept:pdf, server:true, note:"Adds searchable English text to scanned pages."},
  {id:"pdfa", title:"PDF → PDF/A", group:"Convert from PDF", accept:pdf, server:true, note:"Converts to PDF/A-2b for archiving."},
  {id:"protect", title:"Protect PDF", group:"Security", accept:pdf, server:true, fields:[["password","New password"]]},
  {id:"unlock", title:"Unlock PDF", group:"Security", accept:pdf, server:true, fields:[["password","Current PDF password"]]},
];

export const groups: Group[] = [from,to,"Organize","Edit","Optimize","Security"];
