import type { ReactNode } from "react";

/**
 * The frame of a legal page: a title, the date it was last changed, and its sections.
 * The column is about 65 characters wide (max-w-prose), so a long legal text stays easy to read.
 */
export function LegalDocument({
  title,
  updated,
  intro,
  children,
}: {
  title: string;
  updated: string;
  intro?: string;
  children: ReactNode;
}) {
  return (
    <article className="mx-auto max-w-prose space-y-8">
      <header>
        <p className="text-sm font-medium text-teal-700">LivGastro</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-brand-600">
          {title}
        </h1>
        <p className="mt-2 text-sm text-[var(--lg-body)]">
          Last updated: {updated}
        </p>
        {intro ? (
          <p className="mt-4 leading-relaxed text-[var(--lg-body)]">{intro}</p>
        ) : null}
      </header>
      {children}
    </article>
  );
}

/** One headed part of a legal page. */
export function LegalSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-bold text-brand-600">{title}</h2>
      <div className="space-y-3 leading-relaxed text-[var(--lg-body)]">
        {children}
      </div>
    </section>
  );
}

/** A bulleted list inside a section. */
export function LegalList({ children }: { children: ReactNode }) {
  return <ul className="list-disc space-y-1.5 pl-5">{children}</ul>;
}
