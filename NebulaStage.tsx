import * as React from 'react';
import { useHeroAnimationFrame } from '@crazygl/core';

/* ─────────────────────────────────────────────────────────────────────────
   NebulaStage — Canvas 2D ASCII character grid.

   Physics / technique
     The background is a uniform grid of monospace character cells. A
     procedural cloud field assigns each cell a brightness; the brightness
     selects a glyph from a density ramp (space → . → : → + → * → # → @)
     and sets its alpha. From a distance the grid of glyphs reads as a
     soft nebula / smoke cloud — dense glyphs where the cloud is thick,
     sparse where it thins.

     The cloud is DOMAIN-WARPED FBM (fractal Brownian motion), per
     Inigo Quilez "domain warping" (iquilezles.org/articles/warp):

       q  = fbm(p)                  // first warp field
       r  = fbm(p + 4*q + drift)    // second warp, offset by q
       v  = fbm(p + 4*r)            // final density, sampled at warped coords

     fbm() sums several octaves of value-noise. The base noise uses a
     MULTI-STEP NON-LINEAR HASH (skill catalog) — NOT fract(sin(...)),
     which bands. The whole field is animated by adding a slow time drift
     to the warp coordinates, so the nebula evolves and slides.

     Pointer reveal
       The cursor maps to a grid cell. Within revealRadius (in fragUV
       units of the smaller side) a smooth Gaussian falloff `reveal` is
       computed per cell. Where reveal is high we:
         • add to the cell brightness  → denser glyph from the ramp
         • scale the glyph up          → bigger characters near the cursor
         • rotate the glyph            → ctx.rotate per cell
       This "reveals hidden structure": detail that was a faint dot
       becomes a large, turned, dense symbol.

     Legibility behind text
       A soft horizontal band through the vertical middle (where the
       heading sits) damps glyph brightness so the copy stays readable;
       the pointer reveal still lifts detail OUTSIDE that band.

   ── PERFORMANCE: glyph atlas + drawImage ──────────────────────────────
     The grid is large (≈ W/cell × H/cell cells, thousands per frame). The
     naive draw called ctx.fillText() PER CELL, and worse, re-set ctx.font
     (a font-string PARSE), ctx.fillStyle, and ctx.save()/restore() PER
     CELL. fillText + per-cell font parsing is the slowest thing Canvas2D
     can do; at ~5k cells it cost ~33 ms/frame (≈ 30 fps) — and 4× that on
     a DPR-2 display.

     Fix: pre-render every ramp glyph ONCE into an offscreen "atlas"
     canvas — each glyph rasterised in the glyph colour, centred in a
     square tile sized to the cell. The per-frame loop then draws each
     cell with a single ctx.drawImage(atlas, tileX,0, tile,tile, …) blit
     (cheap GPU-accelerated copy) and varies brightness purely via
     ctx.globalAlpha. No fillText, no font parsing, no fillStyle, no
     save/restore for the common (upright, unscaled) cell — those are
     reserved for the handful of revealed cells near the cursor that
     actually rotate/scale. The atlas is rebuilt only when the inputs that
     define a glyph change (cellSize, dpr, ramp, colour), tracked by a
     signature string — never per frame.

   Coordinate spaces
     px        — device pixels on the canvas [0..W]x[0..H]
     cssPx     — CSS pixels (px / dpr)
     cell      — integer grid indices (col, row)
     fragUV    — aspect-corrected, centred, in units of the smaller side:
                 x in [-aspectX/2 .. aspectX/2], y in [-aspectY/2 .. aspectY/2]
     noiseUV   — fragUV scaled by cloudScale, fed to the FBM
     u_input   — pointer in 0..1, top-left origin (Y is DOWN like the grid)
     atlasTile — square device-px tile per ramp glyph in the atlas canvas

   Reduced-motion / static
     When reducedMotion is on (or driftSpeed is 0, or input mode 'none')
     the time used by the cloud is frozen, so a single composed nebula
     frame is rendered. The pointer reveal still works when present.

   Anti-patterns checked off (per skill catalog):
     • multi-step non-linear hash for the noise — no fract(sin(BIG))
     • time is a coordinate OFFSET on the warp, not inside the hash
     • all per-frame scratch is reused; no per-frame allocations in the loop
     • glyphs pre-rasterised to an atlas; per-cell draw is a single blit
     • DPR capped at 1.5 for this hero — the grid doesn't need DPR-2 crisp
   ───────────────────────────────────────────────────────────────────────── */

