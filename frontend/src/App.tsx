import { lazy, Suspense, useEffect } from "react";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { Home } from "@/pages/Home";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";

const BuyMeCoffeePage = lazy(() => import("@/pages/BuyMeCoffeePage"));

export function App() {
  useEffect(() => {
    const update = () => document.documentElement.toggleAttribute("data-page-hidden", document.hidden);
    update();
    document.addEventListener("visibilitychange", update);
    return () => {
      document.removeEventListener("visibilitychange", update);
      document.documentElement.removeAttribute("data-page-hidden");
    };
  }, []);

  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="system" storageKey="theme">
        <BrowserRouter>
          <Suspense fallback={<LoadingSkeleton label="Loading page…" layout="page" />}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/buy-me-a-coffee" element={<BuyMeCoffeePage />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
        <Toaster position="top-center" closeButton richColors />
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
