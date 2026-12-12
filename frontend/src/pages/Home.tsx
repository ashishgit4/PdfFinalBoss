import { lazy, Suspense, useState } from "react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { CommunityStrip } from "@/components/CommunityStrip";
import { ToolDirectory } from "@/components/ToolDirectory";
import { IdeaFeedback } from "@/components/IdeaFeedback";
import { FAQ } from "@/components/FAQ";
import { FooterWaves } from "@/components/FooterWaves";
import { GridSpotlight } from "@/components/GridSpotlight";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";

const UploadCard = lazy(() => import("@/components/UploadCard").then(module => ({default:module.UploadCard})));

export function Home() {
  const [theme, setTheme] = useState<"day" | "night">("night");
  const [classic, setClassic] = useState(false);
  return (
    <div className={`content-wrapper site-grid pdf-workspace theme-${theme}`}>
      <GridSpotlight />
      <Navbar theme={theme} onToggleTheme={() => setTheme(current => current==="day" ? "night" : "day")} />
      <main>
        <header id="features" className="workspace-hero container">
          <h1>PdfFinalBoss</h1>
          <p>Convert, edit and organize your documents for free.</p>
          <a className="workspace-primary" href="#toolkit">Browse tools</a>
        </header>
        <ToolDirectory />
        <div className="container">
          <details className="workspace-classic" onToggle={event => {if (event.currentTarget.open) setClassic(true);}}>
            <summary>Classic tools and saved passwords</summary>
            <p>The classic upload form may send files to the server as soon as you select them.</p>
            {classic && <Suspense fallback={<LoadingSkeleton label="Loading classic tools…" />}><UploadCard /></Suspense>}
          </details>
        </div>
        <FAQ />
      </main>
      <div className="workspace-end">
        <FooterWaves theme={theme} />
        <IdeaFeedback />
        <CommunityStrip />
        <Footer />
      </div>
    </div>
  );
}
export default Home;