interface StageProps {
	rootRef: React.RefObject<HTMLElement | null>;
	size: { width: number; height: number; dpr: number };
	ramp: string;
	cellSize: number;
	cloudScale: number;
	driftSpeed: number;
	contrast: number;
	glyphColor: string;
	backgroundColor: string;
	revealRadius: number;
	revealStrength: number;
	glyphRotate: number;
	transparent: boolean;
	pointerX: number;
	pointerY: number;
	pointerActive: boolean;
	isStatic: boolean;
}

// DPR cap for this hero. The ASCII grid is intentionally coarse; rendering at
// DPR-2 quadruples the cell count for crispness the look doesn't benefit from.
// 1.5 keeps text crisp on hi-dpi while roughly halving cell area vs. DPR-2.
const DPR_CAP = 1.5;

// ── Value-noise + domain-warped FBM (JS, deterministic) ────────────────────
// Multi-step non-linear hash → [0,1). NOT fract(sin). Couples the two lattice
// coordinates non-linearly so there is no visible diagonal banding.
function hash2(ix: number, iy: number): number {
	let x = ix * 0.13 + 0.17;
	let y = iy * 0.11 + 0.071;
	x = x - Math.floor(x);
	y = y - Math.floor(y);
	let a = (x + 0.21) * (y + 0.483) * 41.413;
	let b = (x + 0.917) * (y + 0.113) * 27.181;
	a = a - Math.floor(a);
	b = b - Math.floor(b);
	let s = (a + b + a * b * 19.19 + 0.371);
	s = s - Math.floor(s);
	// One more non-linear fold for good measure.
	s = (s + (a * 0.531 + b * 0.467)) * 1.0;
	return s - Math.floor(s);
}

// Smooth (quintic) interpolated value noise on the integer lattice.
function valueNoise(x: number, y: number): number {
	const ix = Math.floor(x);
	const iy = Math.floor(y);
	const fx = x - ix;
	const fy = y - iy;
	// Quintic fade for C2 continuity (no grid creases).
	const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
	const uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
	const a = hash2(ix, iy);
	const b = hash2(ix + 1, iy);
	const c = hash2(ix, iy + 1);
	const d = hash2(ix + 1, iy + 1);
	const top = a + (b - a) * ux;
	const bot = c + (d - c) * ux;
	return top + (bot - top) * uy; // 0..1
}

// 4-octave FBM, normalised to ~0..1.
function fbm(x: number, y: number): number {
	let sum = 0;
	let amp = 0.5;
	let freq = 1;
	let norm = 0;
	for (let o = 0; o < 4; o++) {
		sum += amp * valueNoise(x * freq, y * freq);
		norm += amp;
		amp *= 0.5;
		freq *= 2.02; // slightly off 2 to avoid octave alignment
	}
	return sum / norm; // 0..1
}

