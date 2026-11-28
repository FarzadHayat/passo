# Passo

Offline-ready Brazilian Zouk and Lambada beat, phrasing, and musicality trainer.

Live app: **https://passo.farzadhayat.dev**

![Passo groove trainer](docs/screenshot.png)

## What it does

- **6 Zouk and Lambada grooves**: Club Zouk Remix, Cabo-Lambada, Social Zouk, Lyrical Flow, Urban R&B Zouk, and Classic Lambada, synthesized live in the browser with Web Audio.
- **Live phrasing and breaks**: Automatic breaks and drops every 16 or 32 counts (or surprise timing), plus instant bar-quantized **Break**, **Drop**, and **Half-Time** triggers.
- **Focused practice view + Settings sheet**: One clean screen for practice (with a one-screen deck on phones), plus a Settings sheet for Count Display, Count Cue, Tempo Ramp, and Layer Mix.
- **Installable offline PWA**: Works on phones and laptops with no audio files to download and screen wake-lock while playing.
- **Extensible dance registry**: Built around a declarative style registry (`src/styles/registry.ts`) so additional partner dances (Bachata, Salsa, Kizomba, West Coast Swing) plug in without rewriting the audio engine.

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| `Space` | Play / Stop |
| `Up` / `Down` | Adjust tempo +/- 1 BPM |
| `T` | Tap tempo |
| `B` | Arm Break on next bar |
| `D` | Arm Drop on next bar |
| `H` | Arm Half-Time on next bar |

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
