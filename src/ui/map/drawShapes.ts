import type { CitizenStance, PersonStaticMeta, PersonYearSnapshot } from '../../engine/types';
import { SCENE } from '../theme/scenePalette';


export const STANCE_BUBBLE_STYLE: Record<CitizenStance, { glyph: string; bg: string; border: string }> = {
  mobilize: { glyph: '+', bg: SCENE.c0284c7, border: SCENE.c7dd3fc },
  hoard: { glyph: 'P', bg: SCENE.cd97706, border: SCENE.cfcd34d },
  spiritual: { glyph: '✦', bg: SCENE.c7c3aed, border: SCENE.cc4b5fd },
  protest: { glyph: '!', bg: SCENE.ce11d48, border: SCENE.cfda4af },
  adapt: { glyph: '•', bg: SCENE.c059669, border: SCENE.c6ee7b7 },
};

export const STANCE_LABEL_PT: Record<CitizenStance, string> = {
  mobilize: 'Mobilizado',
  hoard: 'Abrigo privado',
  spiritual: 'Fé / espiritual',
  protest: 'Protestando',
  adapt: 'Adaptando',
};

export function drawExtrudedBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  depth: number,
  wallColor: string,
  roofColor: string,
  strokeColor: string,
  litWindows = false
): void {
  // Soft drop shadow
  ctx.fillStyle = 'rgba(2, 6, 23, 0.25)';
  ctx.fillRect(x + 2, y + 3, w, h);

  // Front facade
  ctx.fillStyle = wallColor;
  ctx.fillRect(x, y, w, h);

  // Top roof shifted up by depth for 2.5D perspective
  const roofY = y - depth;
  ctx.fillStyle = roofColor;
  ctx.fillRect(x, roofY, w, h);
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 1;
  ctx.strokeRect(x, roofY, w, h);

  // Tiny architectural windows on tall buildings
  if (litWindows && w >= 12 && h >= 10) {
    ctx.fillStyle = 'rgba(253, 224, 71, 0.45)';
    const cols = Math.min(3, Math.floor((w - 4) / 5));
    for (let c = 0; c < cols; c++) {
      ctx.fillRect(x + 3 + c * 5, y + h - 4, 2.5, 2.5);
    }
  }
}

export function drawTree(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  foliage: string,
  highlight: string
): void {
  ctx.fillStyle = 'rgba(2, 6, 23, 0.2)';
  ctx.beginPath();
  ctx.ellipse(x + 1, y + r * 0.65, r * 0.9, r * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = SCENE.c78350f;
  ctx.fillRect(x - Math.max(1, r * 0.16), y, Math.max(2, r * 0.32), r * 0.7);

  ctx.fillStyle = foliage;
  ctx.beginPath();
  ctx.arc(x, y - r * 0.1, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = highlight;
  ctx.beginPath();
  ctx.arc(x - r * 0.22, y - r * 0.32, r * 0.55, 0, Math.PI * 2);
  ctx.fill();
}

export interface PositionedPerson {
  snap: PersonYearSnapshot;
  meta: PersonStaticMeta | undefined;
  gx: number;
  gy: number;
  sx: number;
  sy: number;
  radius: number;
}

export const GRID_W = 48;
export const GRID_H = 32;

export function personOffset(personId: number): { dx: number; dy: number } {
  const angle = ((personId * 137.508) % 360) * (Math.PI / 180);
  const dist = 0.22 + ((personId * 29) % 10) * 0.032;
  return {
    dx: Math.cos(angle) * dist,
    dy: Math.sin(angle) * dist,
  };
}

export function workplaceAnchor(snap: PersonYearSnapshot): { x: number; y: number } | null {
  if (!snap.employed || snap.sector === 'none') return null;
  const seedMod = (snap.personId * 17) % 9;
  if (snap.sector === 'agriculture') {
    return { x: 4 + (seedMod % 3) * 3.5, y: 6 + Math.floor(seedMod / 3) * 8 };
  }
  if (snap.sector === 'industry') {
    return { x: 19 + (seedMod % 3) * 4, y: 4 + Math.floor(seedMod / 3) * 3.5 };
  }
  if (snap.sector === 'services') {
    return { x: 35 + (seedMod % 3) * 4, y: 4 + Math.floor(seedMod / 3) * 3.5 };
  }
  return null;
}
