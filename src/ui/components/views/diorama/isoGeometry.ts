import type { DistrictId } from '../../../../engine/types';

/** Posição das ilhas, pontes e o prisma isométrico do diorama (D-16: saiu de IsometricDioramaView). */
export interface IslandAnchor {
  id: DistrictId;
  nx: number; // 0..1 normalized X
  ny: number; // 0..1 normalized Y
  rw: number; // relative island half-width factor
  rh: number; // relative island half-height factor
}

export const ISLAND_ANCHORS: readonly IslandAnchor[] = [
  { id: 'agricultural', nx: 0.21, ny: 0.56, rw: 0.145, rh: 0.13 },
  { id: 'industrial', nx: 0.27, ny: 0.26, rw: 0.135, rh: 0.115 },
  { id: 'center', nx: 0.51, ny: 0.44, rw: 0.145, rh: 0.125 },
  { id: 'popular', nx: 0.74, ny: 0.27, rw: 0.145, rh: 0.12 },
  { id: 'institutional', nx: 0.51, ny: 0.79, rw: 0.13, rh: 0.105 },
  { id: 'upscale', nx: 0.79, ny: 0.62, rw: 0.135, rh: 0.115 },
];

export const BRIDGES: ReadonlyArray<[DistrictId, DistrictId]> = [
  ['agricultural', 'industrial'],
  ['agricultural', 'center'],
  ['agricultural', 'institutional'],
  ['industrial', 'center'],
  ['center', 'popular'],
  ['center', 'institutional'],
  ['center', 'upscale'],
  ['popular', 'upscale'],
  ['institutional', 'upscale'],
];

export function drawIsoPrism(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  rx: number,
  ry: number,
  h: number,
  topColor: string,
  leftColor: string,
  rightColor: string,
  strokeColor: string,
  windows = false
): void {
  // Right face
  ctx.fillStyle = rightColor;
  ctx.beginPath();
  ctx.moveTo(cx, baseY + ry);
  ctx.lineTo(cx + rx, baseY);
  ctx.lineTo(cx + rx, baseY - h);
  ctx.lineTo(cx, baseY + ry - h);
  ctx.closePath();
  ctx.fill();

  // Left face
  ctx.fillStyle = leftColor;
  ctx.beginPath();
  ctx.moveTo(cx, baseY + ry);
  ctx.lineTo(cx - rx, baseY);
  ctx.lineTo(cx - rx, baseY - h);
  ctx.lineTo(cx, baseY + ry - h);
  ctx.closePath();
  ctx.fill();

  // Top roof diamond
  ctx.fillStyle = topColor;
  ctx.beginPath();
  ctx.moveTo(cx, baseY - ry - h);
  ctx.lineTo(cx + rx, baseY - h);
  ctx.lineTo(cx, baseY + ry - h);
  ctx.lineTo(cx - rx, baseY - h);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 0.9;
  ctx.stroke();

  if (windows && h > 10 && rx > 6) {
    ctx.fillStyle = 'rgba(253, 224, 71, 0.55)';
    const rows = Math.min(4, Math.floor((h - 4) / 6));
    for (let r = 0; r < rows; r++) {
      const wy = baseY - 5 - r * 5.5;
      ctx.fillRect(cx - rx * 0.55, wy, rx * 0.3, 2.2);
      ctx.fillRect(cx + rx * 0.22, wy, rx * 0.3, 2.2);
    }
  }
}
