import { describe, expect, it } from 'vitest';
import type { SimulationEvent } from '../src/engine/types';
import { EVENT_EXPLANATIONS_PT, explainEvent } from '../src/ui/copy/eventExplanations';

const regime = (metadata?: SimulationEvent['metadata']): SimulationEvent => ({
  year: 87,
  type: 'regime_change',
  descriptionPt: 'Crise política: golpe militar substituiu A por B.',
  metadata,
});

describe('Interface: "Por que isso aconteceu" (F-02)', () => {
  it('troca de regime usa causas, tipo de transição, violência e risco do evento', () => {
    const e = explainEvent(
      regime({
        from: 'liberal_democracy',
        to: 'military_dictatorship',
        transitionType: 'golpe militar',
        violent: true,
        conflictYears: 2,
        hazard: 0.1234,
        causes: 'legitimidade 18%; fome em 24% da população; crise econômica',
      }),
      'regime'
    );
    expect(e.causes).toEqual(['legitimidade 18%', 'fome em 24% da população', 'crise econômica']);
    expect(e.transition).toBe('Transição violenta (golpe militar), com 2 anos de conflito.');
    expect(e.hazard).toContain('12,3%');
    expect(e.general).toBe(EVENT_EXPLANATIONS_PT.regime);
  });

  it('transição pacífica não cita anos de conflito', () => {
    const e = explainEvent(
      regime({ transitionType: 'reforma pacífica', violent: false, conflictYears: 0, causes: 'legitimidade 40%' }),
      'regime'
    );
    expect(e.transition).toBe('Transição pacífica (reforma pacífica).');
  });

  it('um ano de conflito vai no singular', () => {
    const e = explainEvent(regime({ transitionType: 'junta militar', violent: true, conflictYears: 1 }), 'regime');
    expect(e.transition).toBe('Transição violenta (junta militar), com 1 ano de conflito.');
  });

  it('sem dados no evento (estado vazio), mantém o texto geral', () => {
    const e = explainEvent(regime(undefined), 'regime');
    expect(e).toEqual({ general: EVENT_EXPLANATIONS_PT.regime, causes: [], details: [], transition: null, hazard: null });
  });

  it('eventos de outros tipos mantêm o texto geral', () => {
    const drought: SimulationEvent = {
      year: 10,
      type: 'global_event',
      descriptionPt: 'Seca',
      metadata: { eventType: 'drought', causes: 'não deve aparecer' },
    };
    const e = explainEvent(drought, 'drought');
    expect(e.general).toBe(EVENT_EXPLANATIONS_PT.drought);
    expect(e.causes).toEqual([]);
  });
});

describe('Interface: detalhes de evento global (D5)', () => {
  const global = (metadata: SimulationEvent['metadata']): SimulationEvent => ({
    year: 40,
    type: 'global_event',
    descriptionPt: 'Evento.',
    metadata,
  });

  it('seca cita a duração', () => {
    const e = explainEvent(global({ eventType: 'drought', duration: 2 }), 'drought');
    expect(e.details).toEqual(['Duração: 2 anos.']);
    expect(e.general).toBe(EVENT_EXPLANATIONS_PT.drought);
  });

  it('crise cita o tamanho da queda da produção', () => {
    const e = explainEvent(global({ eventType: 'economic_crisis', productionDrop: 0.18 }), 'crisis');
    expect(e.details).toEqual(['Queda da produção: 18%.']);
  });

  it('desastre cita o distrito e as moradias perdidas', () => {
    const e = explainEvent(
      global({ eventType: 'natural_disaster', targetDistrict: 'agricultural', housingLoss: 3 }),
      'crisis'
    );
    expect(e.details).toEqual(['Atingiu Zona Agrícola: 3 moradias perdidas.']);
  });

  it('evento sem metadados não inventa detalhes', () => {
    const e = explainEvent({ year: 5, type: 'global_event', descriptionPt: 'x' }, 'crisis');
    expect(e.details).toEqual([]);
  });
});
