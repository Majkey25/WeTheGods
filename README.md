<div align="center">

<img src="src/assets/monogram.svg" width="72" alt="WeTheGods monogram" />

# WeTheGods

Official website of **WeTheGods**, an alternative metalcore band from Uherské Hradiště, Czech Republic.

[![CI](https://github.com/Majkey25/WeTheGods/actions/workflows/ci.yml/badge.svg)](https://github.com/Majkey25/WeTheGods/actions/workflows/ci.yml)
[![Deploy](https://github.com/Majkey25/WeTheGods/actions/workflows/deploy.yml/badge.svg)](https://github.com/Majkey25/WeTheGods/actions/workflows/deploy.yml)
[![Website](https://img.shields.io/website?url=https%3A%2F%2Fmajkey25.github.io%2FWeTheGods%2F&label=site)](https://majkey25.github.io/WeTheGods/)
[![Astro](https://img.shields.io/badge/Astro-7-BC52EE?logo=astro&logoColor=white)](https://astro.build)
[![Node](https://img.shields.io/badge/node-%E2%89%A522.23.4-339933?logo=nodedotjs&logoColor=white)](.nvmrc)
[![Dependabot](https://img.shields.io/badge/dependabot-enabled-025E8C?logo=dependabot&logoColor=white)](.github/dependabot.yml)
[![Last commit](https://img.shields.io/github/last-commit/Majkey25/WeTheGods)](https://github.com/Majkey25/WeTheGods/commits/main)

**[majkey25.github.io/WeTheGods](https://majkey25.github.io/WeTheGods/)** · soon at **wethegods.cz**

</div>

## Features

This branch has three motion previews. Set `WTG_CUT` to `eclipse`, `fracture` or `sleeves` before starting Astro. Leave it unset for the original site. Each build uses the same content and routes in both languages.

| Preview  | Interaction                                                                                                             |
| -------- | ----------------------------------------------------------------------------------------------------------------------- |
| Eclipse  | Move the pointer across the stage. Activate the lens to switch shots.                                                   |
| Fracture | Hold the photo and drag to open the cracks. Release to change the photo. The next button also supports Space and Enter. |
| Sleeves  | Drag the covers or use the arrow keys. Select the centre cover to open its release.                                     |

- **Signal-interference look**: a 2-second homepage intro on the WTG emblem, RGB-split distortion on hover for text and photos, a looping glitch on the footer logo, film grain and scanlines. All CSS, stepped animations, off under `prefers-reduced-motion`. Direct links to other pages open without the intro.
- **Dark and light themes**: the light theme inverts the palette and turns the hero footage into a negative. The new theme surges out of the moon/sun switch with a view transition.
- **Seven pages, two languages**: Home, Shows, Music, Videos, About, Gallery and Contact in English (`/`) and Czech (`/cs/`), with `hreflang` alternates. Links prerender on hover and pages change with a native cross-document view transition.
- **Events with their own pages**: shows, releases, parties and signings, each with details, directions and a downloadable calendar file (`.ics`). Finished events move to the archive during the nightly rebuild.
- **Everything editable without code**: shows, releases, videos, gallery, line-up, About text and site settings live in [`src/data`](src/data) and are edited through [Pages CMS](https://pagescms.org) ([guide in Czech](docs/editace.md)). Every field is validated at build time, so a broken edit never reaches the live site.
- **Contact form without a server**: Web3Forms relays messages when `web3forms_access_key` is set in site settings. The recipient is configured separately in Web3Forms. Provider spam filters and a hidden honeypot apply; without JavaScript, the browser submits to the provider's confirmation page. Without a key, the contact email remains available.
- **Fast by default**: static HTML with no client framework, responsive AVIF/WebP images, a deferred hero loop (size-capped, skipped on slow connections), self-hosted fonts with metric-matched fallbacks, SVG icons instead of font glyphs, and YouTube players that load only on click.
- **Search metadata**: localized titles and descriptions, canonical and language alternates, Open Graph cards, CMS-generated sitemap with gallery images, consistent band/release/concert structured data and build-time artifact checks. [Search and performance guide](docs/seo.md).

## When a show moves into the archive

A show stays in the upcoming list for its whole calendar date in Prague. The build compares dates, so a concert can still appear there after the last song.

```mermaid
flowchart TD
    Data["shows.yaml"] --> Events["Build event records"]
    Events --> Day{"Today or later in Prague?"}
    Day -->|Yes| Up["Upcoming, earliest first"]
    Day -->|No| Past["Archive, newest first"]
    Events --> Files["Calendar file for each event"]
```

Change a date once in [shows.yaml](src/data/shows.yaml). [The event loader](src/content.ts) prepares both lists and the [calendar route](src/pages/shows/%5Bslug%5D.ics.ts) uses the same records. The scheduled deployment refreshes the static split even on days when nobody edits the site.

## Stack

| Layer     | Choice                                                      |
| --------- | ----------------------------------------------------------- |
| Framework | [Astro 7](https://astro.build), static output               |
| Styling   | Plain CSS with custom properties                            |
| Images    | `astro:assets` + `sharp` (AVIF with WebP fallback)          |
| Fonts     | Astro Fonts API: Clash Display, Geist, JetBrains Mono       |
| Hosting   | GitHub Pages, deployed by GitHub Actions                    |
| Content   | YAML in `src/data`, edited in Pages CMS, validated with Zod |
| Quality   | Prettier, `astro check` (TypeScript strict), Lighthouse CI  |

## CI/CD

| Workflow                                     | Trigger                                    | Job                                                                          |
| -------------------------------------------- | ------------------------------------------ | ---------------------------------------------------------------------------- |
| [`ci.yml`](.github/workflows/ci.yml)         | every pull request and push to `main`      | Prettier → `astro check` → build → artifact checks → Lighthouse              |
| [`deploy.yml`](.github/workflows/deploy.yml) | push to `main`, daily at 03:17 UTC, manual | Format and type checks → build with the Pages URL → artifact checks → deploy |

Actions are pinned to commit SHAs and kept current by Dependabot. Workflows run with read-only
tokens; only the deploy job gets `pages: write`. The site URL and base path come from the Pages
settings, so the move to wethegods.cz needs no code change.

## Content and media

Live photos by Petr Ovsík / [Petrov Visuals](https://petrovvisuals.com/). Music videos, artwork, logos and photos are © WeTheGods and
are not covered by any open-source licence.
