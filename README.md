# Passo

Hands-free, offline-ready Brazilian Zouk and Lambada groovebox for beat, phrasing, and musicality training.

Live app: **https://passo.farzadhayat.dev**

![Passo groove trainer](docs/screenshot.png)

## What it does

- **6 Zouk and Lambada grooves (slow to fast)**: Lyrical Flow (68), Club Zouk Remix (74), Social Zouk (82), Urban R&B Zouk (84), Cabo-Lambada (88), and Classic Lambada (94), synthesized live in the browser with Web Audio.
- **Scrolling rhythm display**: Watch every Boom, Chick, and phrase event roll across the display alongside an 8-count step strip.
- **Hands-free phrasing and tempo ramp**: Automatic breaks and drops every 16 or 32 counts (or surprise timing), plus optional Tempo Ramp that gradually speeds up each phrase.
- **Single-screen groovebox**: Pick a groove, dial in tempo (-1 / fader / +1 / Tap), toggle Ramp, pick Phrasing, hit Play, and dance.
- **Installable offline PWA**: Works on phones and laptops with dark and light themes, no audio files to download, and screen wake-lock while playing.
- **Extensible dance registry**: Built around a declarative style registry (`src/styles/registry.ts`) so additional partner dances (Bachata, Salsa, Kizomba, West Coast Swing) plug in without rewriting the audio engine.

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| `Space` | Play / Stop |
| `Up` / `Down` | Adjust tempo +/- 1 BPM |
| `T` | Tap tempo |

## Development

Requires Node.js 22+ and `pnpm`.

```bash
pnpm install
pnpm dev
```

Run checks and production build:

```bash
pnpm test
pnpm lint
pnpm build
```

Deploy to Cloudflare Workers Static Assets:

```bash
pnpm run deploy
```

## License

[MIT](LICENSE)
