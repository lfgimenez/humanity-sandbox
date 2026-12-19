import { X } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  ActiveChallengeState,
  CityState,
  DistrictId,
  GlobalEventType,
  OpinionLeaderSummary,
  PersonStaticMeta,
  PersonYearSnapshot,
  SimulationEvent,
  YearMetrics,
} from '../../../engine/types';
import { type MapColorMode, UI_PALETTE_SAFE } from '../../utils/colors';
import { formatNum, formatUsd } from '../../utils/format';
import {
  computeDistrictSummaries,
  computeIncomeColorContext,
  computeInterDistrictFlows,
  getActiveAlertLabelPt,
  selectHighlightedAgents,
} from './viewDataHelpers';
import { SCENE } from '../../theme/scenePalette';

interface IsometricDioramaViewProps {
  city: CityState | null;
  snapshots: PersonYearSnapshot[];
  personsMetaMap: Map<number, PersonStaticMeta>;
  events: SimulationEvent[];
  currentMetrics: YearMetrics | null;
  selectedPersonId: number | null;
  pinnedIds: number[];
  isPlaying: boolean;
  darkTheme: boolean;
  colorMode: MapColorMode;
  viewYear: number;
  activeChallenges?: ActiveChallengeState[];
  activeRulerPersonId?: number | null;
  activeEventTypes?: GlobalEventType[];
  opinionLeaders?: OpinionLeaderSummary[];
  compact?: boolean;
  onSelectPerson: (personId: number) => void;
}

interface IslandAnchor {
  id: DistrictId;
  nx: number; // 0..1 normalized X
  ny: number; // 0..1 normalized Y
  rw: number; // relative island half-width factor
  rh: number; // relative island half-height factor
}

const ISLAND_ANCHORS: readonly IslandAnchor[] = [
  { id: 'agricultural', nx: 0.21, ny: 0.56, rw: 0.145, rh: 0.13 },
  { id: 'industrial', nx: 0.27, ny: 0.26, rw: 0.135, rh: 0.115 },
  { id: 'center', nx: 0.51, ny: 0.44, rw: 0.145, rh: 0.125 },
  { id: 'popular', nx: 0.74, ny: 0.27, rw: 0.145, rh: 0.12 },
  { id: 'institutional', nx: 0.51, ny: 0.79, rw: 0.13, rh: 0.105 },
  { id: 'upscale', nx: 0.79, ny: 0.62, rw: 0.135, rh: 0.115 },
];

