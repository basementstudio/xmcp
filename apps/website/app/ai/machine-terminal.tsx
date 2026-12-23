"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { machineSections } from "@/lib/machine-path";
import styles from "./machine.module.css";

const EDITABLE =
  "input, textarea, select, [role=textbox], [role=combobox], [role=dialog], dialog";

/** The next link on the page, starting from the focused one or what's on screen. */
function findLink(main: HTMLElement, step: 1 | -1) {
  const links = Array.from(
    main.querySelectorAll<HTMLElement>("a[href], button")
  );
  const index = links.findIndex((link) => link === document.activeElement);
  if (index >= 0) return links[index + step];
  const visible = links.findIndex(
    (link) => link.getBoundingClientRect().top >= 0
  );
  if (step === 1) return links[visible];
  return visible < 0 ? links.at(-1) : links[visible - 1];
}

export function MachineTerminal({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const nav = useRef<HTMLElement>(null);
  const main = useRef<HTMLElement>(null);
  const [shortcuts, setShortcuts] = useState(true);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target;
      if (
        !nav.current ||
        !main.current ||
        event.defaultPrevented ||
        event.isComposing ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.shiftKey ||
        !(target instanceof HTMLElement) ||
        target.isContentEditable ||
        target.closest(EDITABLE)
      ) {
        return;
      }

      const links = Array.from(nav.current.querySelectorAll("a"));
      const index = links.findIndex((link) => link === target);
      if (index >= 0) {
        const next: Record<string, number> = {
          ArrowLeft: (index + links.length - 1) % links.length,
          ArrowRight: (index + 1) % links.length,
          Home: 0,
          End: links.length - 1,
        };
        if (Object.hasOwn(next, event.key)) {
          event.preventDefault();
          links[next[event.key]].focus();
          return;
        }
      }

      if (!shortcuts) return;
      const key = event.key.toLowerCase();
      if (key === "j" || key === "k") {
        event.preventDefault();
        findLink(main.current, key === "j" ? 1 : -1)?.focus();
        return;
      }

      if (event.repeat) return;
      const link = links.find(
        (item) => item.getAttribute("aria-keyshortcuts") === key
      );
      if (!link) return;
      event.preventDefault();
      link.click();
      // Continue from the page that opens, not from the middle of the menu.
      main.current.focus({ preventScroll: true });
    }

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [shortcuts]);

  return (
    <div className={styles.terminal}>
      <nav
        ref={nav}
        aria-label="Machine index"
        className={styles.pages}
        data-print
      >
        {Object.entries(machineSections).map(([section, key]) => {
          const href = `/ai/${section}`;
          const label =
            section === "faq"
              ? "FAQ"
              : section[0].toUpperCase() + section.slice(1);
          const index = section.indexOf(key);
          return (
            <Link
              key={section}
              href={href}
              prefetch={false}
              aria-label={label}
              aria-keyshortcuts={shortcuts ? key : undefined}
              aria-current={
                pathname === href
                  ? "page"
                  : pathname.startsWith(href + "/")
                    ? "location"
                    : undefined
              }
            >
              {label.slice(0, index)}
              <span>{label[index]}</span>
              {label.slice(index + 1)}
            </Link>
          );
        })}
      </nav>
      <main ref={main} id="main-content" tabIndex={-1} data-print>
        {children}
      </main>
      <div className={styles.keys} data-print>
        {shortcuts && (
          <span>
            <kbd>J</kbd>/<kbd>K</kbd> next/previous link
          </span>
        )}
        <button
          type="button"
          aria-pressed={shortcuts}
          onClick={() => setShortcuts(!shortcuts)}
        >
          Letter keys{" "}
          <span aria-hidden="true">[{shortcuts ? "on" : "off"}]</span>
        </button>
      </div>
    </div>
  );
}
