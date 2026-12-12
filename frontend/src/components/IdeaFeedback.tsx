import {useState} from "react";
import {ArrowUpRight} from "lucide-react";

export function IdeaFeedback() {
  const [suggestion,setSuggestion] = useState("");
  return <section className="workspace workspace-feedback">
    <div className="container">
      <h2>Something missing?</h2>
      <p>Drop your idea. Help us build a better PDF toolkit.</p>
      <form onSubmit={event=>{
        event.preventDefault();
        if (!suggestion.trim()) return;
        const url = new URL("https://x.com/intent/tweet");
        url.searchParams.set("text",suggestion.trim()+" — PdfFinalBoss");
        url.searchParams.set("url",import.meta.env.VITE_SITE_URL || "https://pdf-final-boss.vercel.app/");
        window.open(url,"_blank","noopener,noreferrer");
      }}>
        <textarea aria-label="Your feature idea" placeholder="Your next feature idea..." required maxLength={220} value={suggestion} onChange={event=>setSuggestion(event.target.value)}/>
        <button className="workspace-primary" type="submit" disabled={!suggestion.trim()}>
          <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.64 7.584H.47l8.6-9.835L0 1.153h7.594l5.243 6.932 6.064-6.932ZM17.61 20.644h2.039L6.487 3.24H4.298L17.61 20.644Z"/></svg>
          <span>Share idea</span><ArrowUpRight className="workspace-feedback-arrow" size={16} aria-hidden="true"/>
        </button>
      </form>
    </div>
  </section>;
}
