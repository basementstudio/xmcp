import Link from "next/link";
import { machineSections } from "@/lib/machine-path";
import styles from "./machine.module.css";

export function MachineNav({ current }: { current: string }) {
  return (
    <nav aria-label="Machine index" className={styles.pages}>
      {machineSections.map((section) => (
        <Link
          key={section}
          href={`/ai/${section}`}
          prefetch={false}
          aria-current={
            current === section
              ? "page"
              : current.startsWith(section + "/")
                ? "location"
                : undefined
          }
        >
          {section === "faq" ? "FAQ" : section}
        </Link>
      ))}
    </nav>
  );
}