const BRIDGES: ReadonlyArray<[DistrictId, DistrictId]> = [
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

function drawIsoPrism(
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

export const IsometricDioramaView: React.FC<IsometricDioramaViewProps> = ({
  city,
  snapshots,
  personsMetaMap,
  events,
  currentMetrics,
  selectedPersonId,
  pinnedIds,
  isPlaying,
  darkTheme,
  colorMode,
  viewYear,
  activeChallenges = [],
  activeRulerPersonId = null,
  activeEventTypes = [],
  opinionLeaders = [],
  compact = false,
  onSelectPerson,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [size, setSize] = useState({ width: 780, height: 480 });
  const [selectedDistrict, setSelectedDistrict] = useState<DistrictId | null>(null);
  const [hoveredAgent, setHoveredAgent] = useState<{
    name: string;
    detail: string;
    x: number;
    y: number;
  } | null>(null);

  const hitPinsRef = useRef<
    Array<{ personId: number; name: string; detail: string; x: number; y: number; r: number }>
  >([]);
  const hitIslandsRef = useRef<Array<{ id: DistrictId; cx: number; cy: number; rx: number; ry: number }>>([]);
  const clockRef = useRef(0);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 60 && rect.height > 60) {
        setSize({ width: Math.floor(rect.width), height: Math.floor(rect.height) });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const incomeContext = useMemo(
    () => computeIncomeColorContext(snapshots, city),
    [snapshots, city]
  );

  const summaries = useMemo(
    () => computeDistrictSummaries(snapshots, personsMetaMap, colorMode, UI_PALETTE_SAFE, incomeContext),
    [snapshots, personsMetaMap, colorMode, incomeContext]
  );

  const flows = useMemo(
    () => computeInterDistrictFlows(events, viewYear, summaries),
    [events, viewYear, summaries]
  );

  const agents = useMemo(
    () =>
      selectHighlightedAgents({
        snapshots,
        personsMetaMap,
        selectedPersonId,
        pinnedIds,
        activeRulerPersonId,
        opinionLeaders,
        colorMode,
        incomeContext,
        maxAgents: compact ? 8 : 14,
      }),
    [
      snapshots,
      personsMetaMap,
      selectedPersonId,
      pinnedIds,
      activeRulerPersonId,
      opinionLeaders,
      colorMode,
      incomeContext,
      compact,
    ]
  );

  const alertBanner = useMemo(
    () => getActiveAlertLabelPt(activeEventTypes, activeChallenges),
    [activeEventTypes, activeChallenges]
  );

  useEffect(() => {
    let raf = 0;
    let mounted = true;
    // D-13: com movimento reduzido a cena é redesenhada a cada mudança de ano, sem animação contínua.
    const reduceMotion =
      typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const render = () => {
      if (!mounted) return;
      if (isPlaying) clockRef.current += 0.035;
      else clockRef.current += 0.008;

      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const w = size.width;
        const h = size.height;
        if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
          canvas.width = Math.floor(w * dpr);
          canvas.height = Math.floor(h * dpr);
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          ctx.scale(dpr, dpr);

          // 1. Atmospheric canvas background & subtle grid
          const bgGrad = ctx.createRadialGradient(w * 0.5, h * 0.45, 30, w * 0.5, h * 0.45, Math.max(w, h) * 0.72);
          if (darkTheme) {
            bgGrad.addColorStop(0, SCENE.c0f2036);
            bgGrad.addColorStop(1, SCENE.c080e1a);
          } else {
            bgGrad.addColorStop(0, SCENE.ce2effb);
            bgGrad.addColorStop(1, SCENE.ccbd5e1);
          }
          ctx.fillStyle = bgGrad;
          ctx.fillRect(0, 0, w, h);

          // Decorative water river ribbons flowing behind the central cluster
          const hasWinter = activeChallenges.some((c) => c.type === 'solar_winter' && c.phase === 'active');
          const hasDrought = activeEventTypes.includes('drought');
          const envHealth = city?.environmentHealth ?? 82;
          const riverColor = hasWinter
            ? 'rgba(186, 230, 253, 0.38)'
            : hasDrought
              ? 'rgba(217, 119, 6, 0.18)'
              : darkTheme
                ? 'rgba(14, 165, 233, 0.22)'
                : 'rgba(56, 189, 248, 0.32)';

          ctx.strokeStyle = riverColor;
          ctx.lineWidth = Math.max(18, Math.min(w, h) * 0.07);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(w * 0.05, h * 0.85);
          ctx.bezierCurveTo(w * 0.34, h * 0.66, w * 0.44, h * 0.34, w * 0.94, h * 0.16);
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(w * 0.38, h * 0.06);
          ctx.bezierCurveTo(w * 0.45, h * 0.4, w * 0.64, h * 0.62, w * 0.68, h * 0.96);
          ctx.stroke();

          const anchorMap = new Map<DistrictId, { cx: number; cy: number; rx: number; ry: number }>();
          for (const a of ISLAND_ANCHORS) {
            anchorMap.set(a.id, {
              cx: w * a.nx,
              cy: h * a.ny,
              rx: w * a.rw,
              ry: h * a.rh,
            });
          }

          // 2. Bridges & Animated Migration Trails
          for (const [idA, idB] of BRIDGES) {
            const pA = anchorMap.get(idA)!;
            const pB = anchorMap.get(idB)!;
            ctx.strokeStyle = darkTheme ? SCENE.c334155 : SCENE.c94a3b8;
            ctx.lineWidth = compact ? 4 : 6;
            ctx.beginPath();
            ctx.moveTo(pA.cx, pA.cy);
            ctx.lineTo(pB.cx, pB.cy);
            ctx.stroke();

            ctx.strokeStyle = darkTheme ? 'rgba(56,189,248,0.22)' : 'rgba(255,255,255,0.55)';
            ctx.lineWidth = 1.2;
            ctx.setLineDash([4, 4]);
            ctx.beginPath();
            ctx.moveTo(pA.cx, pA.cy);
            ctx.lineTo(pB.cx, pB.cy);
            ctx.stroke();
            ctx.setLineDash([]);
          }

          // Glowing particles for actual migration flows
          for (let fIdx = 0; fIdx < flows.length; fIdx++) {
            const arc = flows[fIdx]!;
            const pFrom = anchorMap.get(arc.from);
            const pTo = anchorMap.get(arc.to);
            if (!pFrom || !pTo) continue;
            const particles = Math.min(4, Math.max(1, Math.ceil(arc.count / 2)));
            for (let k = 0; k < particles; k++) {
              const t = ((clockRef.current * 0.45 + fIdx * 0.23 + k / particles) % 1 + 1) % 1;
              const px = pFrom.cx + (pTo.cx - pFrom.cx) * t;
              const py = pFrom.cy + (pTo.cy - pFrom.cy) * t;
              ctx.fillStyle = darkTheme ? SCENE.c38bdf8 : SCENE.c0284c7;
              ctx.beginPath();
              ctx.arc(px, py, compact ? 2.2 : 3, 0, Math.PI * 2);
              ctx.fill();
            }
          }

          // 3. Draw 6 Isometric Terraced Islands + Evolving Architecture + Density Glow
          const tech = city?.technology ?? 1;
          const techTier = tech >= 5 ? 3 : tech >= 2.5 ? 2 : tech >= 1.3 ? 1 : 0;
          const maxDistrictPop = Math.max(20, ...Object.values(summaries).map((s) => s.pop));
          const islandHits: Array<{ id: DistrictId; cx: number; cy: number; rx: number; ry: number }> = [];

          for (const anchor of ISLAND_ANCHORS) {
            const geom = anchorMap.get(anchor.id)!;
            const summary = summaries[anchor.id];
            const { cx, cy, rx, ry } = geom;
            const slabDepth = Math.max(10, h * 0.032);
            const popRatio = Math.min(1, summary.pop / maxDistrictPop);
            const isSelDist = selectedDistrict === anchor.id;

            islandHits.push({ id: anchor.id, cx, cy, rx, ry });

            // Island drop shadow
            ctx.fillStyle = darkTheme ? 'rgba(2, 6, 23, 0.5)' : 'rgba(15, 23, 42, 0.18)';
            ctx.beginPath();
            ctx.moveTo(cx, cy - ry + slabDepth + 8);
            ctx.lineTo(cx + rx + 4, cy + slabDepth + 8);
            ctx.lineTo(cx, cy + ry + slabDepth + 8);
            ctx.lineTo(cx - rx - 4, cy + slabDepth + 8);
            ctx.closePath();
            ctx.fill();

            // Base palette by district & climate
            let topFill = darkTheme ? SCENE.c17253b : SCENE.ce2e8f0;
            if (anchor.id === 'agricultural') {
              topFill = hasWinter
                ? darkTheme ? SCENE.c1e3246 : SCENE.ce0f2fe
                : hasDrought || envHealth < 40
                  ? darkTheme ? SCENE.c2b2416 : SCENE.cfef3c7
                  : darkTheme ? SCENE.c153023 : SCENE.cdcfce7;
            } else if (anchor.id === 'industrial') {
              topFill = darkTheme ? SCENE.c23201e : SCENE.ce7e5e4;
            } else if (anchor.id === 'center') {
              topFill = darkTheme ? SCENE.c182b49 : SCENE.cdbeafe;
            } else if (anchor.id === 'popular') {
              topFill = darkTheme ? SCENE.c19273f : SCENE.ce0f2fe;
            } else if (anchor.id === 'institutional') {
              topFill = darkTheme ? SCENE.c231f42 : SCENE.cede9fe;
            } else if (anchor.id === 'upscale') {
              topFill = darkTheme ? SCENE.c133136 : SCENE.cd1fae5;
            }

            drawIsoPrism(
              ctx,
              cx,
              cy,
              rx,
              ry,
              0,
              topFill,
              darkTheme ? SCENE.c1e293b : SCENE.c94a3b8,
              darkTheme ? SCENE.c0f172a : SCENE.c64748b,
              isSelDist ? SCENE.c38bdf8 : darkTheme ? 'rgba(148,163,184,0.35)' : 'rgba(15,23,42,0.22)'
            );

            // Draw front cliff faces explicitly below the top diamond
            ctx.fillStyle = darkTheme ? SCENE.c0f172a : SCENE.c64748b;
            ctx.beginPath();
            ctx.moveTo(cx, cy + ry);
            ctx.lineTo(cx + rx, cy);
            ctx.lineTo(cx + rx, cy + slabDepth);
            ctx.lineTo(cx, cy + ry + slabDepth);
            ctx.closePath();
            ctx.fill();

            ctx.fillStyle = darkTheme ? SCENE.c1e293b : SCENE.c94a3b8;
            ctx.beginPath();
            ctx.moveTo(cx, cy + ry);
            ctx.lineTo(cx - rx, cy);
            ctx.lineTo(cx - rx, cy + slabDepth);
            ctx.lineTo(cx, cy + ry + slabDepth);
            ctx.closePath();
            ctx.fill();

            // Soft density heat glow reflecting population concentration + dominant lens color
            if (summary.pop > 0) {
              const glowColor = summary.segments[0]?.color ?? SCENE.c38bdf8;
              ctx.save();
              ctx.globalAlpha = 0.12 + popRatio * 0.24;
              const rad = ctx.createRadialGradient(cx, cy, 4, cx, cy, rx * 0.85);
              rad.addColorStop(0, glowColor);
              rad.addColorStop(1, 'transparent');
              ctx.fillStyle = rad;
              ctx.beginPath();
              ctx.ellipse(cx, cy, rx * 0.78, ry * 0.75, 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            }

            // Stylized architecture inside the island (bounded strictly within rx * 0.55)
            const sUnit = Math.min(rx, ry);
            if (anchor.id === 'center') {
              const towerH = sUnit * (0.45 + techTier * 0.2);
              drawIsoPrism(ctx, cx - sUnit * 0.38, cy - sUnit * 0.05, sUnit * 0.16, sUnit * 0.1, towerH * 0.72, SCENE.c60a5fa, SCENE.c2563eb, SCENE.c1e40af, SCENE.c93c5fd, true);
              drawIsoPrism(ctx, cx, cy - sUnit * 0.12, sUnit * 0.22, sUnit * 0.13, towerH, SCENE.c93c5fd, SCENE.c3b82f6, SCENE.c1d4ed8, SCENE.cdbeafe, true);
              drawIsoPrism(ctx, cx + sUnit * 0.36, cy + sUnit * 0.02, sUnit * 0.16, sUnit * 0.1, towerH * 0.65, SCENE.c38bdf8, SCENE.c0284c7, SCENE.c0369a1, SCENE.cbae6fd, true);
            } else if (anchor.id === 'industrial') {
              const facH = sUnit * (0.28 + techTier * 0.08);
              drawIsoPrism(ctx, cx - sUnit * 0.32, cy, sUnit * 0.22, sUnit * 0.13, facH, SCENE.ca8a29e, SCENE.c78716c, SCENE.c57534e, SCENE.cd6d3d1, techTier >= 2);
              drawIsoPrism(ctx, cx + sUnit * 0.26, cy + sUnit * 0.05, sUnit * 0.2, sUnit * 0.12, facH * 0.85, SCENE.c94a3b8, SCENE.c64748b, SCENE.c475569, SCENE.ccbd5e1, true);
              if (techTier >= 2) {
                // Solar roof strip on modern factories
                ctx.fillStyle = SCENE.c0ea5e9;
                ctx.fillRect(cx + sUnit * 0.16, cy - facH * 0.85, sUnit * 0.18, 3);
              }
            } else if (anchor.id === 'agricultural') {
              const cropCol = hasWinter
                ? SCENE.c7dd3fc
                : hasDrought || envHealth < 40
                  ? SCENE.cca8a04
                  : SCENE.c22c55e;
              for (let r = -1; r <= 1; r += 2) {
                ctx.fillStyle = cropCol;
                ctx.globalAlpha = 0.5;
                ctx.beginPath();
                ctx.ellipse(cx + r * sUnit * 0.28, cy + sUnit * 0.04, sUnit * 0.2, sUnit * 0.11, -0.35, 0, Math.PI * 2);
                ctx.fill();
                ctx.globalAlpha = 1;
              }
              drawIsoPrism(ctx, cx - sUnit * 0.04, cy - sUnit * 0.15, sUnit * 0.17, sUnit * 0.1, sUnit * 0.22, techTier >= 2 ? SCENE.c7dd3fc : SCENE.cf59e0b, SCENE.cb45309, SCENE.c78350f, SCENE.cfde68a);
            } else if (anchor.id === 'popular') {
              const bH = sUnit * (0.3 + Math.min(0.35, popRatio * 0.3));
              drawIsoPrism(ctx, cx - sUnit * 0.32, cy - sUnit * 0.04, sUnit * 0.17, sUnit * 0.1, bH, SCENE.c94a3b8, SCENE.c475569, SCENE.c334155, SCENE.ccbd5e1, true);
              drawIsoPrism(ctx, cx + sUnit * 0.04, cy - sUnit * 0.1, sUnit * 0.17, sUnit * 0.1, bH * 1.1, SCENE.ccbd5e1, SCENE.c64748b, SCENE.c475569, SCENE.ce2e8f0, true);
              drawIsoPrism(ctx, cx + sUnit * 0.34, cy + sUnit * 0.05, sUnit * 0.16, sUnit * 0.09, bH * 0.85, SCENE.c94a3b8, SCENE.c475569, SCENE.c334155, SCENE.ccbd5e1, true);
            } else if (anchor.id === 'institutional') {
              drawIsoPrism(ctx, cx - sUnit * 0.32, cy + sUnit * 0.02, sUnit * 0.16, sUnit * 0.1, sUnit * 0.28, SCENE.cf1f5f9, SCENE.ccbd5e1, SCENE.c94a3b8, SCENE.cffffff);
              drawIsoPrism(ctx, cx, cy - sUnit * 0.1, sUnit * 0.2, sUnit * 0.12, sUnit * 0.38, SCENE.cc4b5fd, SCENE.c7c3aed, SCENE.c5b21b6, SCENE.cddd6fe, true);
              drawIsoPrism(ctx, cx + sUnit * 0.34, cy + sUnit * 0.03, sUnit * 0.16, sUnit * 0.1, sUnit * 0.28, SCENE.cbae6fd, SCENE.c0284c7, SCENE.c0369a1, SCENE.ce0f2fe);
            } else if (anchor.id === 'upscale') {
              // Strictly 2 villas centered cleanly inside the upscale island
              drawIsoPrism(ctx, cx - sUnit * 0.25, cy - sUnit * 0.04, sUnit * 0.18, sUnit * 0.11, sUnit * 0.26, SCENE.c5eead4, SCENE.c0d9488, SCENE.c115e59, SCENE.c99f6e4, true);
              drawIsoPrism(ctx, cx + sUnit * 0.24, cy + sUnit * 0.06, sUnit * 0.18, sUnit * 0.11, sUnit * 0.24, SCENE.c6ee7b7, SCENE.c059669, SCENE.c065f46, SCENE.ca7f3d0, true);
            }

            // Challenge / crisis district highlight ring
            if (summary.protestShare > 0.22) {
              ctx.strokeStyle = 'rgba(244, 63, 94, 0.72)';
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.ellipse(cx, cy, rx * 0.72, ry * 0.68, 0, 0, Math.PI * 2);
              ctx.stroke();
            }
          }

          hitIslandsRef.current = islandHits;

          // 4. Challenge Overlays (Meteor dome & City Wall)
          for (const ch of activeChallenges) {
            if (ch.phase !== 'warning' && ch.phase !== 'active') continue;
            if (ch.type === 'city_wall' && ch.phase === 'active') {
              const pPop = anchorMap.get('popular')!;
              const pCtr = anchorMap.get('center')!;
              ctx.strokeStyle = SCENE.cef4444;
              ctx.lineWidth = 3;
              ctx.setLineDash([6, 4]);
              ctx.beginPath();
              ctx.ellipse(pPop.cx, pPop.cy, pPop.rx * 0.9, pPop.ry * 0.85, 0, 0, Math.PI * 2);
              ctx.stroke();
              ctx.setLineDash([]);
              ctx.strokeStyle = 'rgba(250, 204, 21, 0.8)';
              ctx.beginPath();
              ctx.moveTo((pPop.cx + pCtr.cx) / 2, pPop.cy - 18);
              ctx.lineTo((pPop.cx + pCtr.cx) / 2, pCtr.cy + 18);
              ctx.stroke();
            } else if (ch.type === 'meteor_impact') {
              const pCtr = anchorMap.get('center')!;
              const prog = Math.max(0, Math.min(1, ch.collectiveProgress / 100));
              ctx.strokeStyle = prog >= 1 ? 'rgba(56,189,248,0.88)' : 'rgba(245,158,11,0.8)';
              ctx.fillStyle = prog >= 1 ? 'rgba(56,189,248,0.12)' : 'rgba(245,158,11,0.08)';
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.arc(pCtr.cx, pCtr.cy - 6, Math.min(pCtr.rx, pCtr.ry) * 0.95, Math.PI, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
            }
          }

          // 5. Key Story Agents ONLY (no 2,700-dot soup!)
          const byDistrictOffset = new Map<DistrictId, number>();
          const pinHits: Array<{
            personId: number;
            name: string;
            detail: string;
            x: number;
            y: number;
            r: number;
          }> = [];

          for (const ag of agents) {
            const geom = anchorMap.get(ag.snap.district);
            if (!geom) continue;
            const slot = byDistrictOffset.get(ag.snap.district) ?? 0;
            byDistrictOffset.set(ag.snap.district, slot + 1);

            const angle = (slot * 2.1) + (ag.isRuler ? 0 : 0.7);
            const ringR = slot === 0 ? 0.15 : 0.38;
            const px = geom.cx + Math.cos(angle) * geom.rx * ringR;
            const py = geom.cy + Math.sin(angle) * geom.ry * ringR + (isPlaying ? Math.sin(clockRef.current * 2 + slot) * 1.4 : 0);
            const pinR = ag.isSelected ? 7.5 : ag.isRuler || ag.isPinned ? 6.2 : 5;

            // Pin halo
            if (ag.isSelected || ag.isPinned) {
              ctx.strokeStyle = ag.isSelected ? SCENE.cffffff : SCENE.cfbbf24;
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.arc(px, py, pinR + 3, 0, Math.PI * 2);
              ctx.stroke();
            }

            ctx.fillStyle = ag.color;
            ctx.beginPath();
            ctx.arc(px, py, pinR, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = darkTheme ? SCENE.c0f172a : SCENE.cffffff;
            ctx.lineWidth = 1.5;
            ctx.stroke();

            // Golden crown on active ruler
            if (ag.isRuler) {
              const cy = py - pinR - 3;
              ctx.fillStyle = SCENE.cfacc15;
              ctx.beginPath();
              ctx.moveTo(px - 5, cy);
              ctx.lineTo(px - 4, cy - 5);
              ctx.lineTo(px, cy - 2);
              ctx.lineTo(px + 4, cy - 5);
              ctx.lineTo(px + 5, cy);
              ctx.closePath();
              ctx.fill();
            }

            // Reaction bubble for stance / crisis
            if (ag.snap.challengeStance && ag.snap.challengeStance !== 'adapt' && !compact) {
              const glyph =
                ag.snap.challengeStance === 'protest'
                  ? '!'
                  : ag.snap.challengeStance === 'hoard'
                    ? 'P'
                    : ag.snap.challengeStance === 'mobilize'
                      ? '+'
                      : '✦';
              const bx = px + pinR + 5;
              const by = py - pinR - 4;
              ctx.fillStyle = ag.snap.challengeStance === 'protest' ? SCENE.ce11d48 : SCENE.c0284c7;
              ctx.beginPath();
              ctx.roundRect(bx - 6, by - 6, 12, 12, 3);
              ctx.fill();
              ctx.fillStyle = SCENE.cffffff;
              ctx.font = '700 8px Inter, sans-serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(glyph, bx, by);
            }

            const name = ag.meta?.name ?? `Habitante #${ag.snap.personId}`;
            pinHits.push({
              personId: ag.snap.personId,
              name,
              detail: `${ag.snap.age}a · ${summaries[ag.snap.district].namePt} · ${formatUsd(ag.snap.annualIncome)}`,
              x: px,
              y: py,
              r: pinR + 5,
            });
          }

          hitPinsRef.current = pinHits;

          // 6. Clean Non-Overlapping Pill Labels for All 6 Islands
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          for (const anchor of ISLAND_ANCHORS) {
            const geom = anchorMap.get(anchor.id)!;
            const summary = summaries[anchor.id];
            const labelText =
              anchor.id === 'institutional'
                ? 'Setor Institucional'
                : `${summary.namePt} · ${summary.pop} hab`;

            ctx.font = compact
              ? '600 10px Inter, sans-serif'
              : '700 11px Inter, sans-serif';
            const metricsW = ctx.measureText(labelText).width + 14;
            const lx = geom.cx;
            const ly = geom.cy + geom.ry + (compact ? 11 : 14);

            ctx.fillStyle = darkTheme ? 'rgba(15, 23, 42, 0.9)' : 'rgba(255, 255, 255, 0.94)';
            ctx.strokeStyle =
              selectedDistrict === anchor.id
                ? SCENE.c38bdf8
                : darkTheme
                  ? 'rgba(148, 163, 184, 0.35)'
                  : 'rgba(100, 116, 139, 0.35)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.roundRect(lx - metricsW / 2, ly - 10, metricsW, 20, 6);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = darkTheme ? SCENE.cf1f5f9 : SCENE.c0f172a;
            ctx.fillText(labelText, lx, ly);
          }

          ctx.restore();
        }
      }

      if (isPlaying && !reduceMotion) {
        raf = requestAnimationFrame(render);
      }
    };

    render();
    return () => {
      mounted = false;
      if (raf) cancelAnimationFrame(raf);
    };
  }, [
    size,
    city,
    summaries,
    flows,
    agents,
    isPlaying,
    darkTheme,
    activeChallenges,
    activeEventTypes,
    selectedDistrict,
    compact,
  ]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    for (let i = hitPinsRef.current.length - 1; i >= 0; i--) {
      const p = hitPinsRef.current[i]!;
      if ((p.x - x) ** 2 + (p.y - y) ** 2 <= p.r * p.r) {
        onSelectPerson(p.personId);
        return;
      }
    }

    for (const isl of hitIslandsRef.current) {
      const dx = Math.abs(x - isl.cx) / Math.max(1, isl.rx);
      const dy = Math.abs(y - isl.cy) / Math.max(1, isl.ry);
      if (dx + dy <= 1.08) {
        setSelectedDistrict((prev) => (prev === isl.id ? null : isl.id));
        return;
      }
    }
    setSelectedDistrict(null);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    for (let i = hitPinsRef.current.length - 1; i >= 0; i--) {
      const p = hitPinsRef.current[i]!;
      if ((p.x - x) ** 2 + (p.y - y) ** 2 <= p.r * p.r) {
        setHoveredAgent({ name: p.name, detail: p.detail, x: e.clientX, y: e.clientY });
        return;
      }
    }
    setHoveredAgent(null);
  };

  const selSummary = selectedDistrict ? summaries[selectedDistrict] : null;
  const dioramaLabel = `Diorama da cidade no ano ${viewYear}. ${Object.values(summaries)
    .map((d) => `${d.namePt}: ${d.pop} habitantes`)
    .join('; ')}.`;

  return (
    <div ref={containerRef} className="relative h-full min-h-[260px] w-full overflow-hidden">
      <canvas
        ref={canvasRef}
        onClick={handleCanvasClick}
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHoveredAgent(null)}
        className="block h-full w-full cursor-pointer"
        role="img"
        aria-label={dioramaLabel}
      />

      {/* D-13: os distritos como botões reais, para quem não usa o mouse */}
      <ul className="sr-only focus-within:not-sr-only focus-within:absolute focus-within:bottom-2 focus-within:left-2 focus-within:z-10 focus-within:flex focus-within:flex-wrap focus-within:gap-1.5" aria-label="Distritos da cidade">
        {Object.values(summaries).map((d) => (
          <li key={d.id}>
            <button
              type="button"
              aria-pressed={selectedDistrict === d.id}
              onClick={() => setSelectedDistrict((prev) => (prev === d.id ? null : d.id))}
              className="min-h-8 rounded-control border border-border bg-surface px-2 text-[13px] text-ink"
            >
              {d.namePt}: {d.pop} hab.
            </button>
          </li>
        ))}
      </ul>

      {/* Alert Pill */}
      {alertBanner && !compact && (
        <div
          className={`pointer-events-none absolute left-3 top-3 rounded-lg border px-2.5 py-1 text-[13px] font-semibold shadow-md backdrop-blur-xs ${
            alertBanner.tone === 'rose'
              ? 'border-bad/50 bg-bad/20 text-bad'
              : alertBanner.tone === 'sky'
                ? 'border-accent/50 bg-accent/20 text-accent'
                : 'border-warn/50 bg-warn/20 text-warn'
          }`}
        >
          {alertBanner.label}
        </div>
      )}

      {/* Selected District Floating Card */}
      {selSummary && !compact && (
        <div className="absolute right-3 top-3 w-60 rounded-xl border border-border bg-surface/95 p-3 text-[13px] shadow-xl backdrop-blur-xs">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="font-bold text-ink">{selSummary.namePt}</span>
            <button
              type="button"
              onClick={() => setSelectedDistrict(null)}
              aria-label="Fechar resumo do distrito"
              className="rounded p-0.5 text-muted hover:bg-border"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5 tabular-nums text-[13px] text-ink">
            <div>Pop.: <strong>{selSummary.pop} hab</strong></div>
            <div>Mediana: <strong>{formatUsd(selSummary.medianIncome)}</strong></div>
            <div>Felic.: <strong>{formatNum(selSummary.avgHappiness, 1)}</strong></div>
            <div>Desemp.: <strong>{formatNum(selSummary.unemploymentPct, 1)}%</strong></div>
          </div>
          {selSummary.segments.length > 0 && (
            <div className="mt-2 space-y-1">
              <div className="flex h-2 w-full overflow-hidden rounded-full bg-border">
                {selSummary.segments.map((s) => (
                  <div
                    key={s.key}
                    style={{ width: `${s.pct}%`, backgroundColor: s.color }}
                    title={`${s.label}: ${s.pct}%`}
                  />
                ))}
              </div>
              <div className="flex flex-wrap gap-x-2 gap-y-0.5 text-[13px] text-muted">
                {selSummary.segments.slice(0, 4).map((s) => (
                  <span key={s.key} className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: s.color }} />
                    {s.label} ({s.pct}%)
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Agent Hover Tooltip */}
      {hoveredAgent && (
        <div
          style={{ left: hoveredAgent.x + 12, top: hoveredAgent.y - 12 }}
          className="pointer-events-none fixed z-50 rounded-lg border border-border bg-surface/95 px-2.5 py-1.5 text-[13px] shadow-lg"
        >
          <div className="font-bold text-ink">{hoveredAgent.name}</div>
          <div className="text-[13px] text-muted">{hoveredAgent.detail}</div>
        </div>
      )}

      {/* Subtle footer caption */}
      {!compact && currentMetrics && (
        <div className="pointer-events-none absolute bottom-2 left-3 rounded-md bg-surface/75 px-2 py-0.5 text-[13px] text-ink backdrop-blur-xs">
          Tecnologia {formatNum(currentMetrics.technology, 2)}× · Saúde Ambiental{' '}
          {Math.round(currentMetrics.environmentHealth)}% · Clique em uma ilha ou personagem
        </div>
      )}
    </div>
  );
};
