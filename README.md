<sub>*Hero made by [@ybouane](https://x.com/ybouane).*</sub>
<p align="center">
  <img src="https://crazygl.com/heroes/hero-ascii-nebula/banner-full.png" alt="ASCII Nebula" width="640">
</p>

# @crazygl/hero-ascii-nebula

The whole background is a grid of ASCII glyphs that, from afar, reads as a soft drifting nebula — dense glyphs where the cloud is thick, sparse where it thins. The pointer locally reveals hidden structure: nearby glyphs grow larger, rotate slightly, and switch to denser symbols.

## Demo
[ASCII Nebula](https://crazygl.com/hero/ascii-nebula)

## Install

```bash
npm install @crazygl/hero-ascii-nebula
```

## Usage

```tsx
import AsciiNebula from '@crazygl/hero-ascii-nebula';

export default function Hero() {
	return (
		<AsciiNebula
			heading="Hidden structure."
			densityRamp=" .:+*#@"
			glyphColor="#c9c2ff"
		/>
	);
}
```

## Customise

- **Content** — `heading` + `subheading`, two-column, or a custom node.
- **Nebula** — `densityRamp` (glyphs thin → dense) or `customChars` to swap in brand letters; `cellSize` (8–28px), `cloudScale`, `driftSpeed`, `contrast`.
- **Color** — `glyphColor` (pale violet by default) and `backgroundColor` (near-black space).
- **Pointer** — `revealRadius`, `revealStrength`, `glyphRotate` tune how the cursor condenses, enlarges, and swirls nearby glyphs.
- **Backdrop** — `transparent` to drop the background fill.

## Best for

- Developer tools, terminals and CLI products that want a "made of code" hero.
- AI / data and generative-art sites that want quiet technical texture.
- Creative-studio landing pages needing an interactive, atmospheric backdrop.



This hero is part of [CrazyGL](https://crazygl.com), a collection of production-ready WebGL, canvas, 3D, and typography effects. Every CrazyGL hero ships with an agent-ready `SKILL.md` file that helps developers and coding agents adapt the effect into custom landing pages and interactive experiences.
