import { Eye, Layers, LocateFixed, MessageCircle, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CIVIC_LANDMARKS, DISTRICT_LAYOUT } from '../../engine/cityLayout';
import type {
  ActiveChallengeState,
  CitizenStance,
  CityState,
  DistrictId,
  GlobalEventType,
  PersonStaticMeta,
  PersonYearSnapshot,
  ResidentialDistrictId,
} from '../../engine/types';
import {
  computeIncomeColorContext,
  getHeatmapRgba,
  getLegendItems,
  getPersonColor,
  HEATMAP_MODE_LABELS,
  type HeatmapMode,
  MAP_COLOR_MODE_LABELS,
  type MapColorMode,
} from '../utils/colors';
import { DISTRICT_LABELS, formatUsd, SECTOR_LABELS } from '../utils/format';

interface CityMapCanvasProps {
  city: CityState | null;
  snapshots: PersonYearSnapshot[];
  personsMetaMap: Map<number, PersonStaticMeta>;
  selectedPersonId: number | null;
  pinnedIds: number[];
  followPersonId: number | null;
  isPlaying: boolean;
  darkTheme: boolean;
  colorMode: MapColorMode;
  onChangeColorMode: (mode: MapColorMode) => void;
  heatmapMode: HeatmapMode;
  onChangeHeatmapMode: (mode: HeatmapMode) => void;
  colorblind: boolean;
  onToggleColorblind: () => void;
  onSelectPerson: (personId: number) => void;
  civilizationEnded: boolean;
  viewYear: number;
  endYear: number | null;
  activeChallenges?: ActiveChallengeState[];
  activeRulerPersonId?: number | null;
  activeEventTypes?: GlobalEventType[];
  onOpenSummary?: () => void;
  borderless?: boolean;
}

const STANCE_BUBBLE_STYLE: Record<CitizenStance, { glyph: string; bg: string; border: string }> = {
  mobilize: { glyph: '+', bg: '#0284c7', border: '#7dd3fc' },
  hoard: { glyph: 'P', bg: '#d97706', border: '#fcd34d' },
  spiritual: { glyph: '✦', bg: '#7c3aed', border: '#c4b5fd' },
  protest: { glyph: '!', bg: '#e11d48', border: '#fda4af' },
  adapt: { glyph: '•', bg: '#059669', border: '#6ee7b7' },
};

const STANCE_LABEL_PT: Record<CitizenStance, string> = {
  mobilize: 'Mobilizado',
  hoard: 'Abrigo privado',
  spiritual: 'Fé / espiritual',
  protest: 'Protestando',
  adapt: 'Adaptando',
};

