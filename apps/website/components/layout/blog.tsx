"use client";
import { ArrowLeftIcon } from "@/components/ui/site-icons";
import { ReactNode } from "react";
import type * as PageTree from "fumadocs-core/page-tree";
import { TreeContextProvider } from "fumadocs-ui/contexts/tree";
import { AnchorProvider, TOCItemType } from "fumadocs-core/toc";
import { TableOfContents } from "./table-of-contents";
import Link from "next/link";
import { getBaseUrl } from "@/lib/base-url";
import { Icons } from "../icons";
import { CopyUrlButton } from "../blog/copy-url";

export interface BlogLayoutProps {
  tree: PageTree.Root;
  children: ReactNode;
}

export function BlogLayout({ tree, children }: BlogLayoutProps) {
  return (
    <TreeContextProvider tree={tree}>
      <main id="nd-blog-layout" className="site-page-grid">
        {children}
      </main>
    </TreeContextProvider>
  );
}

export interface BlogPageProps {
  toc?: TOCItemType[];
  children: ReactNode;
  slug?: string | string[];
  pageActions?: ReactNode;
}

export function BlogPage({
  toc = [],
  slug,
  pageActions,
  ...props
}: BlogPageProps) {
  return (
    <AnchorProvider toc={toc}>
      <article id="main-content" tabIndex={-1} className="site-article">
        <div className="site-article-content">
          <Link href="/blog" className="site-back-link">
            <ArrowLeftIcon className="inline-block align-middle" /> Back to blog
          </Link>
          {props.children}
        </div>
      </article>
      {(toc.length > 0 || pageActions) && (
        <aside className="site-page-toc blog-toc">
          {toc.length > 0 && <TableOfContents toc={toc} />}
          {slug && (
            <div className="site-page-url group">
              <Icons.link className="size-3.5 text-brand-neutral-100 group-hover:text-brand-white transition-colors" />
              <CopyUrlButton
                url={`${getBaseUrl()}/blog/${slug}`}
                className="group-hover:text-brand-white transition-colors"
              />
            </div>
          )}
          {pageActions && (
            <div className="site-page-actions">{pageActions}</div>
          )}
        </aside>
      )}
    </AnchorProvider>
  );
}
