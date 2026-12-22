import Link from "next/link";
import localFont from "next/font/local";
import { ModeToggle } from "@/components/layout/mode-toggle";
import { XMCP_MARK } from "@/lib/xmcp-mark";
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
      <Link href="/ai/home" aria-label="xmcp home" className={styles.mark}>
        <span aria-hidden="true">{XMCP_MARK}</span>
      </Link>
      <div className={styles.terminal}>
        <main id="main-content">{children}</main>
      </div>
      <ModeToggle mode="machine" />
    </div>
  );
}
