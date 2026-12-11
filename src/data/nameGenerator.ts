import type { SeededPRNG } from '../engine/prng';
import type { Sex } from '../engine/types';

interface CulturalNamePool {
  male: string[];
  female: string[];
  surnames: string[];
}

const NAME_POOLS: Record<string, CulturalNamePool> = {
  india: {
    male: ['Aarav', 'Vivaan', 'Aditya', 'Rohan', 'Arjun', 'Kabir', 'Vikram', 'Suresh', 'Dev', 'Ishaan'],
    female: ['Ananya', 'Diya', 'Priya', 'Kavya', 'Lakshmi', 'Meera', 'Sita', 'Sunita', 'Deepa', 'Neha'],
    surnames: ['Sharma', 'Verma', 'Yadav', 'Reddy', 'Meena', 'Iyer', 'Mishra', 'Thakur', 'Singh', 'Patel'],
  },
  china: {
    male: ['Wei', 'Hao', 'Jun', 'Lei', 'Tao', 'Peng', 'Hui', 'Bin', 'Ming', 'Jian'],
    female: ['Mei', 'Na', 'Fang', 'Xiaoyu', 'Lan', 'Ying', 'Jing', 'Xia', 'Lian', 'Xue'],
    surnames: ['Li', 'Wang', 'Zhang', 'Liu', 'Chen', 'Yang', 'Zhao', 'Huang', 'Wu', 'Zhou'],
  },
  east_asia: {
    male: ['Haruto', 'Ren', 'Ji-ho', 'Min-jun', 'Minh', 'Hùng', 'Wei-ting', 'Kaito', 'Sora', 'Dae-hyun'],
    female: ['Yuki', 'Aoi', 'Min-seo', 'Ji-yeon', 'Lan', 'Linh', 'Hana', 'Sakura', 'Mei-ling', 'Soo-jin'],
    surnames: ['Tanaka', 'Sato', 'Kim', 'Park', 'Nguyễn', 'Trần', 'Tsai', 'Suzuki', 'Lee', 'Takahashi'],
  },
  mena_muslim: {
    male: ['Ahmed', 'Mohammed', 'Bilal', 'Ibrahim', 'Yusuf', 'Khalid', 'Reza', 'Tariq', 'Omar', 'Rahim'],
    female: ['Fatima', 'Ayesha', 'Zainab', 'Mariam', 'Zahra', 'Elif', 'Khadija', 'Nasrin', 'Siti', 'Amina'],
    surnames: ['Hassan', 'Khan', 'Ahmed', 'Al-Harbi', 'Ahmadi', 'Yılmaz', 'Uddin', 'Santoso', 'Ansari', 'Osman'],
  },
  africa: {
    male: ['Chidi', 'Abebe', 'Baraka', 'Moussa', 'Thabo', 'Joseph', 'Pierre', 'Kwame', 'Samuel', 'Tunde'],
    female: ['Amina', 'Esther', 'Njeri', 'Hawa', 'Fatuma', 'Grace', 'Rosa', 'Aisha', 'Zuri', 'Nia'],
    surnames: ['Okafor', 'Bekele', 'Mushi', 'Kamau', 'Diallo', 'Ndiaye', 'Dlamini', 'Ssemakula', 'Macamo', 'Tchoumi'],
  },
  latin_america: {
    male: ['Joaquim', 'Mateo', 'Diego', 'Carlos', 'Lucas', 'Gabriel', 'Santiago', 'Rafael', 'Thiago', 'Luis'],
    female: ['Sofía', 'Camila', 'Valentina', 'Lucía', 'Maria', 'Helena', 'Isabela', 'Mariana', 'Elena', 'Ana'],
    surnames: ['Pereira', 'Souza', 'Hernández', 'Ramírez', 'Rossi', 'Quispe', 'Fuentes', 'Rodríguez', 'Silva', 'Mendoza'],
  },
  europe_north_america: {
    male: ['William', 'Hugo', 'Marco', 'Dmitri', 'Lars', 'Tyler', 'Jamal', 'Oliver', 'Liam', 'Thomas'],
    female: ['Emma', 'Olivia', 'Katarzyna', 'Elena', 'Anna', 'Margaret', 'Clara', 'Sophie', 'Julia', 'Maya'],
    surnames: ['Becker', 'Carter', 'Laurent', 'Hartley', 'Bianchi', 'Nowak', 'Volkov', 'Lindqvist', 'Collins', 'Brooks'],
  },
  oceania: {
    male: ['Kila', 'Tane', 'Mako', 'Rongo', 'Ari', 'Noah', 'Liam'],
    female: ['Kila', 'Moana', 'Lani', 'Aroha', 'Tala', 'Sina', 'Maeva'],
    surnames: ['Kaupa', 'Mori', 'Waim', 'Koro', 'Tui'],
  },
};

