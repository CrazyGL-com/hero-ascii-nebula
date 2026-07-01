import * as React from 'react';
import CrazyGLWrapper, {
	useContent,
	useHeroReady,
	type HeroComponentProps,
} from '@crazygl/core';
import metadata from './metadata.json';
import NebulaStage from './NebulaStage';
import './style.css';

/* ─────────────────────────────────────────────────────────────────────────
   ASCII Nebula

   The whole background is a monospace character grid. A domain-warped FBM
   cloud field assigns each cell a brightness, which selects a glyph from a
   density ramp (space → . → : → + → * → # → @). From afar the grid reads as
   a soft, drifting nebula. The pointer reveals local detail: nearby glyphs
   grow, rotate, and switch to denser symbols.

   See NebulaStage.tsx for the full physics statement and coordinate spaces.
   ───────────────────────────────────────────────────────────────────────── */

function AsciiNebulaHero(props: HeroComponentProps) {
	const {
		rootRef,
		input,
		reducedMotion,
		densityRamp = ' .:+*#@',
		customChars = '',
		cellSize = 12,
		cloudScale = 1.0,
		driftSpeed = 0.3,
		contrast = 1.4,
		glyphColor = '#c9c2ff',
		backgroundColor = '#06060b',
		revealRadius = 0.34,
		revealStrength = 0.7,
		glyphRotate = 0.4,
		transparent = false,
	} = props as any;

	const content = useContent(props as any);
	useHeroReady(props);

	// Custom characters override the density ramp entirely when set.
	const ramp = (typeof customChars === 'string' && customChars.length > 0)
		? customChars
		: (typeof densityRamp === 'string' && densityRamp.length > 0 ? densityRamp : ' .:+*#@');

	const inputMode = input?.mode ?? 'pointer';
	const inputActive = !!input?.active;
	const inputX = typeof input?.x === 'number' ? input.x : 0.5;
	const inputY = typeof input?.y === 'number' ? input.y : 0.5;

	// Static = freeze the nebula clock (a composed still frame). The pointer
	// reveal still works if the pointer is present, but a 'none'/reduced
	// render produces a poster-quality frozen cloud.
	const isStatic = !!reducedMotion || inputMode === 'none' || driftSpeed === 0;

	const stageProps = {
		rootRef,
		size: (props as any).size,
		ramp,
		cellSize,
		cloudScale,
		driftSpeed,
		contrast,
		glyphColor,
		backgroundColor,
		revealRadius,
		revealStrength,
		glyphRotate,
		transparent: !!transparent,
		pointerX: inputX,
		pointerY: inputY,
		pointerActive: inputActive,
		isStatic,
	};

	return (
		<>
			<crazygl-stage
				style={{ background: transparent ? 'transparent' : backgroundColor } as React.CSSProperties}
			>
				<NebulaStage {...(stageProps as any)} />
			</crazygl-stage>
			<crazygl-content>
				<div className="crazygl-ascii-nebula-copy">{content.node}</div>
			</crazygl-content>
		</>
	);
}

export default function AsciiNebula(props: any) {
	return <CrazyGLWrapper hero={AsciiNebulaHero} metadata={metadata as any} {...props} />;
}
export { metadata };
