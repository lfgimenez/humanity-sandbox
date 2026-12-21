import { Layers, LocateFixed, MessageCircle, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DISTRICT_LAYOUT } from '../../engine/cityLayout';
import type {
  ActiveChallengeState,
  CityState,
  GlobalEventType,
  PersonStaticMeta,
  PersonYearSnapshot,
  ResidentialDistrictId,
} from '../../engine/types';
import {
  computeIncomeColorContext,
  heatmapRgba,
  HEATMAP_MODE_LABELS,
  type HeatmapMode,
  type MapColorMode,
} from '../utils/colors';
import { DISTRICT_LABELS, SECTOR_LABELS, fixedKey, formatUsdText, roundTo } from '../utils/format';
import { SCENE } from '../theme/scenePalette';
import { drawAvatars } from './cityMap/drawAvatars';
import { drawStaticLayer } from './cityMap/drawStaticLayer';
import { useMapCamera } from './cityMap/useMapCamera';
import {
  STANCE_BUBBLE_STYLE,
  STANCE_LABEL_PT,
  GRID_H,
  GRID_W,
  type PositionedPerson,
  personOffset,
  workplaceAnchor,
} from '../map/drawShapes';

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
  heatmapMode: HeatmapMode;
  onChangeHeatmapMode: (mode: HeatmapMode) => void;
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
  heatmapMode,
  onChangeHeatmapMode,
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
  const { zoom, setZoom, pan, setPan, dragging, hovered, handlers } = useMapCamera({
    canvasRef,
    positionedRef,
    onSelectPerson,
  });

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
          label = formatUsdText(avgW);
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
    const dpr = Math.min(2, window.devicePixelRatio || 1);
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
    const staticKey = `${physW}x${physH}@${dpr}:${fixedKey(zoom, 2)}:${fixedKey(pan.x, 1)},${fixedKey(pan.y, 1)}:${darkTheme ? 1 : 0}:${techTier}:${envTier}:${hasWinter ? 1 : 0}:${hasDrought ? 1 : 0}`;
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
        drawStaticLayer(sctx, {
          width: size.width,
          height: size.height,
          tilePx,
          originX,
          originY,
          darkTheme,
          hasWinter,
          hasDrought,
          envTier,
          techTier,
        });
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
          ctx.fillStyle = heatmapRgba(hm.val01);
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
          ctx.fillStyle = darkTheme ? SCENE.cf8fafc : SCENE.c0f172a;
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
        ? SCENE.cef4444
        : h.sheltered
          ? SCENE.cf59e0b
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
        ctx.fillStyle = `rgba(56, 189, 248, ${fixedKey(alpha, 2)})`;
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
    drawAvatars(ctx, positioned, {
      colorMode,
      incomeContext,
      phase,
      clock,
      darkTheme,
      pinnedSet,
      activeRulerPersonId,
      selectedPersonId,
    });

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
              ? { glyph: '⌂', bg: SCENE.ce11d48, border: SCENE.cfda4af }
              : p.snap.hunger > 0.5
                ? { glyph: '!', bg: SCENE.cea580c, border: SCENE.cfdba74 }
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

        ctx.fillStyle = SCENE.cffffff;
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
        ctx.strokeStyle = SCENE.cef4444;
        ctx.lineWidth = Math.max(4, tilePx * 0.45);
        ctx.beginPath();
        ctx.moveTo(wallX, wallY0);
        ctx.lineTo(wallX, wallY1);
        ctx.moveTo(toScreenX(16), midY);
        ctx.lineTo(toScreenX(32), midY);
        ctx.stroke();

        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = SCENE.cfef08a;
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

          ctx.fillStyle = SCENE.cfb923c;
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

  return (
    <div
      className={
        borderless
          ? 'relative flex h-full flex-col overflow-hidden bg-surface'
          : 'relative flex h-full flex-col overflow-hidden rounded-xl border border-border bg-surface'
      }
    >
      {/* Controles do mapa (D-05), em barra própria para não cobrir os rótulos dos distritos */}
      <div className="z-10 flex flex-wrap items-start justify-between gap-2 border-b border-border bg-surface px-2 py-1.5 text-[13px]">
        <div className="flex flex-wrap items-center gap-1.5 rounded-control border border-border bg-surface/90 p-1 backdrop-blur-xs">
          <label className="flex items-center gap-1.5 font-medium text-muted">
            <Layers className="h-3.5 w-3.5" />
            <select
              value={heatmapMode}
              aria-label="Mapa de calor"
              onChange={(e) => onChangeHeatmapMode(e.target.value as HeatmapMode)}
              className="rounded-md border border-control bg-surface px-2 py-1 text-[13px] text-ink"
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
            onClick={() => setShowBubbles((b) => !b)}
            aria-pressed={showBubbles}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[13px] font-medium transition ${
              showBubbles
                ? 'border-accent/50 bg-accent/15 text-accent'
                : 'border-border text-muted hover:bg-raised'
            }`}
            title="Mostrar ou ocultar balões de reação dos habitantes"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            Balões
          </button>

          {densityMode && (
            <span className="rounded-full bg-accent/15 px-2 py-0.5 text-[13px] font-semibold text-accent">
              Modo densidade ({livingSnapshots.length} hab)
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 rounded-control border border-border bg-surface/90 p-1 backdrop-blur-xs">
          {followPersonId !== null && (
            <span className="mr-1 inline-flex items-center gap-1 rounded bg-accent/15 px-2 py-0.5 text-[13px] font-medium text-accent">
              <LocateFixed className="h-3 w-3" />
              Seguindo #{followPersonId}
            </span>
          )}
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(3.5, roundTo((z * 1.2), 2)))}
            className="rounded border border-border p-1 text-muted hover:bg-raised"
            aria-label="Aumentar zoom"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.75, roundTo((z * 0.83), 2)))}
            className="rounded border border-border p-1 text-muted hover:bg-raised"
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
            className="rounded border border-border p-1 text-muted hover:bg-raised"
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
              setZoom((z) => Math.min(3.5, roundTo((z * 1.2), 2)));
            } else if (e.key === '-') {
              e.preventDefault();
              setZoom((z) => Math.max(0.75, roundTo((z * 0.83), 2)));
            } else if (e.key === '0') {
              e.preventDefault();
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }
          }}
          {...handlers}
          className={`h-full w-full touch-none ${dragging ? 'cursor-grabbing' : 'cursor-pointer'}`}
        />

        {primaryChallenge && (
          <div className="pointer-events-none absolute left-3 top-3 z-20 max-w-xs rounded-xl border border-warn/40 bg-surface/85 px-3 py-2 text-[13px] text-ink shadow-lg backdrop-blur-sm">
            <div className="flex items-center justify-between gap-2 font-bold">
              <span className="truncate text-warn">{primaryChallenge.namePt}</span>
              <span className="shrink-0 text-[11px] uppercase text-muted">
                {primaryChallenge.phase === 'warning'
                  ? `Faltam ${Math.max(0, primaryChallenge.targetYear - viewYear)}a`
                  : primaryChallenge.phase === 'active'
                    ? 'Em curso'
                    : 'Resolvido'}
              </span>
            </div>
            <div className="mt-1 flex items-center justify-between text-[13px] text-muted">
              <span>Preparação coletiva</span>
              <span className="font-bold tabular-nums text-accent">
                {fixedKey(primaryChallenge.collectiveProgress, 0)}%
              </span>
            </div>
            <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-raised">
              <div
                className="h-full rounded-full bg-gradient-to-r from-warn to-good"
                style={{
                  width: `${Math.min(100, Math.max(0, primaryChallenge.collectiveProgress))}%`,
                }}
              />
            </div>
            <div className="mt-1 flex flex-wrap gap-x-2 text-[13px] tabular-nums text-muted">
              <span>Mob.: {primaryChallenge.stanceCounts.mobilize}</span>
              <span>Abrigo: {primaryChallenge.stanceCounts.hoard}</span>
              <span>Fé: {primaryChallenge.stanceCounts.spiritual}</span>
              <span>Prot.: {primaryChallenge.stanceCounts.protest}</span>
            </div>
            {primaryChallenge.outcomeSummaryPt && (
              <div className="mt-1 text-[13px] text-good">
                {primaryChallenge.outcomeSummaryPt}
              </div>
            )}
          </div>
        )}

        {civilizationEnded && endYear !== null && viewYear === endYear && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-bg/70 backdrop-blur-[2px]">
            <div className="pointer-events-auto rounded-xl border border-bad/40 bg-surface px-6 py-4 text-center shadow-xl">
              <p className="text-sm font-semibold uppercase tracking-wider text-bad">
                Fim da Civilização
              </p>
              <p className="mt-1 text-lg font-bold text-ink">
                População chegou a 0 habitantes no Ano {endYear}
              </p>
              <p className="mt-1 text-[13px] text-muted">
                Use a barra de tempo abaixo para fazer replay histórico ou reinicie com outro cenário.
              </p>
              {onOpenSummary && (
                <button
                  type="button"
                  onClick={onOpenSummary}
                  className="mt-3 rounded-lg bg-accent px-3.5 py-1.5 text-[13px] font-semibold text-on-accent transition hover:bg-accent"
                >
                  Ver resumo final do cenário
                </button>
              )}
            </div>
          </div>
        )}

        {hovered && (
          <div
            className="pointer-events-none fixed z-50 rounded-lg border border-border bg-surface/95 px-3 py-2 text-[13px] text-ink shadow-xl"
            style={{ left: hovered.clientX + 12, top: hovered.clientY + 12 }}
          >
            <div className="font-semibold text-ink">
              {hovered.meta?.name ?? `Pessoa #${hovered.snap.personId}`} ({hovered.snap.age} anos)
            </div>
            <div className="mt-0.5 text-muted">
              {DISTRICT_LABELS[hovered.snap.district]} · {SECTOR_LABELS[hovered.snap.sector]}
            </div>
            <div className="mt-1 grid grid-cols-3 gap-2 tabular-nums text-[13px]">
              <span>Renda: {formatUsdText(hovered.snap.annualIncome)}</span>
              <span>Saúde: {Math.round(hovered.snap.health)}</span>
              <span>Felic.: {Math.round(hovered.snap.happiness)}</span>
            </div>
            {(hovered.snap.challengeStance || hovered.snap.hasPrivateShelter) && (
              <div className="mt-1 text-[13px] text-warn">
                {hovered.snap.challengeStance
                  ? `Postura: ${STANCE_LABEL_PT[hovered.snap.challengeStance]}`
                  : ''}
                {hovered.snap.hasPrivateShelter ? ' · Abrigo privado' : ''}
              </div>
            )}
          </div>
        )}
      </div>

    </div>
  );
};

