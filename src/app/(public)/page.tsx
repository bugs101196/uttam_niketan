import { BookOpen, Languages, Users } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { SchoolLogo } from "@/components/layout/school-logo";
import { SchoolPlace } from "@/components/layout/school-place";
import { NoticeCard } from "@/components/notice-card";
import { Card, CardContent, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { albums } from "@/content/gallery";
import type { Locale } from "@/i18n/config";
import { getI18n } from "@/i18n/server";
import { formatNoticeDate, highlightedNotices } from "@/lib/notices";
import { getPublishedNotices } from "@/services/notices";

// Fixed, display-only pairing with home.highlights (same order in both languages).
const highlightIcons = [BookOpen, Languages, Users];

export default async function HomePage() {
  const { locale, t } = await getI18n();
  const home = t.home;
  const other: Locale = locale === "hi" ? "en" : "hi";
  const notices = await getPublishedNotices();
  const important = highlightedNotices(notices);
  const latest = notices.slice(0, 3);
  const photos = albums
    .flatMap((album) => album.photos.map((photo, i) => ({ photo, href: `/gallery/${album.id}/${i + 1}` })))
    .slice(0, 4);

  return (
    <>
      <section className="bg-brand text-brand-contrast">
        <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-14 sm:py-20 md:flex-row md:items-center md:justify-between">
          <div className="animate-rise">
            <h1 className="text-4xl font-bold sm:text-5xl">{home.title}</h1>
            <p className="mt-2 text-xl font-semibold sm:text-2xl">
              <SchoolPlace place={t.meta.place} />
            </p>
            <p className="mt-3 inline-block rounded-md bg-accent px-3 py-1 font-bold text-foreground">
              {t.meta.classRange}
            </p>
            <p className="mt-4 max-w-2xl text-lg opacity-90 sm:text-xl">{home.tagline}</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link
                href="/admissions"
                className="flex min-h-12 items-center justify-center rounded-lg bg-accent px-6 font-semibold text-foreground hover:brightness-95"
              >
                {home.ctaAdmissions}
              </Link>
              <Link
                href="/contact"
                className="flex min-h-12 items-center justify-center rounded-lg border border-white/40 px-6 font-semibold hover:bg-white/10"
              >
                {home.ctaContact}
              </Link>
            </div>
          </div>
          <div className="animate-rise-delayed mx-auto shrink-0 drop-shadow-2xl md:mx-0">
            <SchoolLogo size={260} alt={t.logoAlt} priority />
          </div>
        </div>
      </section>

      {important.length > 0 ? (
        <section aria-labelledby="important-notice" className="mx-auto max-w-6xl px-4 pt-8">
          <h2
            id="important-notice"
            className="inline-block rounded-t-lg bg-accent px-4 py-1.5 text-sm font-bold text-foreground"
          >
            {home.importantNotice}
          </h2>
          <div className="divide-y divide-border rounded-b-xl rounded-tr-xl border-2 border-accent bg-surface">
            {important.map((notice) => (
              <NoticeCard key={notice.id} notice={notice} locale={locale} headingLevel={3} framed={false} />
            ))}
          </div>
        </section>
      ) : null}

      <section className="reveal mx-auto max-w-6xl px-4 py-12" aria-labelledby="highlights">
        <h2 id="highlights" className="text-2xl font-bold text-brand">
          {home.highlightsTitle}
        </h2>
        <ul className="mt-6 grid gap-4 sm:grid-cols-3">
          {home.highlights.map((item, i) => {
            const Icon = highlightIcons[i];
            return (
              <li key={item.title}>
                <Card className="h-full border border-border bg-surface shadow-none ring-0">
                  <CardContent className="flex flex-col gap-3">
                    <span className="flex size-10 items-center justify-center rounded-lg bg-accent-soft text-brand">
                      {Icon ? <Icon className="size-5" aria-hidden /> : null}
                    </span>
                    <CardTitle className="text-lg font-semibold text-foreground">{item.title}</CardTitle>
                    <p className="text-muted">{item.body}</p>
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ul>
      </section>

      {photos.length > 0 ? (
        <section className="reveal mx-auto max-w-6xl px-4 pb-12" aria-labelledby="school-life">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4">
            <h2 id="school-life" className="text-2xl font-bold text-brand">
              {home.galleryTitle}
            </h2>
            <Link href="/gallery" className="flex min-h-11 items-center font-semibold text-brand hover:underline">
              {home.viewGallery} →
            </Link>
          </div>
          <ul className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {photos.map(({ photo, href }) => (
              <li key={href}>
                <Link href={href} className="group block overflow-hidden rounded-xl">
                  <Image
                    src={photo.image}
                    alt={photo.alt[locale]}
                    placeholder="blur"
                    sizes="(min-width: 1024px) 280px, 50vw"
                    className="aspect-[4/3] w-full object-cover transition-opacity duration-150 group-hover:opacity-90 group-focus-visible:opacity-90"
                  />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="reveal mx-auto grid max-w-6xl gap-4 px-4 sm:grid-cols-2">
        <div className="rounded-xl bg-accent-soft p-6">
          <h2 className="text-xl font-bold text-brand">{home.classesTitle}</h2>
          <p className="mt-2 text-lg">{home.classes}</p>
        </div>
        <div className="rounded-xl border border-border bg-surface p-6">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-xl font-bold text-brand">{home.noticesTitle}</h2>
            <Link href="/notices" className="flex min-h-11 items-center font-semibold text-brand hover:underline">
              {home.viewAllNotices} →
            </Link>
          </div>
          {latest.length === 0 ? (
            <p className="mt-2 text-muted">{home.noticesEmpty}</p>
          ) : (
            <ul className="mt-2 divide-y divide-border">
              {latest.map((notice) => (
                <li key={notice.id}>
                  <Dialog>
                    <DialogTrigger className="block min-h-11 w-full py-3 text-left hover:underline">
                      <span className="block text-sm text-muted">
                        <time dateTime={notice.date}>{formatNoticeDate(notice.date, locale)}</time>
                      </span>
                      <span className="font-semibold">{notice.title[locale]}</span>
                    </DialogTrigger>
                    <DialogContent>
                      <DialogHeader>
                        <p className="text-sm font-semibold text-muted">
                          <time dateTime={notice.date}>{formatNoticeDate(notice.date, locale)}</time>
                        </p>
                        <DialogTitle className="text-brand">{notice.title[locale]}</DialogTitle>
                      </DialogHeader>
                      <p className="text-base leading-relaxed">{notice.body[locale]}</p>
                      <div lang={other} className="border-t border-border pt-3">
                        <p className="font-semibold text-brand">{notice.title[other]}</p>
                        <p className="mt-1 text-sm">{notice.body[other]}</p>
                      </div>
                    </DialogContent>
                  </Dialog>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </>
  );
}
