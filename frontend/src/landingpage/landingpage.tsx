import { useEffect, useState } from "react";

import "./tokens.css";

import Navbar from "./sections/Navbar";
import Hero from "./sections/Hero";
import CompliancePainPoints from "./sections/CompliancePainPoints";
import ComplianceWorkflow from "./sections/Complianceworkflow";
import Features from "./sections/Features";
import Comparison from "./sections/Comparison";
import Footer from "./sections/Footer";

import BookDemoDialog from "./dialogs/BookDemoDialog";
import WatchDemoDialog from "./dialogs/WatchDemoDialog";

export default function LandingPage() {
  const [scrolled, setScrolled] = useState(false);
  const [openBookDemo, setOpenBookDemo] = useState(false);
  const [openWatchDemo, setOpenWatchDemo] = useState(false);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 24);
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <div id="home" className="nomi-landing">
      <Navbar scrolled={scrolled} />

      <main>
        <Hero
          onBookDemo={() => setOpenBookDemo(true)}
          onWatchDemo={() => setOpenWatchDemo(true)}
        />

        <CompliancePainPoints />
        <ComplianceWorkflow />
        <Features />
        <Comparison />
      </main>

      <Footer />

      <BookDemoDialog
        open={openBookDemo}
        onClose={() => setOpenBookDemo(false)}
      />
      <WatchDemoDialog
        open={openWatchDemo}
        onClose={() => setOpenWatchDemo(false)}
      />
    </div>
  );
}
