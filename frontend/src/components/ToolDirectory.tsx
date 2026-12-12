import { useEffect, useRef, useState } from "react";
import { ArrowDownToLine, ArrowUpRight, FileText, Search, Upload } from "lucide-react";
import { groups, tools, type Group, type Tool } from "@/services/toolCatalog";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";

const historyKey = "pdf-final-boss-recent-tools";
const popular = ["to-word","from-jpg","merge","split","compress","protect"];
function readRecent(): string[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(historyKey) ?? "[]");
    return Array.isArray(stored) ? stored.filter((id): id is string => typeof id==="string") : [];
  } catch { return []; }
}

function ToolForm({tool,onSuccess}: {tool:Tool; onSuccess:()=>void}) {
  const [files,setFiles] = useState<File[]>([]);
  const [values,setValues] = useState<Record<string,string>>(() => Object.fromEntries((tool.fields ?? []).map(([id,,initial])=>[id,initial ?? ""])));
  const [progress,setProgress] = useState<number|null>(null);
  const [error,setError] = useState("");
  const [fieldNames,setFieldNames] = useState("");
  const [output,setOutput] = useState<{url:string; name:string; preview:boolean}>();
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  useEffect(() => {
    if (output) return () => URL.revokeObjectURL(output.url);
  },[output]);
  useEffect(() => {
    if (tool.id !== "fill" || !files[0]) return;
    let active = true;
    import("@/services/pdfEdit").then(module=>module.formFields(files[0])).then(names=>{
      if (active) setFieldNames(names.length ? names.join(", ") : "No interactive form fields");
    }).catch(()=>{
      if (active) setFieldNames("Could not read the PDF form");
    });
    return () => {active=false;};
  },[files,tool.id]);

  function select(incoming:File[]) {
    setError("");
    setFieldNames("");
    setOutput(undefined);
    if (incoming.some(file=>file.size===0 || !tool.accept.split(",").some(ext=>file.name.toLowerCase().endsWith(ext)))) {
      setFiles([]);
      setError("Choose nonempty files in the supported format: "+tool.accept);
      return;
    }
    setFiles(tool.multiple ? incoming : incoming.slice(0,1));
  }

  async function run(event:React.FormEvent) {
    event.preventDefault();
    if (progress !== null) return;
    if (!files.length) {setError("Choose a file first."); return;}
    if ((tool.id === "replace" || tool.id === "compare") && files.length !== 2) {setError("Choose exactly two PDFs."); return;}
    if (tool.id === "merge" && files.length<2) {setError("Choose at least two PDFs."); return;}
    setError("");
    setOutput(undefined);
    setProgress(0);
    try {
      const id = tool.id;
      let result: {blob:Blob; ext:string};
      if (tool.server) {
        const api = await import("@/services/api");
        if (id === "unlock" || id === "protect") {
          if (!values.password) throw new Error("Enter a PDF password.");
          const uploaded = await api.uploadPDF(files[0], n=>setProgress(n/200));
          const blob = id === "protect" ? (await api.lockPDF(uploaded.id,values.password)).blob
            : await api.unlockPDF(uploaded.id,values.password);
          result = {blob,ext:"pdf"};
        } else {
          const converted = await api.convertFileToPDF(files[0], n=>setProgress(n/100), id);
          result = {blob:await api.downloadConvertedPDF(converted.id),ext:"pdf"};
        }
      } else if (id.startsWith("from-")) {
        result = await (await import("@/services/pdfExport")).exportPdf(files[0],id.slice(5),setProgress);
      } else if (id.startsWith("to-")) {
        result = {blob:await (await import("@/services/pdfCreate")).createPdf(files,id.slice(3),setProgress),ext:"pdf"};
      } else {
        result = await (await import("@/services/pdfEdit")).editPdf(id,files,values,setProgress);
      }
      if (!result.blob.size) throw new Error("The tool returned an empty file.");
      if (!mounted.current) return;
      setOutput({url:URL.createObjectURL(result.blob),name:files[0].name.replace(/\.[^.]+$/,"")+"-"+id+"."+result.ext,preview:result.ext==="pdf" && id!=="protect"});
      onSuccess();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "This file could not be processed.");
    } finally {setProgress(null);}
  }

  return (
    <form className="workspace-panel" onSubmit={run}>
      <h3>{tool.title}</h3>
      {tool.note && <p>{tool.note}</p>}
      <p>{tool.server ? "This tool sends your selected file to the conversion server when you submit." : "This tool processes your files in your browser."}</p>
      <label className="workspace-drop" onDragOver={event=>event.preventDefault()} onDrop={event=>{
        event.preventDefault();
        if (progress===null) select(Array.from(event.dataTransfer.files));
      }}>
        <Upload size={20} aria-hidden="true" />
        <span>Drop {tool.multiple ? "files" : "a file"} or browse</span>
        <input type="file" accept={tool.accept} multiple={tool.multiple} disabled={progress!==null} onChange={event=>select(Array.from(event.target.files ?? []))} />
      </label>
      {files.length>0 && <ol className="workspace-files">
        {files.map((file,index)=><li key={index}>{file.name} {files.length>1 && <button type="button" disabled={!index || progress!==null} aria-label={"Move "+file.name+" earlier"} onClick={()=>{
          const reordered = [...files];
          [reordered[index-1],reordered[index]]=[reordered[index],reordered[index-1]];
          select(reordered);
        }}>↑</button>}</li>)}
      </ol>}
      {fieldNames && <p>Fields: {fieldNames}</p>}
      <div className="workspace-fields">
        {tool.fields?.map(([id,label])=><label key={id}>{label}<input type={id==="password"?"password":"text"} autoComplete="off" value={values[id]} disabled={progress!==null} onChange={event=>setValues({...values,[id]:event.target.value})} /></label>)}
      </div>
      {error && <p role="alert" className="workspace-error">{error}</p>}
      <button className="workspace-primary" disabled={progress!==null} type="submit">{progress===null ? tool.server ? "Upload and process" : "Process file" : "Processing…"}</button>
      {progress!==null && (
        <div>
          <progress aria-label="Processing progress" value={progress || undefined} max={1} />
          <LoadingSkeleton label="Preparing your download…" layout="result" />
        </div>
      )}
      {output && <div className="workspace-result">
        <a className="workspace-primary" href={output.url} download={output.name}><ArrowDownToLine size={16}/> Download {output.name.split(".").pop()?.toUpperCase()}</a>
        {output.preview && <details><summary>Preview PDF</summary><iframe src={output.url} title="Generated PDF preview" loading="lazy" /></details>}
      </div>}
    </form>
  );
}

