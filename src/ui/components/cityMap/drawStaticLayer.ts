import { CIVIC_LANDMARKS, DISTRICT_LAYOUT } from '../../../engine/cityLayout';
import type { DistrictId } from '../../../engine/types';
import { SCENE } from '../../theme/scenePalette';
import { DISTRICT_LABELS } from '../../utils/format';
import { GRID_H, GRID_W, drawExtrudedBox, drawTree } from '../../map/drawShapes';

/** Dados que decidem o desenho da camada estática (D-16: saiu de CityMapCanvas). */
export interface StaticLayerParams {
  width: number;
  height: number;
  tilePx: number;
  originX: number;
  originY: number;
  darkTheme: boolean;
  hasWinter: boolean;
  hasDrought: boolean;
  envTier: number;
  techTier: number;
}

/** Desenha o tabuleiro, os distritos, as construções e os marcos que só mudam com zoom, tema ou ambiente. */
export function drawStaticLayer(sctx: CanvasRenderingContext2D, params: StaticLayerParams): void {
  const { width, height, tilePx, originX, originY, darkTheme, hasWinter, hasDrought, envTier, techTier } = params;
  const toScreenX = (gx: number) => originX + gx * tilePx;
  const toScreenY = (gy: number) => originY + gy * tilePx;

  sctx.fillStyle = darkTheme ? SCENE.c090f1d : SCENE.ccbd5e1;
  sctx.fillRect(0, 0, width, height);

  // City base board drop shadow
  const boardW = GRID_W * tilePx;
  const boardH = GRID_H * tilePx;
  sctx.fillStyle = darkTheme ? 'rgba(2,6,23,0.65)' : 'rgba(15,23,42,0.16)';
  sctx.fillRect(originX + 4, originY + 6, boardW, boardH);

  const districtFillsDark: Record<DistrictId, string> = {
    agricultural: hasWinter ? SCENE.c172536 : envTier === 0 ? SCENE.c242117 : SCENE.c11261b,
    industrial: SCENE.c1c1917,
    popular: SCENE.c162136,
    center: SCENE.c17263f,
    institutional: SCENE.c1e1c38,
    upscale: SCENE.c122930,
  };
  const districtFillsLight: Record<DistrictId, string> = {
    agricultural: hasWinter ? SCENE.ce0f2fe : envTier === 0 ? SCENE.cfef9c3 : SCENE.cecfdf5,
    industrial: SCENE.cf5f5f4,
    popular: SCENE.ce0f2fe,
    center: SCENE.cdbeafe,
    institutional: SCENE.cede9fe,
    upscale: SCENE.cd1fae5,
  };

  const districtBordersDark: Record<DistrictId, string> = {
    agricultural: SCENE.c1f4a32,
    industrial: SCENE.c44403c,
    popular: SCENE.c293d60,
    center: SCENE.c2f4b7a,
    institutional: SCENE.c3f3870,
    upscale: SCENE.c1d4d59,
  };
  const districtBordersLight: Record<DistrictId, string> = {
    agricultural: SCENE.c86efac,
    industrial: SCENE.cd6d3d1,
    popular: SCENE.c93c5fd,
    center: SCENE.c60a5fa,
    institutional: SCENE.cc4b5fd,
    upscale: SCENE.c6ee7b7,
  };

  for (const d of Object.values(DISTRICT_LAYOUT)) {
    const x = toScreenX(d.xMin);
    const y = toScreenY(d.yMin);
    const w = (d.xMax - d.xMin + 1) * tilePx;
    const h = (d.yMax - d.yMin + 1) * tilePx;

    sctx.fillStyle = darkTheme ? districtFillsDark[d.id] : districtFillsLight[d.id];
    sctx.fillRect(x, y, w, h);

    // Subtle urban block grid every 2 tiles
    sctx.strokeStyle = darkTheme ? 'rgba(148,163,184,0.06)' : 'rgba(15,23,42,0.06)';
    sctx.lineWidth = 1;
    for (let gx = d.xMin + 2; gx <= d.xMax; gx += 2) {
      const sx = toScreenX(gx);
      sctx.beginPath();
      sctx.moveTo(sx, y);
      sctx.lineTo(sx, y + h);
      sctx.stroke();
    }
    for (let gy = d.yMin + 2; gy <= d.yMax; gy += 2) {
      const sy = toScreenY(gy);
      sctx.beginPath();
      sctx.moveTo(x, sy);
      sctx.lineTo(x + w, sy);
      sctx.stroke();
    }

    // 2.5D Stylized District Architecture
    if (d.id === 'agricultural') {
      const cropFill = hasWinter
        ? 'rgba(186,230,253,0.28)'
        : hasDrought || envTier === 0
          ? 'rgba(202,138,4,0.22)'
          : darkTheme
            ? 'rgba(34,197,94,0.2)'
            : 'rgba(22,163,74,0.22)';
      sctx.fillStyle = cropFill;
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 2; c++) {
          const fx = toScreenX(d.xMin + 1.5 + c * 6.5);
          const fy = toScreenY(d.yMin + 2.2 + r * 7.2);
          const fw = tilePx * 4.4;
          const fh = tilePx * 4.2;
          sctx.fillRect(fx, fy, fw, fh);
          // Crop furrows
          sctx.strokeStyle = darkTheme ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.08)';
          for (let row = 1; row <= 3; row++) {
            sctx.beginPath();
            sctx.moveTo(fx + 2, fy + (fh / 4) * row);
            sctx.lineTo(fx + fw - 2, fy + (fh / 4) * row);
            sctx.stroke();
          }
          if (c === 0) {
            drawExtrudedBox(
              sctx,
              fx + fw * 0.1,
              fy + fh * 0.25,
              Math.max(5, tilePx * 1.1),
              Math.max(4, tilePx * 0.85),
              Math.max(2, tilePx * 0.28),
              darkTheme ? SCENE.c78350f : SCENE.cd97706,
              darkTheme ? SCENE.cb45309 : SCENE.cf59e0b,
              darkTheme ? SCENE.cfbbf24 : SCENE.c92400e
            );
          }
        }
      }
    } else if (d.id === 'industrial') {
      for (let c = 0; c < 3; c++) {
        for (let r = 0; r < 2; r++) {
          drawExtrudedBox(
            sctx,
            toScreenX(d.xMin + 2 + c * 4.5),
            toScreenY(d.yMin + 3 + r * 5.2),
            tilePx * 2.9,
            tilePx * 2.1,
            Math.max(3, tilePx * (0.35 + techTier * 0.12)),
            darkTheme ? SCENE.c57534e : SCENE.ca8a29e,
            darkTheme ? SCENE.c78716c : SCENE.cd6d3d1,
            darkTheme ? SCENE.cd97706 : SCENE.c78350f,
            techTier >= 1
          );
        }
      }
    } else if (d.id === 'center') {
      const bHeight = Math.max(4, tilePx * (0.45 + techTier * 0.24));
      for (let c = 0; c < 4; c++) {
        drawExtrudedBox(
          sctx,
          toScreenX(d.xMin + 1.8 + c * 3.3),
          toScreenY(d.yMin + 3.2),
          tilePx * 2.05,
          tilePx * 3.1,
          bHeight,
          darkTheme ? SCENE.c1e40af : SCENE.c3b82f6,
          darkTheme ? SCENE.c3b82f6 : SCENE.c60a5fa,
          darkTheme ? SCENE.c93c5fd : SCENE.c1d4ed8,
          true
        );
        drawExtrudedBox(
          sctx,
          toScreenX(d.xMin + 1.8 + c * 3.3),
          toScreenY(d.yMin + 9.4),
          tilePx * 2.05,
          tilePx * 2.6,
          bHeight * 0.85,
          darkTheme ? SCENE.c1e3a8a : SCENE.c2563eb,
          darkTheme ? SCENE.c2563eb : SCENE.c93c5fd,
          darkTheme ? SCENE.c60a5fa : SCENE.c1e40af,
          true
        );
      }
    } else if (d.id === 'popular') {
      for (let c = 0; c < 4; c++) {
        for (let r = 0; r < 2; r++) {
          drawExtrudedBox(
            sctx,
            toScreenX(d.xMin + 1.8 + c * 3.4),
            toScreenY(d.yMin + 3.4 + r * 5.2),
            tilePx * 2.1,
            tilePx * 1.8,
            Math.max(2.5, tilePx * 0.3),
            darkTheme ? SCENE.c334155 : SCENE.c64748b,
            darkTheme ? SCENE.c475569 : SCENE.c94a3b8,
            darkTheme ? SCENE.c60a5fa : SCENE.c334155
          );
        }
      }
    } else if (d.id === 'upscale') {
      for (let c = 0; c < 2; c++) {
        for (let r = 0; r < 2; r++) {
          const vx = toScreenX(d.xMin + 1.1 + c * 3.3);
          const vy = toScreenY(d.yMin + 4.2 + r * 5.4);
          drawExtrudedBox(
            sctx,
            vx,
            vy,
            tilePx * 2.15,
            tilePx * 1.85,
            Math.max(3, tilePx * 0.36),
            darkTheme ? SCENE.c0f766e : SCENE.c14b8a6,
            darkTheme ? SCENE.c2dd4bf : SCENE.c5eead4,
            darkTheme ? SCENE.c99f6e4 : SCENE.c0f766e,
            true
          );
          // Villa pool (cleanly inside bounds)
          sctx.fillStyle = darkTheme ? 'rgba(56,189,248,0.45)' : 'rgba(14,165,233,0.45)';
          sctx.fillRect(vx + tilePx * 0.25, vy + tilePx * 2.05, tilePx * 1.2, tilePx * 0.5);
        }
      }
    }

    // District border
    sctx.strokeStyle = darkTheme ? districtBordersDark[d.id] : districtBordersLight[d.id];
    sctx.lineWidth = 1.6;
    sctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  }

  // Connecting avenues & scenic river strip
  const roadColor = darkTheme ? SCENE.c0f172a : SCENE.c94a3b8;
  const roadWidth = Math.max(4, tilePx * 0.65);
  sctx.fillStyle = roadColor;
  sctx.fillRect(toScreenX(15.65), originY, roadWidth, boardH);
  sctx.fillRect(toScreenX(31.65), originY, roadWidth, boardH);
  sctx.fillRect(toScreenX(16), toScreenY(13.65), tilePx * 32, roadWidth);

  // Dashed road center stripes
  sctx.save();
  sctx.setLineDash([5, 5]);
  sctx.strokeStyle = darkTheme ? 'rgba(250, 204, 21, 0.35)' : 'rgba(255, 255, 255, 0.65)';
  sctx.lineWidth = 1;
  sctx.beginPath();
  sctx.moveTo(toScreenX(16), originY);
  sctx.lineTo(toScreenX(16), originY + boardH);
  sctx.moveTo(toScreenX(32), originY);
  sctx.lineTo(toScreenX(32), originY + boardH);
  sctx.moveTo(toScreenX(16), toScreenY(14));
  sctx.lineTo(toScreenX(48), toScreenY(14));
  sctx.stroke();
  sctx.restore();

  // Decorative river canal along bottom-left park edge of Center/Popular seam
  sctx.fillStyle = hasWinter
    ? 'rgba(186, 230, 253, 0.55)'
    : darkTheme
      ? 'rgba(14, 165, 233, 0.25)'
      : 'rgba(56, 189, 248, 0.35)';
  sctx.fillRect(toScreenX(14.9), originY, tilePx * 0.75, boardH);

  // Environment-reactive trees in parks & borders
  const foliage = hasWinter
    ? SCENE.ccbd5e1
    : hasDrought || envTier === 0
      ? SCENE.ca16207
      : envTier === 1
        ? SCENE.c65a30d
        : SCENE.c16a34a;
  const foliageHi = hasWinter ? SCENE.cf1f5f9 : envTier === 0 ? SCENE.cca8a04 : SCENE.c4ade80;
  const treeCoords: Array<[number, number]> = [
    [14.2, 2.5], [14.2, 10.5], [14.2, 19.5], [14.2, 27.5],
    [17.2, 15.0], [23.5, 15.0], [29.8, 15.0], [34.2, 15.0], [45.8, 15.0],
    [33.2, 2.5], [46.2, 13.8], [33.4, 29.8], [46.4, 29.8],
  ];
  for (const [tx, ty] of treeCoords) {
    drawTree(
      sctx,
      toScreenX(tx),
      toScreenY(ty),
      Math.max(2.6, tilePx * 0.36),
      foliage,
      foliageHi
    );
  }

  // District labels (drawn clean with pill backing)
  for (const d of Object.values(DISTRICT_LAYOUT)) {
    const x = toScreenX(d.xMin);
    const y = toScreenY(d.yMin);
    const fontSize = Math.max(10, Math.min(12.5, tilePx * 0.68));
    sctx.font = `700 ${fontSize}px Inter, sans-serif`;
    const textW = sctx.measureText(DISTRICT_LABELS[d.id]).width + 10;
    sctx.fillStyle = darkTheme ? 'rgba(15,23,42,0.78)' : 'rgba(255,255,255,0.82)';
    sctx.beginPath();
    sctx.roundRect(x + 5, y + 4, textW, fontSize + 6, 4);
    sctx.fill();
    sctx.fillStyle = darkTheme ? 'rgba(241,245,249,0.95)' : 'rgba(15,23,42,0.95)';
    sctx.fillText(DISTRICT_LABELS[d.id], x + 10, y + fontSize + 5);
  }

  // 2.5D Civic landmarks in Institutional sector
  for (const lm of CIVIC_LANDMARKS) {
    const cx = toScreenX(lm.tileX + 0.5);
    const cy = toScreenY(lm.tileY + 0.5);
    const bw = Math.max(8, tilePx * 1.45);
    const bh = Math.max(7, tilePx * 1.1);
    drawExtrudedBox(
      sctx,
      cx - bw / 2,
      cy - bh / 2,
      bw,
      bh,
      Math.max(3, tilePx * 0.36),
      darkTheme ? SCENE.c3730a3 : SCENE.c818cf8,
      darkTheme ? SCENE.c6366f1 : SCENE.cc7d2fe,
      darkTheme ? SCENE.ca5b4fc : SCENE.c3730a3,
      true
    );

    if (tilePx >= 9) {
      sctx.font = '600 8.5px Inter, sans-serif';
      const lw = sctx.measureText(lm.namePt).width + 8;
      const ly = cy + bh / 2 + 9;
      sctx.fillStyle = darkTheme ? 'rgba(15,23,42,0.82)' : 'rgba(255,255,255,0.88)';
      sctx.beginPath();
      sctx.roundRect(cx - lw / 2, ly - 8, lw, 11, 3);
      sctx.fill();
      sctx.fillStyle = darkTheme ? SCENE.ce0e7ff : SCENE.c1e1b4b;
      sctx.textAlign = 'center';
      sctx.fillText(lm.namePt, cx, ly);
      sctx.textAlign = 'left';
    }
  }

}