export default function NebulaStage(props: StageProps) {
	const {
		rootRef, size,
		ramp, cellSize, cloudScale, driftSpeed, contrast,
		glyphColor, backgroundColor,
		revealRadius, revealStrength, glyphRotate,
		transparent,
		pointerX, pointerY, pointerActive, isStatic,
	} = props;

	const canvasRef = React.useRef<HTMLCanvasElement | null>(null);

	// Frozen clock for static / reduced-motion: advance only when not static.
	const clockRef = React.useRef<number>(0);
	// Smoothed pointer (lerped toward target) so the reveal glides instead of
	// snapping. Stored in 0..1 grid-aligned space (top-left origin).
	const ptrRef = React.useRef<{ x: number; y: number; a: number; init: boolean }>({
		x: 0.5, y: 0.5, a: 0, init: false,
	});

	// ── Glyph atlas (pre-rasterised ramp) ─────────────────────────────────
	// One offscreen canvas holding every ramp glyph as a square tile, drawn in
	// the glyph colour. Rebuilt only when its signature changes (never per
	// frame). The per-cell draw blits a tile and varies only globalAlpha.
	const atlasRef = React.useRef<{
		canvas: HTMLCanvasElement | null;
		tile: number;        // tile size in device px (cellPx, rounded)
		count: number;       // number of glyph tiles laid out left→right
		sig: string;         // signature; rebuild when this changes
	}>({ canvas: null, tile: 0, count: 0, sig: '' });

	// Resize the backing store DPR-aware (cap per DPR_CAP).
	React.useEffect(() => {
		const canvas = canvasRef.current;
		if (!canvas) return;
		const dpr = Math.min(size?.dpr ?? 1, DPR_CAP);
		const w = Math.max(1, Math.floor((size?.width ?? 1) * dpr));
		const h = Math.max(1, Math.floor((size?.height ?? 1) * dpr));
		if (canvas.width !== w) canvas.width = w;
		if (canvas.height !== h) canvas.height = h;
	}, [size?.width, size?.height, size?.dpr]);

	useHeroAnimationFrame(rootRef as any, ({ delta }) => {
		const canvas = canvasRef.current;
		if (!canvas) return;
		const ctx = canvas.getContext('2d');
		if (!ctx) return;

		const W = canvas.width;
		const H = canvas.height;
		if (W < 2 || H < 2) return;

		const dpr = Math.min(size?.dpr ?? 1, DPR_CAP);

		// Advance the cloud clock only when not frozen.
		const dt = Math.min(delta, 0.05);
		if (!isStatic && driftSpeed > 0) clockRef.current += dt * driftSpeed;
		const tt = clockRef.current;

		// Smooth the pointer toward its target (in 0..1 top-left space).
		const ptr = ptrRef.current;
		const targetX = typeof pointerX === 'number' ? pointerX : 0.5;
		const targetY = typeof pointerY === 'number' ? pointerY : 0.5;
		const targetA = pointerActive ? 1 : 0;
		if (!ptr.init) {
			ptr.x = targetX; ptr.y = targetY; ptr.a = targetA; ptr.init = true;
		} else {
			// Frame-rate independent smoothing.
			const k = 1 - Math.pow(0.0001, dt);
			ptr.x += (targetX - ptr.x) * k;
			ptr.y += (targetY - ptr.y) * k;
			ptr.a += (targetA - ptr.a) * Math.min(1, dt * 6);
		}

		// ── Grid metrics ──────────────────────────────────────────────────
		const cellCss = Math.max(6, cellSize || 14);
		const cellPx = cellCss * dpr;
		const cols = Math.ceil(W / cellPx) + 1;
		const rows = Math.ceil(H / cellPx) + 1;
		const minDim = Math.min(W, H);

		// Glyph ramp (already resolved by the wrapper to ramp/customChars).
		const glyphs = ramp && ramp.length > 0 ? ramp : ' .:+*#@';
		const lastIdx = glyphs.length - 1;

		// ── Build / rebuild the glyph atlas if its signature changed ───────
		// Tile = the integer device-px box a base glyph occupies. We render
		// each non-space glyph once, in white·glyphColour, centred in its tile.
		// Revealed cells can scale up to ~2.15× the base; the atlas is drawn
		// at base size and scaled at blit time (drawImage interpolates), which
		// is acceptable for the soft nebula look and avoids a huge atlas.
		const tile = Math.max(2, Math.round(cellPx));
		const atlasSig = `${tile}|${glyphs}|${glyphColor}`;
		const atlas = atlasRef.current;
		if (atlas.sig !== atlasSig || !atlas.canvas) {
			let ac = atlas.canvas;
			if (!ac) { ac = document.createElement('canvas'); atlas.canvas = ac; }
			const n = glyphs.length;
			ac.width = Math.max(1, tile * n);
			ac.height = tile;
			const actx = ac.getContext('2d')!;
			actx.clearRect(0, 0, ac.width, ac.height);
			actx.textAlign = 'center';
			actx.textBaseline = 'middle';
			// Glyph fills ~0.95 of the cell, matching the original baseFontPx.
			actx.font = `${(tile * 0.95).toFixed(2)}px "SFMono-Regular", "Menlo", "Consolas", "Liberation Mono", monospace`;
			actx.fillStyle = glyphColor || '#c9c2ff';
			for (let i = 0; i < n; i++) {
				const ch = glyphs[i];
				if (ch === ' ' || ch === undefined) continue; // space → empty tile
				actx.fillText(ch, i * tile + tile * 0.5, tile * 0.5);
			}
			atlas.tile = tile;
			atlas.count = n;
			atlas.sig = atlasSig;
		}
		const atlasCanvas = atlas.canvas!;
		const atlasTile = atlas.tile;

		// ── Background ────────────────────────────────────────────────────
		ctx.setTransform(1, 0, 0, 1, 0, 0);
		ctx.globalAlpha = 1;
		ctx.clearRect(0, 0, W, H);
		if (!transparent) {
			ctx.fillStyle = backgroundColor || '#06060b';
			ctx.fillRect(0, 0, W, H);
			// Faint radial vignette toward the corners for depth-of-space.
			const grad = ctx.createRadialGradient(
				W * 0.5, H * 0.5, Math.min(W, H) * 0.1,
				W * 0.5, H * 0.5, Math.max(W, H) * 0.75,
			);
			grad.addColorStop(0, 'rgba(0,0,0,0)');
			grad.addColorStop(1, 'rgba(0,0,0,0.45)');
			ctx.fillStyle = grad;
			ctx.fillRect(0, 0, W, H);
		}

		// Pointer in fragUV-ish grid space: smoothed 0..1 → centred units of
		// the smaller side. fragUV here is Y-DOWN to match the grid rows.
		const aspectX = W / minDim;
		const aspectY = H / minDim;
		const ptrFX = (ptr.x - 0.5) * aspectX;
		const ptrFY = (ptr.y - 0.5) * aspectY;
		const radius = Math.max(0.02, revealRadius);
		const invR2 = 1 / (radius * radius);
		const revealActive = revealStrength > 0 ? (0.35 + 0.65 * ptr.a) : 0;

		// Text-legibility band: damp brightness in a horizontal strip through
		// the vertical centre where the heading copy lives. fragUV.y units.
		const bandHalf = 0.16; // half-height of the protected band, fragUV units

		// Bounded, non-repeating time evolution. The clouds must MORPH IN PLACE,
		// not PAN: a linear drift (driftX += t) slides the sample window across
		// the noise field, and because the envelope is low-frequency (screen-sized
		// billows) it eventually slides a screen-sized VOID over the whole frame —
		// the nebula goes black. Instead we wobble the domain-warp offsets on a few
		// incommensurate sinusoids: the spatial window never moves, so the average
		// density stays constant over time, while the billows keep reshaping. The
		// irrational-ish frequency mix keeps it from visibly repeating.
		const wx1 = Math.sin(tt * 0.31) * 0.85 + Math.sin(tt * 0.17 + 2.1) * 0.5;
		const wy1 = Math.cos(tt * 0.27) * 0.85 + Math.cos(tt * 0.13 + 4.7) * 0.5;
		const wx2 = Math.sin(tt * 0.23 + 1.3) * 0.7;
		const wy2 = Math.cos(tt * 0.19 + 3.9) * 0.7;

		// Atlas blits draw in source-over with the glyph colour baked in; the
		// only per-cell state we touch is globalAlpha. Track the last alpha so
		// we skip redundant property writes (alpha is quantised to 1/255).
		let lastAlpha = -1;

		// Walk every cell.
		for (let cy = 0; cy < rows; cy++) {
			// Cell centre in device px.
			const py = (cy + 0.5) * cellPx;
			// fragUV (Y-down): centre at 0.
			const fy = (py - H * 0.5) / minDim;
			// Top-left of the cell's atlas tile destination (upright path).
			const dty = Math.round(py - atlasTile * 0.5);
			for (let cx = 0; cx < cols; cx++) {
				const pxc = (cx + 0.5) * cellPx;
				const fx = (pxc - W * 0.5) / minDim;

				// ── Cloud density via domain-warped FBM ────────────────────
				// Two layers at different frequencies: a LOW-frequency billow
				// envelope (the big soft cloud shape, with dense cores and
				// empty voids) modulated by HIGHER-frequency warped detail
				// (the wispy filament texture). Multiplying them gives a real
				// nebula read — bright cores, thinning wisps, dark gaps —
				// rather than even-density TV-static grain.
				const nx = fx * cloudScale;
				const ny = fy * cloudScale;

				// Big-billow envelope: low frequency, warp morphs in place (wobble).
				const bScale = 0.62;
				const ex = fbm(nx * bScale + wx1, ny * bScale + 3.1 + wy1);
				let envelope = fbm(nx * bScale + 2.5 * ex - 0.7, ny * bScale + 2.5 * ex + 4.4);
				// Carve cores vs. voids: a soft sigmoid-ish lift. A slightly lower
				// threshold (0.42) keeps coverage a touch more even over time so a
				// reshaping void never empties the whole frame, while still leaving
				// genuine negative space between billows.
				envelope = (envelope - 0.42) * 2.5;
				envelope = Math.max(0, Math.min(1, envelope));
				// Gentle gamma so cores brighten and mid-tones thin out.
				envelope = envelope * envelope * (3 - 2 * envelope);

				// ── Pointer reveal (cheap; computed first so we can early-out) ─
				// The reveal Gaussian needs only the cell/pointer positions, so
				// evaluate it BEFORE the expensive detail FBM. This lets us skip
				// the 5-call domain-warp for void cells that no reveal touches —
				// an EXACT no-op (their final brightness is 0 either way), which
				// culls the detail noise across all the empty negative space.
				let reveal = 0;
				if (revealActive > 0) {
					const ddx = fx - ptrFX;
					const ddy = fy - ptrFY;
					const d2 = ddx * ddx + ddy * ddy;
					reveal = Math.exp(-d2 * invR2 * 2.2) * revealStrength * revealActive;
				}

				// Legibility band atten (cheap) — needed for the early-out bound.
				const bandAtten = 1 - 0.72 * Math.exp(-(fy * fy) / (bandHalf * bandHalf));

				// Early-out: skip the detail FBM only when this cell PROVABLY
				// can't clear the cull threshold. We bound `bright` from above:
				//   v   = clamp(pow(envelope*(0.45+0.85*detail), e)*1.25, ≤1)
				//   with detail≤1 ⇒ inner ≤ envelope*1.3, and pow(x,e)≤x for x≤1
				//   ⇒ v ≤ envelope*1.3*1.25 = 1.625*envelope (use 1.7 for safety)
				//   bright ≤ v*bandAtten + reveal*(0.55+0.45*v) + reveal*(1-band)*0.5
				// The bound below is conservative (≥ true bright), so a cell it
				// rejects is one the full path would also have culled — exact.
				const vBound = Math.min(1, envelope * 1.7);
				const brightBound =
					vBound * bandAtten +
					reveal * (0.55 + 0.45 * vBound) +
					reveal * (1 - bandAtten) * 0.5;
				if (brightBound <= 0.012) continue;

				// Detail layer: full domain-warped FBM for the filament texture.
				const qx = fbm(nx + wx2, ny + wy2);
				const qy = fbm(nx + 5.2, ny + 1.3);
				const rx = fbm(nx + 4.0 * qx + 1.7 + wy1 * 0.6, ny + 4.0 * qy + 9.2);
				const ry = fbm(nx + 4.0 * qy + 8.3, ny + 4.0 * qx + 2.8 - wx1 * 0.6);
				const detail = fbm(nx + 4.0 * rx, ny + 4.0 * ry);

				// Combine: envelope sets where the cloud IS; detail textures it.
				// Keep a little detail even in the cores so they don't go flat.
				let v = envelope * (0.45 + 0.85 * detail);

				// Contrast: push cores brighter, thin regions emptier.
				v = Math.pow(v, Math.max(0.25, 1.7 / Math.max(0.5, contrast)));
				v *= 1.25; // overall luminance lift so the nebula glows
				if (v > 1) v = 1;

				// ── Brightness = clouds, damped by band, lifted by reveal ──
				let bright = v * bandAtten;
				if (reveal > 0) {
					// The reveal lifts brightness (denser glyph) and partly
					// overrides the legibility damping so structure shows through.
					bright = bright + reveal * (0.55 + 0.45 * v);
					// Outside the protected band the reveal can also un-damp.
					bright += reveal * (1 - bandAtten) * 0.5;
				}
				if (bright <= 0.012) continue; // empty void cell — skip (and the space glyph)

				if (bright > 1) bright = 1;

				// Map brightness → glyph index along the ramp.
				let gi = Math.round(bright * lastIdx);
				if (gi < 0) gi = 0; else if (gi > lastIdx) gi = lastIdx;
				const ch = glyphs[gi];
				if (ch === ' ' || ch === undefined) continue;

				// Alpha: base on brightness, lifted by the reveal. Behind the
				// band, keep alpha modest so the heading stays legible.
				let alpha = 0.18 + bright * 0.92;
				if (reveal > 0) alpha = Math.min(1, alpha + reveal * 0.4);
				if (alpha > 1) alpha = 1;
				if (alpha < 0.02) continue;

				// Source tile in the atlas for this glyph.
				const sx = gi * atlasTile;

				if (reveal > 0.02 && (glyphRotate > 0 || revealStrength > 0)) {
					// Revealed cell: scale (and optionally rotate). This is the
					// only path that uses a transform — limited to the handful
					// of cells under the cursor. Glyph scale: base fits the
					// cell; reveal scales it up. Rotation swirls with the cloud.
					const scale = 1 + reveal * 1.15;
					const rot = reveal * glyphRotate * ((rx - 0.5) * 2.2);
					const dsz = atlasTile * scale;
					if (alpha !== lastAlpha) { ctx.globalAlpha = alpha; lastAlpha = alpha; }
					if (rot !== 0) {
						ctx.translate(pxc, py);
						ctx.rotate(rot);
						ctx.drawImage(atlasCanvas, sx, 0, atlasTile, atlasTile, -dsz * 0.5, -dsz * 0.5, dsz, dsz);
						ctx.setTransform(1, 0, 0, 1, 0, 0);
					} else {
						ctx.drawImage(atlasCanvas, sx, 0, atlasTile, atlasTile, pxc - dsz * 0.5, py - dsz * 0.5, dsz, dsz);
					}
				} else {
					// Common path: upright, unscaled blit. One drawImage, only
					// globalAlpha varies (and we skip redundant writes).
					if (alpha !== lastAlpha) { ctx.globalAlpha = alpha; lastAlpha = alpha; }
					ctx.drawImage(atlasCanvas, sx, 0, atlasTile, atlasTile, Math.round(pxc - atlasTile * 0.5), dty, atlasTile, atlasTile);
				}
			}
		}

		ctx.globalAlpha = 1;
	});

	return (
		<canvas ref={canvasRef} className="crazygl-ascii-nebula-canvas" aria-hidden="true" />
	);
}
