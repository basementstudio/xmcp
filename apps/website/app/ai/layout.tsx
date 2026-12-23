import Link from "next/link";
import localFont from "next/font/local";
import { ModeToggle } from "@/components/layout/mode-toggle";
import { XMCP_MARK } from "@/lib/xmcp-mark";
import { playIntro } from "./intro";
import { MachineTerminal } from "./machine-terminal";
import styles from "./machine.module.css";

const terminal = localFont({
  src: [
    {
      path: "../fonts/jetbrains-mono/JetBrainsMono-Regular.woff2",
      weight: "400",
      style: "normal",
    },
    {
      path: "../fonts/jetbrains-mono/JetBrainsMono-Bold.woff2",
      weight: "700",
      style: "normal",
    },
    {
      path: "../fonts/jetbrains-mono/JetBrainsMono-Italic.woff2",
      weight: "400",
      style: "italic",
    },
  ],
  variable: "--font-term",
  adjustFontFallback: false,
});

export const viewport = { themeColor: "#050505", colorScheme: "dark" };

export default function MachineLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className={`${styles.screen} ${terminal.variable}`}>
      <canvas
        data-intro
        aria-hidden="true"
        className={styles.intro}
        suppressHydrationWarning
      />
      <script
        dangerouslySetInnerHTML={{ __html: `(${playIntro.toString()})()` }}
      />
      <Link
        href="/ai/home"
        aria-label="xmcp home"
        className={styles.mark}
        data-print="wordmark"
      >
        <span aria-hidden="true">{XMCP_MARK}</span>
      </Link>
      <MachineTerminal>{children}</MachineTerminal>
      <ModeToggle mode="machine" />
    </div>
  );
}
