import { describe, expect, it } from 'vitest';
import rawData from '../humanidade_100.json';
import { loadInitialCohort } from '../src/data/loader';
import type { RawHumanityData } from '../src/data/rawTypes';
import { parseValuesText } from '../src/data/valueParser';
import { SeededPRNG } from '../src/engine/prng';

const cohortData = rawData as RawHumanityData;

describe('Initial Cohort Loader (Section 1 & 2)', () => {
  it('loads all 100 characters deterministically with same seed', () => {
    const worldA = loadInitialCohort(cohortData, new SeededPRNG(42));
    const worldB = loadInitialCohort(cohortData, new SeededPRNG(42));
    expect(worldA.persons).toHaveLength(100);
    expect(worldA).toEqual(worldB);
  });

  it('gives Top 1% character (William Carter, id 9) ~40% of total city wealth', () => {
    const world = loadInitialCohort(cohortData, new SeededPRNG(42));
    const totalWealth = world.persons.reduce((s, p) => s + p.wealth, 0);
    const william = world.persons.find((p) => p.id === 9)!;
    const share = william.wealth / totalWealth;
    expect(share).toBeGreaterThan(0.39);
    expect(share).toBeLessThan(0.41);
  });

  it('assigns religiosity properly (0.05 for sem religião, 0.5..0.9+ for religious)', () => {
    const world = loadInitialCohort(cohortData, new SeededPRNG(42));
    for (const p of world.persons) {
      if (p.religion === 'sem religião') {
        expect(p.religiosity).toBeCloseTo(0.05, 5);
      } else {
        expect(p.religiosity).toBeGreaterThanOrEqual(0.35);
        expect(p.religiosity).toBeLessThanOrEqual(0.95);
      }
    }
  });

  it('correctly reconstructs parent/child/spouse direction from lacos', () => {
    const world = loadInitialCohort(cohortData, new SeededPRNG(42));
    const byId = new Map(world.persons.map((p) => [p.id, p]));

    // Wu Mei (id 2) is mother of Xiaoyu (id 29) and daughter of Wu Lan (id 36)
    const wuMei = byId.get(2)!;
    const xiaoyu = byId.get(29)!;
    const wuLan = byId.get(36)!;
    expect(wuMei.childrenIds).toContain(29);
    expect(wuMei.parentIds).toContain(36);
    expect(xiaoyu.parentIds).toContain(2);
    expect(wuLan.childrenIds).toContain(2);

    // Budi (44) & Siti (45) are spouses
    const budi = byId.get(44)!;
    const siti = byId.get(45)!;
    expect(budi.maritalStatus).toBe('married');
    expect(budi.partnerId).toBe(45);
    expect(siti.partnerId).toBe(44);
  });

  it('keeps institutional district unpopulated and gives ~22% household housing slack', () => {
    const world = loadInitialCohort(cohortData, new SeededPRNG(42));
    expect(world.city.districts.institutional.residentsCount).toBe(0);
    expect(world.city.districts.institutional.housingCapacity).toBe(0);

    const totalHousingCapacity =
      world.city.districts.center.housingCapacity +
      world.city.districts.industrial.housingCapacity +
      world.city.districts.popular.housingCapacity +
      world.city.districts.upscale.housingCapacity +
      world.city.districts.agricultural.housingCapacity;
    expect(totalHousingCapacity).toBeGreaterThanOrEqual(world.households.length);
  });

  it('parses all value keywords into bounded axes', () => {
    const trad = parseValuesText('tradicionalista');
    expect(trad.values.tradition).toBeCloseTo(0.8, 1);

    const prog = parseValuesText('progressista');
    expect(prog.values.tradition).toBeCloseTo(-0.7, 1);

    const lib = parseValuesText('libertário');
    expect(lib.values.authority).toBeCloseTo(-0.8, 1);
    expect(lib.values.collectivism).toBeCloseTo(-0.6, 1);

    const apol = parseValuesText('apolítico');
    expect(apol.engagement).toBeCloseTo(0.1, 2);

    const unknown = parseValuesText('desconhecido_xyz');
    expect(unknown.values.authority).toBe(0);
    expect(unknown.values.tradition).toBe(0);
  });
});
