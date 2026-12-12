# Lumenoir website

The official website of Lumenoir, a night alarm for iPhone and Apple Watch.

| Page | Address |
| --- | --- |
| Home | https://brewmaster123.github.io/lumenoir-website/ |
| Support | https://brewmaster123.github.io/lumenoir-website/support/ |
| Privacy Policy | https://brewmaster123.github.io/lumenoir-website/privacy/ |

Built with [Astro](https://astro.build), TypeScript, [GSAP](https://gsap.com), CSS, SVG and one hand-written WebGL shader. No trackers, no cookies, no external requests.

The surface of the moon comes from NASA's Lunar Reconnaissance Orbiter ([CGI Moon Kit](https://svs.gsfc.nasa.gov/4720), NASA's Scientific Visualization Studio).

## Run it

Needs Node.js 22.23.4 or later.

```sh
npm install
npm run dev      # http://localhost:4321/lumenoir-website/
npm run build    # type check, then the finished site in dist/
npm run preview  # serves dist/
```

Every push to `main` builds and publishes the site through GitHub Actions.

## Documentation (in Russian)

- [Как развивать сайт](docs/razvitie.md)
- [Как перенести на свой сервер](docs/perenos.md)
- [Дизайн, итерации и результаты проверок](docs/dizain-i-proverki.md)

## Rights

The name, logo, texts, pictures and app screens belong to the developer of Lumenoir; all rights reserved. The fonts Poiret One and Manrope are used under the SIL Open Font License, included in `src/assets/fonts`.
