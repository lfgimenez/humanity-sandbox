import { SCENE } from '../../theme/scenePalette';
import { type IncomeColorContext, type MapColorMode, personColor } from '../../utils/colors';
import type { PositionedPerson } from '../../map/drawShapes';

export interface AvatarContext {
  colorMode: MapColorMode;
  incomeContext: IncomeColorContext;
  /** Fase da animação de deslocamento (0 = parado). */
  phase: number;
  /** Relógio da animação, em segundos. */
  clock: number;
  darkTheme: boolean;
  pinnedSet: ReadonlySet<number>;
  activeRulerPersonId: number | null;
  selectedPersonId: number | null;
}

/** Desenha os habitantes como mini-avatares: sombra, aros, corpo, cabeça, coroa e destaque (D-16: saiu de CityMapCanvas). */
export function drawAvatars(
  ctx: CanvasRenderingContext2D,
  positioned: readonly PositionedPerson[],
  { colorMode, incomeContext, phase, clock, darkTheme, pinnedSet, activeRulerPersonId, selectedPersonId }: AvatarContext
): void {
  for (const p of positioned) {
    const { snap, meta, sx, sy, radius } = p;
    const fill = personColor(snap, colorMode, meta, incomeContext);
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
      ctx.strokeStyle = SCENE.cfbbf24;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(sx, drawY, radius + 2.2, Math.PI * 0.85, Math.PI * 2.15);
      ctx.stroke();
    }

    // Homeless dashed ring
    if (snap.homeless) {
      ctx.save();
      ctx.setLineDash([2, 2]);
      ctx.strokeStyle = SCENE.cef4444;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(sx, drawY, radius + 2.6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Pinned ring
    if (pinnedSet.has(snap.personId)) {
      ctx.strokeStyle = SCENE.cfacc15;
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
    ctx.fillStyle = snap.age >= 65 ? SCENE.ce2e8f0 : SCENE.cfde68a;
    ctx.beginPath();
    ctx.arc(sx, drawY - radius * 0.62, headR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = fill;
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Active ruler golden crown
    if (activeRulerPersonId !== null && snap.personId === activeRulerPersonId) {
      const cy = drawY - radius * 1.45;
      ctx.fillStyle = SCENE.cfacc15;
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
      ctx.strokeStyle = SCENE.cffffff;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, drawY, radius + 4.5, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = SCENE.c38bdf8;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(sx, drawY, radius + 6.4, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}
