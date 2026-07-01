import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import CrazyGLWrapper, { useContent, useHeroReady, } from '@crazygl/core';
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
function AsciiNebulaHero(props) {
    const { rootRef, input, reducedMotion, densityRamp = ' .:+*#@', customChars = '', cellSize = 12, cloudScale = 1.0, driftSpeed = 0.3, contrast = 1.4, glyphColor = '#c9c2ff', backgroundColor = '#06060b', revealRadius = 0.34, revealStrength = 0.7, glyphRotate = 0.4, transparent = false, } = props;
    const content = useContent(props);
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
        size: props.size,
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
    return (_jsxs(_Fragment, { children: [_jsx("crazygl-stage", { style: { background: transparent ? 'transparent' : backgroundColor }, children: _jsx(NebulaStage, { ...stageProps }) }), _jsx("crazygl-content", { children: _jsx("div", { className: "crazygl-ascii-nebula-copy", children: content.node }) })] }));
}
export default function AsciiNebula(props) {
    return _jsx(CrazyGLWrapper, { hero: AsciiNebulaHero, metadata: metadata, ...props });
}
export { metadata };