function drawExtrudedBox(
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

function drawTree(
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

  ctx.fillStyle = '#78350f';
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

interface PositionedPerson {
  snap: PersonYearSnapshot;
  meta: PersonStaticMeta | undefined;
  gx: number;
  gy: number;
  sx: number;
  sy: number;
  radius: number;
}

const GRID_W = 48;
const GRID_H = 32;

function personOffset(personId: number): { dx: number; dy: number } {
  const angle = ((personId * 137.508) % 360) * (Math.PI / 180);
  const dist = 0.22 + ((personId * 29) % 10) * 0.032;
  return {
    dx: Math.cos(angle) * dist,
    dy: Math.sin(angle) * dist,
  };
}

function workplaceAnchor(snap: PersonYearSnapshot): { x: number; y: number } | null {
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

export const CityMapCanvas: React.FC<CityMapCanvasProps> = ({
  city,
  snapshots,
  personsMetaMap,
  selectedPersonId,
  pinnedIds,
  followPersonId,
  isPlaying,
  darkTheme,
  colorMode,
  onChangeColorMode,
  heatmapMode,
  onChangeHeatmapMode,
  colorblind,
  onToggleColorblind,
  onSelectPerson,
  civilizationEnded,
  viewYear,
  endYear,
  activeChallenges = [],
  activeRulerPersonId = null,
  activeEventTypes = [],
  onOpenSummary,
  borderless = false,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const positionedRef = useRef<PositionedPerson[]>([]);
  const [showBubbles, setShowBubbles] = useState(true);

  const [size, setSize] = useState({ width: 800, height: 520 });
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; panX: number; panY: number; moved: boolean }>({
    x: 0,
    y: 0,
    panX: 0,
    panY: 0,
    moved: false,
  });

  const [hovered, setHovered] = useState<{
    snap: PersonYearSnapshot;
    meta: PersonStaticMeta | undefined;
    clientX: number;
    clientY: number;
  } | null>(null);

  const animPhaseRef = useRef(0);
  const animClockRef = useRef(0);
  const staticCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const staticKeyRef = useRef<string>('');
  const drawFrameRef = useRef<() => void>(() => {});

  // Responsive container resize
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 50 && rect.height > 50) {
        setSize({ width: Math.floor(rect.width), height: Math.floor(rect.height) });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const primaryChallenge = useMemo(() => {
    const active = activeChallenges.find((c) => c.phase === 'active');
    if (active) return active;
    const warning = activeChallenges.find((c) => c.phase === 'warning');
    if (warning) return warning;
    const resolved = [...activeChallenges].reverse().find((c) => c.phase === 'resolved');
    return resolved ?? null;
  }, [activeChallenges]);

  const livingSnapshots = useMemo(() => snapshots.filter((s) => s.alive), [snapshots]);
  const incomeContext = useMemo(
    () => computeIncomeColorContext(livingSnapshots, city),
    [livingSnapshots, city]
  );
  const densityMode = livingSnapshots.length > 260;

  // District heatmap computation
  const districtHeatmap = useMemo(() => {
    const res: Record<ResidentialDistrictId, { sum: number; count: number }> = {
      center: { sum: 0, count: 0 },
      industrial: { sum: 0, count: 0 },
      popular: { sum: 0, count: 0 },
      upscale: { sum: 0, count: 0 },
      agricultural: { sum: 0, count: 0 },
    };
    if (heatmapMode === 'none') return null;

    for (const s of livingSnapshots) {
      const entry = res[s.district];
      if (!entry) continue;
      if (heatmapMode === 'wealth') entry.sum += Math.log1p(Math.max(0, s.wealth)) / 13.5;
      else if (heatmapMode === 'happiness') entry.sum += s.happiness / 100;
      else if (heatmapMode === 'health') entry.sum += s.health / 100;
      entry.count += 1;
    }

    const out: Record<ResidentialDistrictId, { val01: number; label: string }> = {
      center: { val01: 0, label: '—' },
      industrial: { val01: 0, label: '—' },
      popular: { val01: 0, label: '—' },
      upscale: { val01: 0, label: '—' },
      agricultural: { val01: 0, label: '—' },
    };

    for (const d of Object.keys(res) as ResidentialDistrictId[]) {
      const { sum, count } = res[d];
      const v = count > 0 ? Math.max(0, Math.min(1, sum / count)) : 0;
      let label = '—';
      if (count > 0) {
        if (heatmapMode === 'wealth') {
          const avgW =
            livingSnapshots.filter((s) => s.district === d).reduce((a, b) => a + b.wealth, 0) / count;
          label = formatUsd(avgW);
        } else {
          label = `${Math.round(v * 100)}/100`;
        }
      }
      out[d] = { val01: v, label };
    }
    return out;
  }, [heatmapMode, livingSnapshots]);

  // Follow pinned person camera centering
  useEffect(() => {
    if (followPersonId === null) return;
    const target = livingSnapshots.find((s) => s.personId === followPersonId);
    if (!target) return;

    const baseTile = Math.min(size.width / GRID_W, size.height / GRID_H);
    const tilePx = baseTile * zoom;
    const mapW = GRID_W * tilePx;
    const mapH = GRID_H * tilePx;

    const targetWorldX = (target.tileX + 0.5) * tilePx;
    const targetWorldY = (target.tileY + 0.5) * tilePx;
    const desiredPanX = mapW / 2 - targetWorldX;
    const desiredPanY = mapH / 2 - targetWorldY;
    setPan({ x: desiredPanX, y: desiredPanY });
  }, [followPersonId, livingSnapshots, size.width, size.height, zoom]);

  // Main Canvas draw callback (static offscreen layer + dynamic overlays/avatars)
  const drawFrame = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const physW = Math.floor(size.width * dpr);
    const physH = Math.floor(size.height * dpr);
    if (canvas.width !== physW || canvas.height !== physH) {
      canvas.width = physW;
      canvas.height = physH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const baseTile = Math.min((size.width - 24) / GRID_W, (size.height - 24) / GRID_H);
    const tilePx = Math.max(6, baseTile * zoom);
    const originX = (size.width - GRID_W * tilePx) / 2 + pan.x;
    const originY = (size.height - GRID_H * tilePx) / 2 + pan.y;

    const toScreenX = (gx: number) => originX + gx * tilePx;
    const toScreenY = (gy: number) => originY + gy * tilePx;

    // 1. Rebuild cached offscreen 2.5D static diorama when viewport/theme/pan/zoom/environment change
    const techLevel = city?.technology ?? 1;
    const techTier = techLevel >= 3 ? 2 : techLevel >= 1.5 ? 1 : 0;
    const envVal = city?.environmentHealth ?? 82;
    const envTier = envVal >= 70 ? 2 : envVal >= 45 ? 1 : 0;
    const hasWinter = activeChallenges.some(
      (c) => c.type === 'solar_winter' && c.phase === 'active'
    );
    const hasDrought = activeEventTypes.includes('drought');
    const staticKey = `${physW}x${physH}@${dpr}:${zoom.toFixed(2)}:${pan.x.toFixed(1)},${pan.y.toFixed(1)}:${darkTheme ? 1 : 0}:${techTier}:${envTier}:${hasWinter ? 1 : 0}:${hasDrought ? 1 : 0}`;
    if (!staticCanvasRef.current) {
      staticCanvasRef.current = document.createElement('canvas');
    }
    const staticCanvas = staticCanvasRef.current;
    if (staticKeyRef.current !== staticKey) {
      staticKeyRef.current = staticKey;
      if (staticCanvas.width !== physW || staticCanvas.height !== physH) {
        staticCanvas.width = physW;
        staticCanvas.height = physH;
      }
      const sctx = staticCanvas.getContext('2d');
      if (sctx) {
        sctx.save();
        sctx.scale(dpr, dpr);

        sctx.fillStyle = darkTheme ? '#090f1d' : '#cbd5e1';
        sctx.fillRect(0, 0, size.width, size.height);

        // City base board drop shadow
        const boardW = GRID_W * tilePx;
        const boardH = GRID_H * tilePx;
        sctx.fillStyle = darkTheme ? 'rgba(2,6,23,0.65)' : 'rgba(15,23,42,0.16)';
        sctx.fillRect(originX + 4, originY + 6, boardW, boardH);

        const districtFillsDark: Record<DistrictId, string> = {
          agricultural: hasWinter ? '#172536' : envTier === 0 ? '#242117' : '#11261b',
          industrial: '#1c1917',
          popular: '#162136',
          center: '#17263f',
          institutional: '#1e1c38',
          upscale: '#122930',
        };
        const districtFillsLight: Record<DistrictId, string> = {
          agricultural: hasWinter ? '#e0f2fe' : envTier === 0 ? '#fef9c3' : '#ecfdf5',
          industrial: '#f5f5f4',
          popular: '#e0f2fe',
          center: '#dbeafe',
          institutional: '#ede9fe',
          upscale: '#d1fae5',
        };

        const districtBordersDark: Record<DistrictId, string> = {
          agricultural: '#1f4a32',
          industrial: '#44403c',
          popular: '#293d60',
          center: '#2f4b7a',
          institutional: '#3f3870',
          upscale: '#1d4d59',
        };
        const districtBordersLight: Record<DistrictId, string> = {
          agricultural: '#86efac',
          industrial: '#d6d3d1',
          popular: '#93c5fd',
          center: '#60a5fa',
          institutional: '#c4b5fd',
          upscale: '#6ee7b7',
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
                    darkTheme ? '#78350f' : '#d97706',
                    darkTheme ? '#b45309' : '#f59e0b',
                    darkTheme ? '#fbbf24' : '#92400e'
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
                  darkTheme ? '#57534e' : '#a8a29e',
                  darkTheme ? '#78716c' : '#d6d3d1',
                  darkTheme ? '#d97706' : '#78350f',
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
                darkTheme ? '#1e40af' : '#3b82f6',
                darkTheme ? '#3b82f6' : '#60a5fa',
                darkTheme ? '#93c5fd' : '#1d4ed8',
                true
              );
              drawExtrudedBox(
                sctx,
                toScreenX(d.xMin + 1.8 + c * 3.3),
                toScreenY(d.yMin + 9.4),
                tilePx * 2.05,
                tilePx * 2.6,
                bHeight * 0.85,
                darkTheme ? '#1e3a8a' : '#2563eb',
                darkTheme ? '#2563eb' : '#93c5fd',
                darkTheme ? '#60a5fa' : '#1e40af',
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
                  darkTheme ? '#334155' : '#64748b',
                  darkTheme ? '#475569' : '#94a3b8',
                  darkTheme ? '#60a5fa' : '#334155'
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
                  darkTheme ? '#0f766e' : '#14b8a6',
                  darkTheme ? '#2dd4bf' : '#5eead4',
                  darkTheme ? '#99f6e4' : '#0f766e',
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
        const roadColor = darkTheme ? '#0f172a' : '#94a3b8';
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
          ? '#cbd5e1'
          : hasDrought || envTier === 0
            ? '#a16207'
            : envTier === 1
              ? '#65a30d'
              : '#16a34a';
        const foliageHi = hasWinter ? '#f1f5f9' : envTier === 0 ? '#ca8a04' : '#4ade80';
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
            darkTheme ? '#3730a3' : '#818cf8',
            darkTheme ? '#6366f1' : '#c7d2fe',
            darkTheme ? '#a5b4fc' : '#3730a3',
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
            sctx.fillStyle = darkTheme ? '#e0e7ff' : '#1e1b4b';
            sctx.textAlign = 'center';
            sctx.fillText(lm.namePt, cx, ly);
            sctx.textAlign = 'left';
          }
        }

        sctx.restore();
      }
    }

    // Blit cached static layer
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(staticCanvas, 0, 0);

    ctx.save();
    ctx.scale(dpr, dpr);

    // 2. Dynamic district heatmaps & capacity badges
    for (const d of Object.values(DISTRICT_LAYOUT)) {
      const x = toScreenX(d.xMin);
      const y = toScreenY(d.yMin);
      const w = (d.xMax - d.xMin + 1) * tilePx;
      const h = (d.yMax - d.yMin + 1) * tilePx;

      if (districtHeatmap && d.residential) {
        const hm = districtHeatmap[d.id as ResidentialDistrictId];
        if (hm) {
          ctx.fillStyle = getHeatmapRgba(hm.val01, colorblind);
          ctx.fillRect(x, y, w, h);
        }
      }

      const dState = city?.districts[d.id];
      if (dState && d.residential) {
        const subText = `${dState.residentsCount} hab · ${dState.householdsCount}/${dState.housingCapacity} casas`;
        ctx.font = `500 ${Math.max(9, Math.min(11, tilePx * 0.55))}px Inter, sans-serif`;
        ctx.fillStyle = darkTheme ? 'rgba(148,163,184,0.88)' : 'rgba(51,65,85,0.88)';
        ctx.fillText(subText, x + 8, y + 30);
      }

      if (districtHeatmap && d.residential) {
        const hm = districtHeatmap[d.id as ResidentialDistrictId];
        if (hm) {
          ctx.font = '700 11px Inter, sans-serif';
          ctx.fillStyle = darkTheme ? '#f8fafc' : '#0f172a';
          ctx.fillText(hm.label, x + 8, y + h - 10);
        }
      }
    }

    // 3. Household mini 2.5D houses at (tileX, tileY)
    const uniqueHouses = new Map<
      number,
      { x: number; y: number; homeless: boolean; sheltered: boolean }
    >();
    for (const s of livingSnapshots) {
      const existing = uniqueHouses.get(s.householdId);
      if (!existing) {
        uniqueHouses.set(s.householdId, {
          x: s.tileX,
          y: s.tileY,
          homeless: s.homeless,
          sheltered: Boolean(s.hasPrivateShelter),
        });
      } else if (s.hasPrivateShelter) {
        existing.sheltered = true;
      }
    }
    for (const h of uniqueHouses.values()) {
      const hx = toScreenX(h.x + 0.5);
      const hy = toScreenY(h.y + 0.5);
      const sz = Math.max(5, tilePx * 0.54);
      const wall = h.homeless
        ? 'rgba(239,68,68,0.42)'
        : h.sheltered
          ? 'rgba(245,158,11,0.34)'
          : darkTheme
            ? 'rgba(148,163,184,0.24)'
            : 'rgba(71,85,105,0.22)';
      const roof = h.homeless
        ? '#ef4444'
        : h.sheltered
          ? '#f59e0b'
          : darkTheme
            ? 'rgba(203,213,225,0.38)'
            : 'rgba(100,116,139,0.4)';
      ctx.fillStyle = wall;
      ctx.fillRect(hx - sz / 2, hy - sz / 2, sz, sz);
      ctx.fillStyle = roof;
      ctx.beginPath();
      ctx.moveTo(hx - sz / 2 - 1, hy - sz / 2);
      ctx.lineTo(hx, hy - sz / 2 - Math.max(2, sz * 0.35));
      ctx.lineTo(hx + sz / 2 + 1, hy - sz / 2);
      ctx.closePath();
      ctx.fill();
    }

    // 4. Compute person positions (density sample if > 260 alive, plus pinned/selected/ruler)
    const phase = animPhaseRef.current;
    const pinnedSet = new Set(pinnedIds);
    const positioned: PositionedPerson[] = [];
    const posById = new Map<number, PositionedPerson>();
    const maxSample = 220;
    const sampleStride = densityMode ? Math.max(1, Math.ceil(livingSnapshots.length / maxSample)) : 1;

    if (densityMode && heatmapMode === 'none') {
      // Subtle population density tint per district when > 260 hab
      const maxResPop = Math.max(
        50,
        ...Object.values(DISTRICT_LAYOUT)
          .filter((dl) => dl.residential)
          .map((dl) => city?.districts[dl.id]?.residentsCount ?? 0)
      );
      for (const d of Object.values(DISTRICT_LAYOUT)) {
        if (!d.residential) continue;
        const rc = city?.districts[d.id]?.residentsCount ?? 0;
        const alpha = 0.04 + Math.min(0.2, (rc / maxResPop) * 0.18);
        ctx.fillStyle = colorblind
          ? `rgba(56, 189, 248, ${alpha.toFixed(2)})`
          : `rgba(56, 189, 248, ${alpha.toFixed(2)})`;
        ctx.fillRect(
          toScreenX(d.xMin),
          toScreenY(d.yMin),
          (d.xMax - d.xMin + 1) * tilePx,
          (d.yMax - d.yMin + 1) * tilePx
        );
      }
    }

    for (let idx = 0; idx < livingSnapshots.length; idx++) {
      const snap = livingSnapshots[idx]!;
      const isFocus =
        snap.personId === selectedPersonId ||
        pinnedSet.has(snap.personId) ||
        (activeRulerPersonId !== null && snap.personId === activeRulerPersonId);
      if (densityMode && !isFocus && idx % sampleStride !== 0) {
        continue;
      }

      const off = personOffset(snap.personId);
      let gx = snap.tileX + 0.5 + off.dx;
      let gy = snap.tileY + 0.5 + off.dy;

      if (phase > 0.01) {
        const work = workplaceAnchor(snap);
        if (work) {
          gx = gx + (work.x - gx) * phase;
          gy = gy + (work.y - gy) * phase;
        }
      }

      const sx = toScreenX(gx);
      const sy = toScreenY(gy);
      const baseR = snap.age < 18 ? 3.2 : 4.6;
      const radius = Math.max(2.5, Math.min(9, baseR * Math.sqrt(zoom)));
      const meta = personsMetaMap.get(snap.personId);

      const entry: PositionedPerson = { snap, meta, gx, gy, sx, sy, radius };
      positioned.push(entry);
      posById.set(snap.personId, entry);
    }
    positionedRef.current = positioned;

    // 5. Couple link drawn ONLY for selected or pinned citizens (eliminates global pink web noise)
    ctx.strokeStyle = darkTheme ? 'rgba(244, 114, 182, 0.72)' : 'rgba(219, 39, 119, 0.7)';
    ctx.lineWidth = 1.5;
    for (const p of positioned) {
      const isFocused = p.snap.personId === selectedPersonId || pinnedSet.has(p.snap.personId);
      if (!isFocused) continue;
      const pid = p.snap.partnerId;
      if (pid !== null) {
        const partnerPos = posById.get(pid);
        if (partnerPos) {
          ctx.beginPath();
          ctx.moveTo(p.sx, p.sy);
          ctx.lineTo(partnerPos.sx, partnerPos.sy);
          ctx.stroke();
        }
      }
    }

    // 6. Expressive Mini-Citizen Avatars
    const clock = animClockRef.current;
    for (const p of positioned) {
      const { snap, meta, sx, sy, radius } = p;
      const fill = getPersonColor(snap, colorMode, colorblind, meta, incomeContext);
      const walkBob =
        phase > 0.02 ? Math.abs(Math.sin(clock * 7.5 + snap.personId * 1.3)) * 1.9 : 0;
      const drawY = sy - walkBob;

      // Ground shadow
      ctx.fillStyle = 'rgba(2, 6, 23, 0.32)';
      ctx.beginPath();
      ctx.ellipse(sx, sy + radius * 0.78, radius * 0.85, radius * 0.4, 0, 0, Math.PI * 2);
      ctx.fill();

      // Private shelter emerald/amber arc
      if (snap.hasPrivateShelter) {
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(sx, drawY, radius + 2.2, Math.PI * 0.85, Math.PI * 2.15);
        ctx.stroke();
      }

      // Homeless dashed ring
      if (snap.homeless) {
        ctx.save();
        ctx.setLineDash([2, 2]);
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(sx, drawY, radius + 2.6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Pinned ring
      if (pinnedSet.has(snap.personId)) {
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(sx, drawY, radius + 2.6, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Torso / body silhouette
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.roundRect(
        sx - radius * 0.78,
        drawY - radius * 0.25,
        radius * 1.56,
        radius * 1.15,
        Math.max(2, radius * 0.45)
      );
      ctx.fill();
      ctx.strokeStyle = darkTheme ? 'rgba(15,23,42,0.85)' : 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 0.9;
      ctx.stroke();

      // Distinct head
      const headR = Math.max(1.8, radius * 0.56);
      ctx.fillStyle = snap.age >= 65 ? '#e2e8f0' : '#fde68a';
      ctx.beginPath();
      ctx.arc(sx, drawY - radius * 0.62, headR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = fill;
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // Active ruler golden crown
      if (activeRulerPersonId !== null && snap.personId === activeRulerPersonId) {
        const cy = drawY - radius * 1.45;
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.moveTo(sx - 4, cy);
        ctx.lineTo(sx - 3, cy - 4);
        ctx.lineTo(sx, cy - 2);
        ctx.lineTo(sx + 3, cy - 4);
        ctx.lineTo(sx + 4, cy);
        ctx.closePath();
        ctx.fill();
      }

      // Selected highlight halo
      if (snap.personId === selectedPersonId) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sx, drawY, radius + 4.5, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(sx, drawY, radius + 6.4, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // 7. Mini reaction bubbles ("Balões")
    if (showBubbles && zoom >= 0.75) {
      const candidates = [...positioned].sort((a, b) => {
        const score = (item: PositionedPerson) => {
          let s = 0;
          if (item.snap.personId === selectedPersonId) s += 100;
          if (pinnedSet.has(item.snap.personId)) s += 50;
          if (item.snap.challengeStance === 'protest') s += 40;
          else if (item.snap.challengeStance === 'hoard') s += 30;
          else if (item.snap.challengeStance === 'mobilize') s += 25;
          else if (item.snap.challengeStance === 'spiritual') s += 20;
          if (item.snap.homeless || item.snap.hunger > 0.5) s += 18;
          return s;
        };
        return score(b) - score(a);
      });

      const placed: Array<{ x: number; y: number }> = [];
      for (const p of candidates) {
        if (placed.length >= 18) break;
        const st = p.snap.challengeStance;
        const badge =
          st && st !== 'adapt'
            ? STANCE_BUBBLE_STYLE[st]
            : p.snap.homeless
              ? { glyph: '⌂', bg: '#e11d48', border: '#fda4af' }
              : p.snap.hunger > 0.5
                ? { glyph: '!', bg: '#ea580c', border: '#fdba74' }
                : null;
        if (!badge) continue;

        const bx = p.sx;
        const by = p.sy - p.radius * 2.15 - 6;
        if (placed.some((q) => (q.x - bx) ** 2 + (q.y - by) ** 2 < 24 * 24)) continue;
        placed.push({ x: bx, y: by });

        ctx.fillStyle = badge.bg;
        ctx.strokeStyle = badge.border;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.roundRect(bx - 7, by - 7, 14, 13, 4);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = '700 8px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(badge.glyph, bx, by - 0.5);
      }
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
    }

    // 8. In-Canvas Challenge Visual Effects
    for (const ch of activeChallenges) {
      if (ch.phase !== 'warning' && ch.phase !== 'active') continue;

      if (ch.type === 'city_wall' && ch.phase === 'active') {
        const wallX = toScreenX(32);
        const wallY0 = toScreenY(0);
        const wallY1 = toScreenY(32);
        const midY = toScreenY(16);
        ctx.save();
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = Math.max(4, tilePx * 0.45);
        ctx.beginPath();
        ctx.moveTo(wallX, wallY0);
        ctx.lineTo(wallX, wallY1);
        ctx.moveTo(toScreenX(16), midY);
        ctx.lineTo(toScreenX(32), midY);
        ctx.stroke();

        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(wallX, wallY0);
        ctx.lineTo(wallX, wallY1);
        ctx.moveTo(toScreenX(16), midY);
        ctx.lineTo(toScreenX(32), midY);
        ctx.stroke();
        ctx.restore();
      }

      if (ch.type === 'meteor_impact') {
        const centerX = toScreenX(24);
        const centerY = toScreenY(8);
        const progress01 = Math.max(0, Math.min(1, ch.collectiveProgress / 100));

        // Defense tower & orbital shield dome in Center plaza
        const domeR = Math.max(12, tilePx * (1.5 + progress01 * 4.5));
        ctx.save();
        ctx.strokeStyle =
          progress01 >= 1 ? 'rgba(56, 189, 248, 0.9)' : 'rgba(250, 204, 21, 0.72)';
        ctx.fillStyle =
          progress01 >= 1 ? 'rgba(14, 165, 233, 0.16)' : 'rgba(245, 158, 11, 0.10)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(centerX, centerY, domeR, Math.PI, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        if (ch.phase === 'warning') {
          const span = Math.max(1, ch.targetYear - ch.announceYear);
          const approach = Math.max(0.08, Math.min(0.95, 1 - (ch.targetYear - viewYear) / span));
          const mx = toScreenX(47 - approach * 21);
          const my = toScreenY(1 + approach * 5.5) + Math.sin(clock * 4) * 2;
          const grad = ctx.createLinearGradient(mx + 28, my - 18, mx, my);
          grad.addColorStop(0, 'rgba(249,115,22,0)');
          grad.addColorStop(1, 'rgba(249,115,22,0.95)');
          ctx.strokeStyle = grad;
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(mx + 28, my - 18);
          ctx.lineTo(mx, my);
          ctx.stroke();

          ctx.fillStyle = '#fb923c';
          ctx.beginPath();
          ctx.arc(mx, my, 5.5, 0, Math.PI * 2);
          ctx.fill();
        } else if (ch.phase === 'active') {
          const pulse = 1 + Math.sin(clock * 6) * 0.15;
          ctx.strokeStyle =
            ch.outcome === 'averted'
              ? 'rgba(56, 189, 248, 0.85)'
              : 'rgba(239, 68, 68, 0.8)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(centerX, centerY, domeR * 1.45 * pulse, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      if (ch.type === 'solar_winter' && ch.phase === 'active') {
        ctx.fillStyle = 'rgba(186, 230, 253, 0.10)';
        ctx.fillRect(originX, originY, GRID_W * tilePx, GRID_H * tilePx);
        ctx.fillStyle = 'rgba(241, 245, 249, 0.72)';
        for (let i = 0; i < 40; i++) {
          const px = originX + (((i * 73 + clock * 18) % 100) / 100) * (GRID_W * tilePx);
          const py = originY + (((i * 41 + clock * 26) % 100) / 100) * (GRID_H * tilePx);
          ctx.beginPath();
          ctx.arc(px, py, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (ch.type === 'money_rain' && ch.phase === 'active') {
        ctx.fillStyle = 'rgba(250, 204, 21, 0.85)';
        for (let i = 0; i < 32; i++) {
          const px = originX + (((i * 59 + Math.sin(clock + i) * 4) % 100) / 100) * (GRID_W * tilePx);
          const py = originY + (((i * 37 + clock * 30) % 100) / 100) * (GRID_H * tilePx);
          ctx.beginPath();
          ctx.arc(px, py, 2.1, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (ch.type === 'tech_blackout' && ch.phase === 'active') {
        ctx.fillStyle = 'rgba(2, 6, 23, 0.28)';
        ctx.fillRect(originX, originY, GRID_W * tilePx, GRID_H * tilePx);
      }

      if (ch.type === 'longevity_boom' && ch.phase === 'active') {
        const hx = toScreenX(36);
        const hy = toScreenY(20);
        const r = Math.max(16, tilePx * 3) * (1 + Math.sin(clock * 3) * 0.08);
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.55)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(hx, hy, r, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    ctx.restore();
  }, [
    size,
    zoom,
    pan,
    darkTheme,
    city,
    livingSnapshots,
    densityMode,
    heatmapMode,
    incomeContext,
    personsMetaMap,
    colorMode,
    colorblind,
    districtHeatmap,
    selectedPersonId,
    pinnedIds,
    activeChallenges,
    activeRulerPersonId,
    activeEventTypes,
    showBubbles,
    viewYear,
  ]);

  drawFrameRef.current = drawFrame;

  useEffect(() => {
    drawFrame();
  }, [drawFrame]);

  // Direct canvas rAF commute pulse while playing (without React state re-renders)
  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!isPlaying || prefersReducedMotion) {
      animPhaseRef.current = 0;
      drawFrameRef.current();
      return;
    }

    let rafId = 0;
    const loop = (now: number) => {
      animPhaseRef.current = (Math.sin(now * 0.0022) + 1) * 0.35; // subtle 0..0.7 pulse
      animClockRef.current = now * 0.001;
      drawFrameRef.current();
      rafId = window.requestAnimationFrame(loop);
    };
    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying]);

  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{ dist: number; zoom: number } | null>(null);

  const findPersonAt = (
    clientX: number,
    clientY: number,
    hitRadiusPx = 12
  ): PositionedPerson | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;

    let best: PositionedPerson | null = null;
    let bestDistSq = hitRadiusPx * hitRadiusPx;
    for (const p of positionedRef.current) {
      const dx = p.sx - x;
      const dy = p.sy - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        best = p;
      }
    }
    return best;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events where pointer capture is unavailable
    }
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size === 1) {
      setDragging(true);
      pinchRef.current = null;
      dragStartRef.current = {
        x: e.clientX,
        y: e.clientY,
        panX: pan.x,
        panY: pan.y,
        moved: false,
      };
    } else if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1]!.x - pts[0]!.x, pts[1]!.y - pts[0]!.y);
      pinchRef.current = { dist: Math.max(1, dist), zoom };
      dragStartRef.current.moved = true;
      setDragging(false);
      setHovered(null);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (activePointersRef.current.size >= 2 && pinchRef.current) {
      const pts = Array.from(activePointersRef.current.values());
      const newDist = Math.hypot(pts[1]!.x - pts[0]!.x, pts[1]!.y - pts[0]!.y);
      const nextZoom = Math.max(
        0.75,
        Math.min(3.5, Number((pinchRef.current.zoom * (newDist / pinchRef.current.dist)).toFixed(2)))
      );
      setZoom(nextZoom);
      setHovered(null);
      return;
    }

    if (dragging) {
      const dx = e.clientX - dragStartRef.current.x;
      const dy = e.clientY - dragStartRef.current.y;
      if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
        dragStartRef.current.moved = true;
      }
      setPan({ x: dragStartRef.current.panX + dx, y: dragStartRef.current.panY + dy });
      setHovered(null);
      return;
    }

    if (e.pointerType === 'mouse') {
      const hit = findPersonAt(e.clientX, e.clientY);
      if (hit) {
        setHovered({
          snap: hit.snap,
          meta: hit.meta,
          clientX: e.clientX,
          clientY: e.clientY,
        });
      } else {
        setHovered(null);
      }
    }
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLCanvasElement>) => {
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore synthetic events
    }
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchRef.current = null;
    }

    if (activePointersRef.current.size === 0) {
      const wasMoved = dragStartRef.current.moved;
      setDragging(false);
      if (e.type === 'pointerup' && !wasMoved) {
        const radius = e.pointerType === 'touch' ? 18 : 12;
        const hit = findPersonAt(e.clientX, e.clientY, radius);
        if (hit) {
          onSelectPerson(hit.snap.personId);
        }
      }
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    setZoom((z) => Math.max(0.75, Math.min(3.5, Number((z * factor).toFixed(2)))));
  };

  const legendItems = useMemo(
    () => getLegendItems(colorMode, colorblind, incomeContext),
    [colorMode, colorblind, incomeContext]
  );

  return (
    <div
      className={
        borderless
          ? 'relative flex h-full flex-col overflow-hidden bg-white dark:bg-slate-900'
          : 'relative flex h-full flex-col overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
      }
    >
      {/* Map Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-3 py-2 text-xs dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 font-medium text-slate-600 dark:text-slate-300">
            <PaletteIcon />
            <span>Cores:</span>
            <select
              value={colorMode}
              onChange={(e) => onChangeColorMode(e.target.value as MapColorMode)}
              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              {(Object.keys(MAP_COLOR_MODE_LABELS) as MapColorMode[]).map((m) => (
                <option key={m} value={m}>
                  {MAP_COLOR_MODE_LABELS[m]}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-1.5 font-medium text-slate-600 dark:text-slate-300">
            <Layers className="h-3.5 w-3.5" />
            <select
              value={heatmapMode}
              onChange={(e) => onChangeHeatmapMode(e.target.value as HeatmapMode)}
              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              {(Object.keys(HEATMAP_MODE_LABELS) as HeatmapMode[]).map((m) => (
                <option key={m} value={m}>
                  {HEATMAP_MODE_LABELS[m]}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={onToggleColorblind}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium transition ${
              colorblind
                ? 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                : 'border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
            title="Alternar paleta acessível para daltonismo"
          >
            <Eye className="h-3.5 w-3.5" />
            Daltônico
          </button>

          <button
            type="button"
            onClick={() => setShowBubbles((b) => !b)}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium transition ${
              showBubbles
                ? 'border-sky-500/50 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                : 'border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
            title="Mostrar ou ocultar balões de reação dos habitantes"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            Balões
          </button>

          {densityMode && (
            <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300">
              Modo densidade ({livingSnapshots.length} hab)
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          {followPersonId !== null && (
            <span className="mr-1 inline-flex items-center gap-1 rounded bg-sky-500/15 px-2 py-0.5 text-[11px] font-medium text-sky-600 dark:text-sky-300">
              <LocateFixed className="h-3 w-3" />
              Seguindo #{followPersonId}
            </span>
          )}
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(3.5, Number((z * 1.2).toFixed(2))))}
            className="rounded border border-slate-300 p-1 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            aria-label="Aumentar zoom"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.75, Number((z * 0.83).toFixed(2))))}
            className="rounded border border-slate-300 p-1 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            aria-label="Reduzir zoom"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            className="rounded border border-slate-300 p-1 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            aria-label="Centralizar mapa"
            title="Centralizar mapa"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Canvas Viewport */}
      <div ref={containerRef} className="relative flex-1 overflow-hidden">
        <canvas
          ref={canvasRef}
          tabIndex={0}
          role="img"
          aria-label={`Mapa visual da cidade no Ano ${viewYear} com ${livingSnapshots.length} habitantes vivos. Use +, - ou 0 para controlar zoom e centralização; para navegar e selecionar habitantes via teclado ou leitor de tela, utilize a busca na aba Pessoa.`}
          onKeyDown={(e) => {
            if (e.key === '+' || e.key === '=') {
              e.preventDefault();
              setZoom((z) => Math.min(3.5, Number((z * 1.2).toFixed(2))));
            } else if (e.key === '-') {
              e.preventDefault();
              setZoom((z) => Math.max(0.75, Number((z * 0.83).toFixed(2))));
            } else if (e.key === '0') {
              e.preventDefault();
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }
          }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUpOrCancel}
          onPointerCancel={handlePointerUpOrCancel}
          onPointerLeave={() => {
            if (activePointersRef.current.size === 0) {
              setDragging(false);
              setHovered(null);
            }
          }}
          onWheel={handleWheel}
          className={`h-full w-full touch-none ${dragging ? 'cursor-grabbing' : 'cursor-pointer'}`}
        />

        {primaryChallenge && (
          <div className="pointer-events-none absolute left-3 top-3 z-20 max-w-xs rounded-xl border border-amber-500/40 bg-slate-900/85 px-3 py-2 text-[11px] text-slate-100 shadow-lg backdrop-blur-sm">
            <div className="flex items-center justify-between gap-2 font-bold">
              <span className="truncate text-amber-300">{primaryChallenge.namePt}</span>
              <span className="shrink-0 text-[10px] uppercase text-slate-300">
                {primaryChallenge.phase === 'warning'
                  ? `Faltam ${Math.max(0, primaryChallenge.targetYear - viewYear)}a`
                  : primaryChallenge.phase === 'active'
                    ? 'Em curso'
                    : 'Resolvido'}
              </span>
            </div>
            <div className="mt-1 flex items-center justify-between text-[10px] text-slate-300">
              <span>Preparação coletiva</span>
              <span className="font-bold tabular-nums text-sky-300">
                {primaryChallenge.collectiveProgress.toFixed(0)}%
              </span>
            </div>
            <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-500 to-emerald-400"
                style={{
                  width: `${Math.min(100, Math.max(0, primaryChallenge.collectiveProgress))}%`,
                }}
              />
            </div>
            <div className="mt-1 flex flex-wrap gap-x-2 text-[10px] tabular-nums text-slate-300">
              <span>Mob.: {primaryChallenge.stanceCounts.mobilize}</span>
              <span>Abrigo: {primaryChallenge.stanceCounts.hoard}</span>
              <span>Fé: {primaryChallenge.stanceCounts.spiritual}</span>
              <span>Prot.: {primaryChallenge.stanceCounts.protest}</span>
            </div>
            {primaryChallenge.outcomeSummaryPt && (
              <div className="mt-1 text-[10px] text-emerald-300">
                {primaryChallenge.outcomeSummaryPt}
              </div>
            )}
          </div>
        )}

        {civilizationEnded && endYear !== null && viewYear === endYear && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-slate-950/70 backdrop-blur-[2px]">
            <div className="pointer-events-auto rounded-xl border border-rose-500/40 bg-slate-900 px-6 py-4 text-center shadow-xl">
              <p className="text-sm font-semibold uppercase tracking-wider text-rose-400">
                Fim da Civilização
              </p>
              <p className="mt-1 text-lg font-bold text-white">
                População chegou a 0 habitantes no Ano {endYear}
              </p>
              <p className="mt-1 text-xs text-slate-300">
                Use a barra de tempo abaixo para fazer replay histórico ou reinicie com outro cenário.
              </p>
              {onOpenSummary && (
                <button
                  type="button"
                  onClick={onOpenSummary}
                  className="mt-3 rounded-lg bg-sky-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-sky-500"
                >
                  Ver resumo final do cenário
                </button>
              )}
            </div>
          </div>
        )}

        {hovered && (
          <div
            className="pointer-events-none fixed z-50 rounded-lg border border-slate-700 bg-slate-900/95 px-3 py-2 text-xs text-slate-100 shadow-xl"
            style={{ left: hovered.clientX + 12, top: hovered.clientY + 12 }}
          >
            <div className="font-semibold text-white">
              {hovered.meta?.name ?? `Pessoa #${hovered.snap.personId}`} ({hovered.snap.age} anos)
            </div>
            <div className="mt-0.5 text-slate-300">
              {DISTRICT_LABELS[hovered.snap.district]} · {SECTOR_LABELS[hovered.snap.sector]}
            </div>
            <div className="mt-1 grid grid-cols-3 gap-2 tabular-nums text-[11px]">
              <span>Renda: {formatUsd(hovered.snap.annualIncome)}</span>
              <span>Saúde: {Math.round(hovered.snap.health)}</span>
              <span>Felic.: {Math.round(hovered.snap.happiness)}</span>
            </div>
            {(hovered.snap.challengeStance || hovered.snap.hasPrivateShelter) && (
              <div className="mt-1 text-[10px] text-amber-300">
                {hovered.snap.challengeStance
                  ? `Postura: ${STANCE_LABEL_PT[hovered.snap.challengeStance]}`
                  : ''}
                {hovered.snap.hasPrivateShelter ? ' · Abrigo privado' : ''}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Compact Legend Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300">
        <div className="flex flex-wrap items-center gap-3">
          {legendItems.map((item) => (
            <span key={item.label} className="inline-flex items-center gap-1.5">
              <span
                className="inline-block h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: item.color }}
              />
              <span>{item.label}</span>
            </span>
          ))}
        </div>
        <div className="flex items-center gap-3 text-slate-500 dark:text-slate-400">
          <span>Menor: criança</span>
          <span>Coroa: governante</span>
          <span>Anel: 65+ / acomp.</span>
          <span>Linha rosa: casal</span>
        </div>
      </div>
    </div>
  );
};

function PaletteIcon() {
  return (
    <span className="inline-flex h-3 w-3 items-center justify-center rounded-full bg-gradient-to-tr from-sky-500 via-emerald-400 to-amber-400" />
  );
}
