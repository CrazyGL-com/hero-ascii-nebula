import * as React from 'react';
interface StageProps {
    rootRef: React.RefObject<HTMLElement | null>;
    size: {
        width: number;
        height: number;
        dpr: number;
    };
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
export default function NebulaStage(props: StageProps): import("react/jsx-runtime").JSX.Element;
export {};
