import { useRef, useState } from 'react';
import type React from 'react';
import type { PersonStaticMeta, PersonYearSnapshot } from '../../../engine/types';
import type { PositionedPerson } from '../../map/drawShapes';
import { roundTo } from '../../utils/format';

export interface HoveredPerson {
  snap: PersonYearSnapshot;
  meta: PersonStaticMeta | undefined;
  clientX: number;
  clientY: number;
}

interface MapCameraOptions {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  positionedRef: React.MutableRefObject<PositionedPerson[]>;
  onSelectPerson: (personId: number) => void;
}

const MIN_ZOOM = 0.75;
const MAX_ZOOM = 3.5;

/** Câmera do mapa (zoom, arrasto, pinça, roda) e hover sobre habitantes (D-16: saiu de CityMapCanvas). */
export function useMapCamera({ canvasRef, positionedRef, onSelectPerson }: MapCameraOptions) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [hovered, setHovered] = useState<HoveredPerson | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; panX: number; panY: number; moved: boolean }>({
    x: 0,
    y: 0,
    panX: 0,
    panY: 0,
    moved: false,
  });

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
        MIN_ZOOM,
        Math.min(MAX_ZOOM, roundTo((pinchRef.current.zoom * (newDist / pinchRef.current.dist)), 2))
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
    setZoom((z) => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, roundTo((z * factor), 2))));
  };

  const handlePointerLeave = () => {
    if (activePointersRef.current.size === 0) {
      setDragging(false);
      setHovered(null);
    }
  };

  return {
    zoom,
    setZoom,
    pan,
    setPan,
    dragging,
    hovered,
    handlers: {
      onPointerDown: handlePointerDown,
      onPointerMove: handlePointerMove,
      onPointerUp: handlePointerUpOrCancel,
      onPointerCancel: handlePointerUpOrCancel,
      onPointerLeave: handlePointerLeave,
      onWheel: handleWheel,
    },
  };
}
