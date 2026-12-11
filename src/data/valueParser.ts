import type { ValuesAxes } from '../engine/types';

export interface ParsedValuesResult {
  values: ValuesAxes;
  engagement: number;
}

function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Converts a Portuguese short values label into the 5 continuous axes (-1..1, pragmatism 0..1)
 * and political/social engagement (0..1) per Section 1.
 */
export function parseValuesText(rawText: string): ParsedValuesResult {
  const normalized = normalizeText(rawText || '');
  const tokens = normalized.split(/[\s,;/]+/).filter(Boolean);

  const values: ValuesAxes = {
    authority: 0,
    tradition: 0,
    collectivism: 0,
    nationalism: 0,
    pragmatism: 0.3,
  };

  let engagement = 0.5;
  let isModerate = false;
  let matchedAny = false;

  for (const token of tokens) {
    if (token === 'moderado' || token === 'moderada') {
      isModerate = true;
      matchedAny = true;
      continue;
    }

    if (token === 'apolitico' || token === 'apolitica') {
      values.authority = 0;
      values.tradition = 0;
      values.collectivism = 0;
      values.nationalism = 0;
      values.pragmatism = 0.2;
      engagement = 0.1;
      matchedAny = true;
      continue;
    }

    if (token === 'tradicionalista') {
      values.tradition += 0.8;
      values.authority += 0.25;
      values.pragmatism = Math.min(values.pragmatism, 0.25);
      engagement = Math.max(engagement, 0.55);
      matchedAny = true;
    } else if (token === 'conservador' || token === 'conservadora') {
      values.tradition += 0.6;
      values.authority += 0.3;
      engagement = Math.max(engagement, 0.6);
      matchedAny = true;
    } else if (token === 'progressista') {
      values.tradition -= 0.7;
      values.authority -= 0.2;
      values.collectivism += 0.2;
      engagement = Math.max(engagement, 0.7);
      matchedAny = true;
    } else if (token === 'libertario' || token === 'libertaria') {
      values.authority -= 0.8;
      values.collectivism -= 0.6;
      engagement = Math.max(engagement, 0.7);
      matchedAny = true;
    } else if (token === 'comunitarista') {
      values.collectivism += 0.7;
      values.tradition += 0.15;
      engagement = Math.max(engagement, 0.65);
      matchedAny = true;
    } else if (token === 'nacionalista') {
      values.nationalism += 0.8;
      values.authority += 0.25;
      engagement = Math.max(engagement, 0.75);
      matchedAny = true;
    } else if (token === 'cosmopolita') {
      values.nationalism -= 0.7;
      values.tradition -= 0.2;
      engagement = Math.max(engagement, 0.65);
      matchedAny = true;
    } else if (token === 'pragmatico' || token === 'pragmatica') {
      values.pragmatism = 0.9;
      engagement = Math.max(engagement, 0.45);
      matchedAny = true;
    } else if (token === 'empreendedor' || token === 'empreendedora') {
      values.collectivism -= 0.45;
      values.authority -= 0.2;
      values.pragmatism = 0.7;
      engagement = Math.max(engagement, 0.55);
      matchedAny = true;
    } else if (token === 'aspiracional') {
      values.collectivism -= 0.2;
      values.tradition -= 0.2;
      values.pragmatism = 0.65;
      engagement = Math.max(engagement, 0.5);
      matchedAny = true;
    } else if (token === 'fatalista') {
      values.tradition += 0.3;
      values.authority += 0.15;
      values.pragmatism = 0.2;
      engagement = 0.25;
      matchedAny = true;
    } else if (token === 'reformista') {
      values.tradition -= 0.5;
      values.authority -= 0.2;
      values.collectivism += 0.25;
      engagement = Math.max(engagement, 0.75);
      matchedAny = true;
    } else if (token === 'secular') {
      values.tradition -= 0.45;
      values.authority -= 0.25;
      values.nationalism -= 0.15;
      values.pragmatism = 0.6;
      engagement = Math.max(engagement, 0.6);
      matchedAny = true;
    } else if (token === 'competitivo' || token === 'competitiva') {
      values.collectivism -= 0.6;
      values.pragmatism = 0.75;
      engagement = Math.max(engagement, 0.5);
      matchedAny = true;
    }
  }

  if (isModerate) {
    // Moderate modifier softens extreme ideological positions
    const scale = matchedAny && tokens.length > 1 ? 0.6 : 0.3;
    values.authority *= scale;
    values.tradition *= scale;
    values.collectivism *= scale;
    values.nationalism *= scale;
    values.pragmatism = Math.max(values.pragmatism, 0.55);
    engagement = Math.min(engagement, 0.5);
  }

  return {
    values: {
      authority: clamp(values.authority, -1, 1),
      tradition: clamp(values.tradition, -1, 1),
      collectivism: clamp(values.collectivism, -1, 1),
      nationalism: clamp(values.nationalism, -1, 1),
      pragmatism: clamp(values.pragmatism, 0, 1),
    },
    engagement: clamp(engagement, 0.05, 1),
  };
}
