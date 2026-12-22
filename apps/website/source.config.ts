import {
  defineDocs,
  defineConfig,
  frontmatterSchema,
} from "fumadocs-mdx/config";
import { z } from "zod";
import {
  rehypeCode,
  rehypeCodeDefaultOptions,
} from "fumadocs-core/mdx-plugins";
import { xmcpAyuDarkTheme, xmcpLightTheme } from "@/lib/shiki-theme";
import { componentMarkdown } from "./lib/component-markdown";
import { GUIDE_TOPICS } from "@/lib/guide-topics";

export const docs = defineDocs({
  dir: "content/docs",
  docs: {
    postprocess: {
      includeProcessedMarkdown: true,
    },
    schema: frontmatterSchema.extend({
      displayTitle: z.string().optional(),
      metadataTitle: z.string().optional(),
      ogTitle: z.string().optional(),
      ogDescription: z.string().max(120).optional(),
      lastModified: z.string().date().optional(),
      relatedGuides: z
        .array(z.string())
        .refine((slugs) => slugs.length === 2 || slugs.length === 4, {
          message: "relatedGuides must list 2 or 4 posts",
        })
        .optional(),
    }),
  },
});

export const blog = defineDocs({
  dir: "content/blog",
  docs: {
    postprocess: {
      includeProcessedMarkdown: true,
    },
    schema: frontmatterSchema.extend({
      category: z.string().optional(),
      topic: z.enum(GUIDE_TOPICS).optional(),
      order: z.number().optional(),
      featured: z.boolean().optional(),
      unlisted: z.boolean().optional(),
      hidden: z.boolean().optional(),
      previewImage: z.string().optional(),
      textureImage: z.string().optional(),
      authors: z.array(z.string()).optional(),
      date: z.string().optional(),
      lastModified: z.string().date().optional(),
      summary: z.string().optional(),
      ogTitle: z.string().optional(),
      ogDescription: z.string().max(120).optional(),
    }),
  },
});

export default defineConfig({
  mdxOptions: {
    remarkPlugins: [componentMarkdown],
    rehypeCodeOptions: {
      lazy: true,
      experimentalJSEngine: true,
      langs: ["ts", "js", "html", "tsx", "jsx", "json", "mdx", "bash", "shell"],
      inline: "tailing-curly-colon",
      themes: {
        light: xmcpLightTheme,
        dark: xmcpAyuDarkTheme,
      },
      transformers: [
        ...(rehypeCodeDefaultOptions.transformers ?? []),
        {
          name: "code-language-label",
          pre(node) {
            node.properties["data-language"] = this.options.lang;
          },
        },
      ],
    },
    rehypePlugins: [rehypeCode],
  },
});
