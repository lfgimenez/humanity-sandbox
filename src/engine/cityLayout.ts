import type { SeededPRNG } from './prng';
import type { DistrictId, ResidentialDistrictId } from './types';

export interface DistrictBounds {
  id: DistrictId;
  namePt: string;
  xMin: number;
  yMin: number;
  xMax: number;
  yMax: number;
  residential: boolean;
}

export interface CivicLandmark {
  id: 'hospital' | 'school' | 'cityHall' | 'courthouse' | 'temple';
  namePt: string;
  district: DistrictId;
  tileX: number;
  tileY: number;
}

/**
 * Shared 48x32 city grid partition with non-overlapping district rectangles.
 */
export const DISTRICT_LAYOUT: Record<DistrictId, DistrictBounds> = {
  agricultural: {
    id: 'agricultural',
    namePt: 'Zona Agrícola',
    xMin: 0,
    yMin: 0,
    xMax: 15,
    yMax: 31,
    residential: true,
  },
  industrial: {
    id: 'industrial',
    namePt: 'Distrito Industrial',
    xMin: 16,
    yMin: 0,
    xMax: 31,
    yMax: 13,
    residential: true,
  },
  popular: {
    id: 'popular',
    namePt: 'Bairro Popular',
    xMin: 16,
    yMin: 14,
    xMax: 31,
    yMax: 31,
    residential: true,
  },
  center: {
    id: 'center',
    namePt: 'Centro',
    xMin: 32,
    yMin: 0,
    xMax: 47,
    yMax: 13,
    residential: true,
  },
  institutional: {
    id: 'institutional',
    namePt: 'Setor Institucional',
    xMin: 32,
    yMin: 14,
    xMax: 39,
    yMax: 31,
    residential: false,
  },
  upscale: {
    id: 'upscale',
    namePt: 'Bairro Alto',
    xMin: 40,
    yMin: 14,
    xMax: 47,
    yMax: 31,
    residential: true,
  },
};

export const CIVIC_LANDMARKS: readonly CivicLandmark[] = [
  { id: 'cityHall', namePt: 'Prefeitura', district: 'institutional', tileX: 35, tileY: 16 },
  { id: 'courthouse', namePt: 'Tribunal', district: 'institutional', tileX: 35, tileY: 19 },
  { id: 'hospital', namePt: 'Hospital Central', district: 'institutional', tileX: 35, tileY: 22 },
  { id: 'school', namePt: 'Escola Pública', district: 'institutional', tileX: 35, tileY: 25 },
  { id: 'temple', namePt: 'Templo Ecumênico', district: 'institutional', tileX: 35, tileY: 28 },
];

/**
 * Assigns a deterministic residential tile within the district bounds (leaving 1-tile road margin).
 */
export function assignHouseholdTile(
  district: ResidentialDistrictId,
  householdId: number,
  prng?: SeededPRNG
): { tileX: number; tileY: number } {
  const b = DISTRICT_LAYOUT[district];
  const minX = b.xMin + 1;
  const maxX = b.xMax - 1;
  const minY = b.yMin + 1;
  const maxY = b.yMax - 1;

  if (prng) {
    // M-22: cosmetic placement draws from its own substream and never consumes the caller's
    // stream, so map positions cannot shift births, deaths or any other module's draws.
    const layout = prng.fork('layout', householdId);
    return {
      tileX: layout.int(minX, maxX),
      tileY: layout.int(minY, maxY),
    };
  }

  const width = maxX - minX + 1;
  const height = maxY - minY + 1;
  const offset = (householdId * 7) % (width * height);
  return {
    tileX: minX + (offset % width),
    tileY: minY + Math.floor(offset / width),
  };
}