function selectPoolKey(country: string, region: string, religion: string): string {
  const c = country.toLowerCase();
  const r = region.toLowerCase();
  if (c.includes('índia') || c.includes('nepal')) return 'india';
  if (c.includes('china')) return 'china';
  if (c.includes('japão') || c.includes('coreia') || c.includes('vietnã') || c.includes('taiwan')) {
    return 'east_asia';
  }
  if (
    c.includes('paquistão') ||
    c.includes('bangladesh') ||
    c.includes('indonésia') ||
    c.includes('irã') ||
    c.includes('turquia') ||
    c.includes('arábia') ||
    c.includes('iraque') ||
    c.includes('afeganistão') ||
    c.includes('egito') ||
    c.includes('marrocos') ||
    religion === 'islamismo'
  ) {
    return 'mena_muslim';
  }
  if (r.includes('áfrica')) return 'africa';
  if (r.includes('américa latina')) return 'latin_america';
  if (r.includes('oceania')) return 'oceania';
  return 'europe_north_america';
}

export interface ParentNameInfo {
  fullName: string;
  country: string;
  region: string;
  religion: string;
}

function isSurnameFirstPool(poolKey: string): boolean {
  return poolKey === 'china' || poolKey === 'east_asia';
}

function ensureDistinctGivenName(
  candidateFirst: string,
  surname: string,
  poolList: string[]
): string {
  const normSurname = surname.trim().toLowerCase();
  if (candidateFirst.trim().toLowerCase() !== normSurname) return candidateFirst;
  const idx = poolList.indexOf(candidateFirst);
  for (let offset = 1; offset < poolList.length; offset++) {
    const alt = poolList[(Math.max(0, idx) + offset) % poolList.length]!;
    if (alt.trim().toLowerCase() !== normSurname) return alt;
  }
  return candidateFirst;
}

export function generateCulturalName(
  prng: SeededPRNG,
  sex: Sex,
  country: string,
  region: string,
  religion: string,
  parents: Array<string | ParentNameInfo>
): { fullName: string; firstName: string } {
  const poolKey = selectPoolKey(country, region, religion);
  const pool = NAME_POOLS[poolKey] ?? NAME_POOLS.europe_north_america!;
  const givenList = sex === 'M' ? pool.male : pool.female;
  let firstName = prng.pick(givenList);

  let surname = '';
  if (parents.length > 0) {
    const chosenParent = prng.pick(parents);
    const chosenParentName = typeof chosenParent === 'string' ? chosenParent : chosenParent.fullName;
    const parentPoolKey =
      typeof chosenParent === 'string'
        ? poolKey
        : selectPoolKey(chosenParent.country, chosenParent.region, chosenParent.religion);
    const parts = chosenParentName.trim().split(/\s+/);
    if (parts.length >= 2) {
      surname = isSurnameFirstPool(parentPoolKey) ? parts[0]! : parts[parts.length - 1]!;
      firstName = ensureDistinctGivenName(firstName, surname, givenList);
      return isSurnameFirstPool(poolKey)
        ? { fullName: `${surname} ${firstName}`, firstName }
        : { fullName: `${firstName} ${surname}`, firstName };
    }
  }

  surname = prng.pick(pool.surnames);
  firstName = ensureDistinctGivenName(firstName, surname, givenList);
  if (isSurnameFirstPool(poolKey)) {
    return { fullName: `${surname} ${firstName}`, firstName };
  }
  return { fullName: `${firstName} ${surname}`, firstName };
}
