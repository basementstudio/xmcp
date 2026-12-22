import { headingComponents } from "@/components/markdown/headings";
import type { MDXComponents } from "mdx/types";
import { slugifyCategory } from "@/app/templates/utils/slug";
import { MDXRemote } from "next-mdx-remote/rsc";
import { Children, type ComponentProps, type ReactElement } from "react";
import { highlight } from "fumadocs-core/highlight";
import type { BundledLanguage } from "shiki";
import { getMDXComponents } from "@/components/mdx-components";
import { ArticleCodeBlock } from "@/components/codeblock";
import { xmcpAyuDarkTheme, xmcpLightTheme } from "@/lib/shiki-theme";

async function renderHighlightedCodeBlock(code: string, lang: string) {
  try {
    return await highlight(code, {
      lang: lang as BundledLanguage,
      themes: { light: xmcpLightTheme, dark: xmcpAyuDarkTheme },
      // Match docs: shared code-block styles own the background.
      defaultColor: false,
      components: {
        pre: ({ ref, ...props }) => (
          <ArticleCodeBlock ref={ref} {...props} language={lang} />
        ),
      },
    });
  } catch {
    return await highlight(code, {
      lang: "plaintext",
      themes: { light: xmcpLightTheme, dark: xmcpAyuDarkTheme },
      // Match docs: shared code-block styles own the background.
      defaultColor: false,
      components: {
        pre: ({ ref, ...props }) => (
          <ArticleCodeBlock ref={ref} {...props} language={lang} />
        ),
      },
    });
  }
}

async function ReadmePre(props: ComponentProps<"pre">) {
  const code = Children.only(props.children) as ReactElement;
  const codeProps = code.props as ComponentProps<"code">;
  const content = codeProps.children;

  if (typeof content !== "string") {
    return <ArticleCodeBlock>{props.children}</ArticleCodeBlock>;
  }

  let lang =
    codeProps.className
      ?.split(" ")
      .find((value) => value.startsWith("language-"))
      ?.slice("language-".length) ?? "text";

  if (lang === "mdx") lang = "md";

  return renderHighlightedCodeBlock(content.trimEnd(), lang);
}

function ReadmeImg(props: ComponentProps<"img">) {
  const { src } = props;
  if (!src || typeof src !== "string") return null;
  const isRemote = /^https?:\/\//i.test(src);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      {...props}
      src={src}
      alt={props.alt ?? ""}
      loading="lazy"
      decoding="async"
      referrerPolicy={isRemote ? "no-referrer" : undefined}
      className="inline-block max-w-full h-auto rounded-lg"
    />
  );
}

export function TemplateReadmeContent({
  source,
  components,
}: {
  source: string;
  components?: MDXComponents;
}) {
  const renderers =
    components ??
    getMDXComponents({
      pre: ReadmePre,
      img: ReadmeImg as never,
    });
  // Unlike compiled docs, remote READMEs don't get heading IDs automatically.
  // Keep walkthrough links such as #run-locally working in both views.
  const Heading = components ? "h2" : headingComponents.h2;
  const body = (
    <MDXRemote
      source={source}
      components={{
        ...renderers,
        h2: ({ children }) => (
          <Heading
            id={
              typeof children === "string"
                ? slugifyCategory(children)
                : undefined
            }
          >
            {children}
          </Heading>
        ),
      }}
    />
  );
  return components ? (
    body
  ) : (
    <div className="prose prose-invert max-w-none">{body}</div>
  );
}
