import { Children, isValidElement, type ReactNode } from "react";

export function readCode(nodes: ReactNode): {
  source: string;
  language?: string;
} {
  let source = "";
  let language: string | undefined;
  Children.forEach(nodes, (node) => {
    if (typeof node === "string" || typeof node === "number") source += node;
    else if (
      isValidElement<{
        children?: ReactNode;
        className?: string;
        "data-language"?: string;
      }>(node)
    ) {
      const nested = readCode(node.props.children);
      source += nested.source;
      language ??=
        node.props["data-language"] ??
        node.props.className?.match(/(?:^|\s)language-([\w-]+)/)?.[1] ??
        nested.language;
    }
  });
  return { source, language };
}