export function ToolDirectory() {
  const [query,setQuery] = useState("");
  const [group,setGroup] = useState<Group|"All">("All");
  const [active,setActive] = useState<Tool>();
  const [recent,setRecent] = useState(readRecent);
  const filtered = tools.filter(tool=>(group==="All" || tool.group===group) && tool.title.toLowerCase().replace("→","to").includes(query.trim().toLowerCase().replace("→","to")));
  function open(tool:Tool) {
    setActive(tool);
    requestAnimationFrame(()=>document.getElementById("active-tool")?.scrollIntoView({block:"nearest"}));
  }
  function remember(id:string) {
    const next = [id,...recent.filter(previous=>previous!==id)].slice(0,6);
    setRecent(next);
    try {localStorage.setItem(historyKey,JSON.stringify(next));} catch { /* Storage can be disabled. */ }
  }
  const shortcuts = (ids:string[]) => ids.map(id=>{
    const tool = tools.find(item=>item.id===id);
    return tool && <button type="button" key={id} onClick={()=>open(tool)}>{tool.title}</button>;
  });
  return <section id="toolkit" className="workspace">
    <div className="container">
      <h2>PDF tools</h2>
      <label className="workspace-search"><Search size={19} aria-hidden="true"/><input type="search" aria-label="Search tools" placeholder="Search PDF tools…" value={query} onChange={event=>setQuery(event.target.value)}/></label>
      <div className="workspace-filters" aria-label="Tool categories">
        {(["All",...groups] as const).map(item=><button type="button" key={item} aria-pressed={group===item} onClick={()=>setGroup(item)}>{item}</button>)}
      </div>
      {!query && group==="All" && <div className="workspace-shortcuts"><div><h3>Popular</h3>{shortcuts(popular)}</div>{recent.length>0 && <div><h3>Recently used</h3>{shortcuts(recent)}</div>}</div>}
      <div id="active-tool">{active && <ToolForm key={active.id} tool={active} onSuccess={()=>remember(active.id)}/>}</div>
      {filtered.length===0 && <p>No matching tools.</p>}
      {groups.map(item=>{
        const entries = filtered.filter(tool=>tool.group===item);
        return entries.length>0 && <section key={item} id={item==="Security" ? "security" : undefined} className="workspace-category">
          <h3>{item}</h3><div className="workspace-grid">{entries.map(tool=><button className="workspace-card" type="button" key={tool.id} onClick={()=>open(tool)} aria-pressed={active?.id===tool.id}><FileText size={18} aria-hidden="true"/><span>{tool.title}</span><ArrowUpRight size={15} aria-hidden="true"/></button>)}</div>
        </section>;
      })}
    </div>
  </section>;
}
