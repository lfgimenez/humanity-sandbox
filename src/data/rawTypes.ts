export interface RawSocialTie {
  com: number;
  relacao: string;
}

export interface RawPerson {
  id: number;
  nome: string;
  primeiro_nome?: string;
  sexo: 'M' | 'F';
  idade: number;
  pais: string;
  regiao: string;
  area: 'urbana' | 'rural';
  religiao: string;
  etnia: string;
  renda: string;
  ocupacao: string;
  escolaridade: string;
  valores: string;
  bio: string;
  lacos: RawSocialTie[];
  patrimonio?: string;
}

export interface RawHumanityData {
  descricao?: string;
  personagens: RawPerson[];
}
