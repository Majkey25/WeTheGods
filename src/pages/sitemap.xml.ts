import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { getImage } from 'astro:assets';
import { getClips, getEvents, getReleases } from '../content';
import { langs, pages, pageUrl, type Lang } from '../i18n';

const xml = (text: string) =>
  text.replace(
    /[<>&"']/g,
    (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c]!,
  );

export const GET: APIRoute = async ({ site }) => {
  if (!site) throw new Error('Sitemap requires the configured site URL');
  const { all } = await getEvents();
  const image = async (src: ImageMetadata, width: number, quality?: number) =>
    new URL(
      (
        await getImage({
          src,
          width: Math.min(width, src.width),
          format: 'webp',
          ...(quality && { quality }),
        })
      ).src,
      site,
    ).href;
  const [about] = await getCollection('about');
  const members = await getCollection('members');
  const covers = await Promise.all((await getReleases()).map((r) => image(r.cover, 700)));
  const portraits = await Promise.all(members.map(({ data }) => image(data.photo, 480)));
  const posters = await Promise.all(
    (await getClips()).flatMap((clip, i) =>
      clip.thumbnail ? [image(clip.thumbnail, i === 0 ? 1280 : 960)] : [],
    ),
  );
  const photos = await Promise.all(
    (await getCollection('gallery'))
      .sort((a, b) => a.id.localeCompare(b.id))
      .map(({ data }) => image(data.image, 1600, 72)),
  );
  const pageImages: Record<string, string[]> = {
    '': [...photos.slice(0, 5), ...covers, ...portraits],
    gallery: photos,
    music: covers,
    about: about ? [await image(about.data.photo, 1000), ...portraits] : portraits,
    videos: posters,
  };
  const routes = [
    ...pages.map((page) => ({
      path: (lang: Lang) => pageUrl(lang, page),
      photos: pageImages[page] ?? [],
    })),
    ...all.map((event) => ({
      path: (lang: Lang) => `${pageUrl(lang, 'shows')}${event.slug}/`,
      photos: [],
    })),
  ];
  const entries = routes.flatMap(({ path, photos }) =>
    langs.map(
      (lang) =>
        `<url><loc>${xml(new URL(path(lang), site).href)}</loc>${[...langs, 'x-default' as const]
          .map(
            (l) =>
              `<xhtml:link rel="alternate" hreflang="${l}" href="${xml(new URL(path(l === 'x-default' ? 'en' : l), site).href)}"/>`,
          )
          .join(
            '',
          )}${photos.map((photo) => `<image:image><image:loc>${xml(photo)}</image:loc></image:image>`).join('')}</url>`,
    ),
  );
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">${entries.join('')}</urlset>`,
    {
      headers: { 'Content-Type': 'application/xml; charset=utf-8' },
    },
  );
};
