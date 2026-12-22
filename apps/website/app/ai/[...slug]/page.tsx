import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TemplateReadmeContent } from "@/components/templates/detail/readme-content";
import { collectUniqueCategories } from "@/app/templates/utils/categories";
import {
  getTemplateBySlug,
  getTemplateReadme,
  getTemplates,
} from "@/app/templates/utils/content";
import {
  humanizeMetadataName,
  stripLeadingHeading,
} from "@/app/templates/utils/detail";
import { slugifyCategory } from "@/app/templates/utils/slug";
import { blogSource, source } from "@/lib/source";
import { machineComponents } from "../content";
import { DocsIndex, indexes, Templates } from "../indexes";
import { MachineNav } from "../machine-nav";
import styles from "../machine.module.css";

type Props = PageProps<"/ai/[...slug]">;

export function generateStaticParams() {
  const templates = getTemplates();
  return [
    ...Object.keys(indexes).map((section) => ({ slug: [section] })),
    ...[...source.getPages(), ...blogSource.getPages()].map((page) => ({
      slug: page.url.slice(1).split("/"),
    })),
    ...templates.map((template) => ({ slug: ["templates", template.slug] })),
    ...collectUniqueCategories(templates).map((label) => ({
      slug: ["templates", "category", slugifyCategory(label)],
    })),
  ];
}

const getDocument = cache((path: string) => {
  const [section, ...slug] = path.split("/");
  if (!slug.length && Object.hasOwn(indexes, section)) {
    return indexes[section as keyof typeof indexes];
  }
  if (section === "docs" || section === "blog") {
    const page = (section === "docs" ? source : blogSource).getPage(slug);
    if (!page) notFound();
    const Body = page.data.body;
    return {
      title: page.data.title,
      content: (
        <>
          {page.data.description && <p>{page.data.description}</p>}
          <Body components={machineComponents} />
          {path === "docs" && <DocsIndex />}
        </>
      ),
    };
  }
  if (section === "templates" && slug.length === 1) {
    const template = getTemplateBySlug(slug[0]);
    if (!template) notFound();
    return {
      title: template.name,
      content: (
        <>
          <p>{template.description}</p>
          <a href={template.repositoryUrl}>Source repository</a>
          <TemplateReadmeContent
            source={stripLeadingHeading(getTemplateReadme(template))}
            components={machineComponents}
          />
        </>
      ),
    };
  }
  if (section === "templates" && slug.length === 2 && slug[0] === "category") {
    const category = collectUniqueCategories(getTemplates()).find(
      (label) => slugifyCategory(label) === slug[1]
    );
    if (category)
      return {
        title: `${humanizeMetadataName(category)} templates`,
        content: <Templates category={category} />,
      };
  }
  notFound();
});

async function resolvePage({ params }: Props) {
  const path = (await params).slug.join("/");
  const canonical = path === "home" ? "/" : `/${path}`;
  const markdown = path === "home" ? "/index.md" : `${canonical}.md`;
  return { ...getDocument(path), path, canonical, markdown };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { title, canonical, markdown } = await resolvePage(props);
  return {
    title: `${title} | xmcp Machine view`,
    alternates: {
      canonical,
      types: { "text/markdown": markdown },
    },
    robots: { index: false, follow: true },
  };
}

export default async function MachinePage(props: Props) {
  const { title, content, path, markdown } = await resolvePage(props);
  return (
    <>
      <MachineNav current={path} />
      <article>
        <div className={styles.caption} aria-hidden="true">
          {title}
        </div>
        <header>
          <h1>{title}</h1>
          <a href={markdown}>Raw .md</a>
        </header>
        {content}
      </article>
    </>
  );
}
