"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { machinePath } from "@/lib/machine-path";
import styles from "./mode-toggle.module.css";

export function ModeToggle({ mode }: { mode: "human" | "machine" }) {
  const pathname = usePathname();
  const machine = mode === "machine";
  const [footerVisible, setFooterVisible] = useState(false);

  useEffect(() => {
    if (machine) return;
    const footer = document.querySelector(".site-footer-bottom");
    if (!footer) return;
    const observer = new IntersectionObserver(([entry]) =>
      setFooterVisible(entry.isIntersecting)
    );
    observer.observe(footer);
    return () => observer.disconnect();
  }, [machine]);

  const humanPath = machine
    ? pathname === "/ai/home"
      ? "/"
      : pathname.slice("/ai".length)
    : pathname;
  const machineHref = machinePath(humanPath) ?? "/ai/home";

  // Cross modes with a document navigation so the persistent WebGL renderer
  // and site providers only run in the human view.
  return (
    <nav
      aria-label="Site mode"
      className={styles.toggle}
      data-faded={footerVisible}
    >
      {machine ? (
        <a href={humanPath}>Human</a>
      ) : (
        <span aria-current="page">Human</span>
      )}
      {machine ? (
        <span aria-current="page">Machine</span>
      ) : (
        <a href={machineHref}>Machine</a>
      )}
    </nav>
  );
}
