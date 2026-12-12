import { useEffect, useRef, useState } from "react";
import { ArrowDownToLine, ArrowUpRight, FileText, Search, Upload } from "lucide-react";
import { groups, tools, type Group, type Tool } from "@/services/toolCatalog";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import type { JobProgress } from "@/services/api";
import { canRunInWorker, openPdfWorker } from "@/services/pdfWorkerClient";
import { localPdfBlob, localQpdfTools, runLocalQpdf, supportsLocalQpdf } from "@/services/localQpdf";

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
  const [progress,setProgress] = useState<JobProgress|null>(null);
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const [fieldNames,setFieldNames] = useState("");
  const [preview,setPreview] = useState<string>();
  const [preferServer,setPreferServer] = useState(false);
  const qpdfTool = localQpdfTools.find(id=>id===tool.id);
  const localAvailable = !!qpdfTool && supportsLocalQpdf();
  const useServer = !!tool.server && (!localAvailable || preferServer);
  const [output,setOutput] = useState<{url:string; name:string; preview:boolean}>();
  const mounted = useRef(false);
  const running = useRef<AbortController | null>(null);
  const session = useRef<ReturnType<typeof openPdfWorker> | null>(null);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      running.current?.abort();
      session.current?.close();
      session.current = null;
    };
  }, []);
  useEffect(() => {
    if (output) return () => URL.revokeObjectURL(output.url);
  },[output]);
  useEffect(() => {
    if (preview) return () => URL.revokeObjectURL(preview);
  },[preview]);
  useEffect(() => {
    if (tool.id !== "fill" || !files[0]) return;
    let active = true;
    const inspect = async () => {
      if (canRunInWorker(tool.id)) {
        let worker: ReturnType<typeof openPdfWorker> | undefined;
        try {
          session.current ??= openPdfWorker(files);
          worker = session.current;
          return await worker.inspect();
        } catch {
          worker?.close();
          if (session.current === worker) session.current = null;
          if (!active) return [];
        }
      }
      return (await import("@/services/pdfEdit")).formFields(files[0]);
    };
    inspect().then(names=>{
      if (active) setFieldNames(names.length ? names.join(", ") : "No interactive form fields");
    }).catch(()=>{
      if (active) setFieldNames("Could not read the PDF form");
    });
    return () => {active=false;};
  },[files,tool.id]);

  function select(incoming:File[]) {
    session.current?.close();
    session.current = null;
    setError("");
    setNotice("");
    setFieldNames("");
    setOutput(undefined);
    setPreview(undefined);
    if (incoming.some(file=>file.size===0 || !tool.accept.split(",").some(ext=>file.name.toLowerCase().endsWith(ext)))) {
      setFiles([]);
      setError("Choose nonempty files in the supported format: "+tool.accept);
      return;
    }
    setFiles(tool.multiple ? incoming : incoming.slice(0,1));
  }

  async function run(event:React.FormEvent) {
    event.preventDefault();
    if (running.current) return;
    if (!files.length) {setError("Choose a file first."); return;}
    if ((tool.id === "replace" || tool.id === "compare") && files.length !== 2) {setError("Choose exactly two PDFs."); return;}
    if (tool.id === "merge" && files.length<2) {setError("Choose at least two PDFs."); return;}
    setError("");
    setNotice("");
    setOutput(undefined);
    setPreview(undefined);
    setProgress({ phase: useServer ? "upload" : "process" });
    const operation = new AbortController();
    running.current = operation;
    const { signal } = operation;
    const report = (event: JobProgress) => {
      if (!signal.aborted && mounted.current) setProgress(event);
    };
    const reportPages = (fraction: number) => report({ phase: "process", fraction });
    try {
      const id = tool.id;
      let result: {blob:Blob; ext:string};
      if (qpdfTool && !useServer) {
        if (id !== "repair" && !values.password) throw new Error("Enter a PDF password.");
        const {bytes} = await runLocalQpdf({tool:qpdfTool,file:files[0],password:values.password},signal);
        result = {blob:localPdfBlob(bytes),ext:"pdf"};
      } else if (useServer) {
        const api = await import("@/services/api");
        if (id === "unlock" || id === "protect") {
          if (!values.password) throw new Error("Enter a PDF password.");
          const { blob } = await api.requestPdf("process-pdf",files[0],{operation:id,password:values.password},signal,report);
          result = {blob,ext:"pdf"};
        } else {
          const { blob } = await api.requestPdf("convert",files[0],{operation:id,delivery:"binary"},signal,report);
          result = {blob,ext:"pdf"};
        }
      } else if (id.startsWith("from-")) {
        result = await (await import("@/services/pdfExport")).exportPdf(files[0],id.slice(5),reportPages,{
          signal,
          onPreview: blob => {
            if (!signal.aborted && mounted.current) setPreview(URL.createObjectURL(blob));
          },
        });
      } else if (id.startsWith("to-")) {
        result = {blob:await (await import("@/services/pdfCreate")).createPdf(files,id.slice(3),reportPages,signal),ext:"pdf"};
      } else {
        if (canRunInWorker(id)) {
          try {
            session.current ??= openPdfWorker(files);
            result = await session.current.edit(id,values,reportPages,signal);
          } catch (error) {
            if (!(error instanceof DOMException) || error.name !== "OperationError") throw error;
            session.current?.close();
            session.current = null;
            signal.throwIfAborted();
            result = await (await import("@/services/pdfEdit")).editPdf(id,files,values,reportPages,signal);
          }
        } else {
          result = await (await import("@/services/pdfEdit")).editPdf(id,files,values,reportPages,signal);
        }
      }
      signal.throwIfAborted();
      if (!result.blob.size) throw new Error("The tool returned an empty file.");
      if (!mounted.current) return;
      setOutput({url:URL.createObjectURL(result.blob),name:files[0].name.replace(/\.[^.]+$/,"")+"-"+id+"."+result.ext,preview:result.ext==="pdf" && id!=="protect"});
      onSuccess();
    } catch (reason) {
      if (mounted.current) {
        if (signal.aborted) {
          setPreview(undefined);
          setNotice("Cancelled.");
        } else setError(reason instanceof Error ? reason.message : "This file could not be processed.");
      }
    } finally {
      running.current = null;
      if (mounted.current) setProgress(null);
    }
  }

  return (
    <form className="workspace-panel" onSubmit={run} data-pdf-processing={progress ? "" : undefined}>
      <h3>{tool.title}</h3>
      {tool.note && <p>{tool.note}</p>}
      <p>{useServer ? "This tool sends your selected file to the conversion server when you submit." : "This tool processes your files in your browser."}</p>
      {localAvailable && (
        <label><input type="checkbox" checked={preferServer} disabled={progress!==null} onChange={event=>setPreferServer(event.target.checked)} /> Use server processing</label>
      )}
      <label className="workspace-drop" onDragOver={event=>event.preventDefault()} onDrop={event=>{
        event.preventDefault();
        if (progress===null) select(Array.from(event.dataTransfer.files));
      }}>
        <Upload size={20} aria-hidden="true" />
        <span className="workspace-picker-action">{files.length ? "Change " : "Choose "}{tool.multiple ? "files" : "file"}</span>
        <span className="workspace-picker-hint">or drop {tool.multiple ? "files" : "a file"} here</span>
        <input aria-label={tool.multiple ? "Choose files" : "Choose a file"} type="file" accept={tool.accept} multiple={tool.multiple} disabled={progress!==null} onChange={event=>{
          const chosen = Array.from(event.currentTarget.files ?? []);
          if (chosen.length) select(chosen);
          event.currentTarget.value = "";
        }} />
      </label>
      {files.length>0 && <ol className="workspace-files">
        {files.map((file,index)=><li key={index}><span>{file.name}</span>{files.length>1 && <button type="button" disabled={!index || progress!==null} aria-label={"Move "+file.name+" earlier"} onClick={()=>{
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
      {notice && <p role="status">{notice}</p>}
      <button className="workspace-primary" disabled={progress!==null} type="submit">{progress===null ? useServer ? "Upload and process" : "Process file" : "Processing…"}</button>
      {progress!==null && (
        <div className="workspace-job">
          <progress aria-label={progress.phase + " progress"} value={progress.fraction} max={1} />
          <LoadingSkeleton label={progress.phase === "upload" ? "Uploading file…" : progress.phase === "download" ? "Receiving PDF…" : useServer ? "Waiting for the server to process your file…" : progress.fraction===1 ? "Preparing download…" : "Processing locally…"} layout="result" />
          <button className="workspace-cancel" type="button" onClick={() => {
            running.current?.abort();
            session.current?.close();
            session.current = null;
          }}>Cancel</button>
        </div>
      )}
      {preview && <img className="workspace-page-preview" src={preview} alt="Preview of the first exported page" />}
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
