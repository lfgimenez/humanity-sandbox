export interface ModelAssumption {
  id: string;
  topicPt: string;
  assumptionPt: string;
}

/**
 * Explicit modeling assumptions registered per Section 14 ("Suposições e aviso").
 * Exposed in the UI "Suposições" panel starting in Phase 2.
 */
export const MODEL_ASSUMPTIONS: readonly ModelAssumption[] = [
  {
    id: 'toy-model-disclaimer',
    topicPt: 'Natureza do modelo',
    assumptionPt:
      'Todos os parâmetros do motor são heurísticas ajustáveis para comparação contrafactual entre instituições e cenários, não previsões científicas ou demográficas reais.',
  },
  {
    id: 'households-as-unit',
    topicPt: 'Domicílios como unidade de moradia e migração',
    assumptionPt:
      'Casais, filhos menores e dependentes sob guarda residem juntos em um mesmo domicílio compartilhado. A capacidade habitacional dos distritos mede vagas de domicílio (não vagas individuais), e migrações movem a família inteira.',
  },
  {
    id: 'lacos-direction-and-repair',
    topicPt: 'Vínculos familiares da coorte inicial',
    assumptionPt:
      'A base inicial de 100 habitantes preserva relações explícitas de parentesco, amizade e comunidade, reparando o vínculo materno descrito entre Grace Kamau e Njeri Kamau.',
  },
  {
    id: 'orphan-guardianship',
    topicPt: 'Acolhimento de menores órfãos',
    assumptionPt:
      'Quando o último adulto de um domicílio morre deixando menores de 18 anos, o sistema realoca os órfãos para um parente adulto vivo ou para acolhimento comunitário/institucional.',
  },
  {
    id: 'role-tier-stratification',
    topicPt: 'Estratificação intra-setorial (roleTier) e dinâmica distributiva',
    assumptionPt:
      'Para evitar achatamento artificial do Gini de renda no Ano 1 dentro de um mesmo setor (ex.: empresário vs atendente em serviços), cada trabalhador recebe um multiplicador hierárquico roleTier calibrado no Ano 0 (Gini de renda inicial ~0,55 e de riqueza ~0,86 no cenário base) que evolui conforme escolaridade, laços sociais e o sistema econômico vigente (com maior compressão salarial em sistemas igualitários e maior dispersão em livre mercado).',
  },
  {
    id: 'mortality-calibration',
    topicPt: 'Calibração da expectativa de vida, leitos hospitalares e longevidade tecnológica',
    assumptionPt:
      'A saúde individual converge para um equilíbrio específico por idade, fragilidade, acesso médico, capacidade de leitos hospitalares, estresse, fome, moradia e poluição (evitando saturação artificial em 100). A curva base de Gompertz usa mortalityCalibrationMultiplier (0,64) para atingir e0 ≈ 72,0 anos no Ano 0 (chegando perto de 80 anos no Ano 100 do baseline), com redução gradual via tecnologia médica limitada por minTechMortalityFactor e penalidade severa quando há déficit crítico de leitos e infraestrutura.',
  },
  {
    id: 'tech-frontier-and-baumol',
    topicPt: 'Fronteira tecnológica, efeito Baumol e equilíbrio agrícola',
    assumptionPt:
      'O avanço tecnológico sofre rendimentos decrescentes perto da fronteira (techFrontierDamping), enquanto custos urbanos e consumo mínimo acompanham parcialmente a produtividade. Quando há déficit alimentar, preços agrícolas sobem e o mercado realoca mão de obra para suprir a demanda básica; economias de mercado mantêm desemprego friccional.',
  },
  {
    id: 'happiness-material-and-repression',
    topicPt: 'Padrão material e custo de repressão na felicidade',
    assumptionPt:
      'O bem-estar combina renda relativa no distrito com padrão material absoluto (log da renda), descontando atrito de escassez/burocracia em planejamento central alto e peso estrutural de repressão quando a coerção estatal é elevada.',
  },
  {
    id: 'fertility-calibration',
    topicPt: 'Calibração da fertilidade total e transição demográfica',
    assumptionPt:
      'Como apenas 1 casal está formalmente casado no JSON inicial (preservando as biografias originais), a TFR potencial do ano 0 usa a prevalência de união de referência enquanto casamentos se formam a partir do ano 1; fertilityCalibrationMultiplier calibra o baseline para TFR ≈ 2,3 no início, evoluindo organicamente na transição demográfica para ~1,6 filho por mulher no Ano 100 conforme crescem renda, escolaridade e longevidade.',
  },
  {
    id: 'endogenous-politics-and-elections',
    topicPt: 'Eleições periódicas, sucessão e transições de regime',
    assumptionPt:
      'Regimes com participação política >= 0,6 realizam eleições a cada 4 anos em que adultos votam conforme seus 5 eixos de valores, ajustando gradualmente impostos, redistribuição, saúde, educação e laicidade. Crises graves de legitimidade escolhem sucessores alinhados aos valores médios da população e podem desencadear transições de regime, acompanhadas pela distribuição de regimes finais no Monte Carlo.',
  },
  {
    id: 'environmental-feedback',
    topicPt: 'Pressão ambiental pelo PIB e fertilidade do solo',
    assumptionPt:
      'A escala do PIB/consumo, a produção industrial e a densidade populacional pressionam o índice ambiental (0–100), com mitigação assintótica por tecnologia limpa, afetando fertilidade do solo, saúde (especialmente no Distrito Industrial) e risco de secas.',
  },
  {
    id: 'mixed-ethnicity',
    topicPt: 'Herança étnica e pool genético das 100 linhagens',
    assumptionPt:
      'Quando os pais possuem etnias diferentes, o recém-nascido herda "mista", preservando rastreabilidade pelas 100 linhagens fundadoras tanto por descendência direta quanto pela fração genética hereditária (50% de cada genitor).',
  },
  {
    id: 'regimes-rulers-populism-and-monarchies',
    topicPt: 'Ditaduras, Monarquias, Comunismo Utópico, Esquerda↔Direita e Populismo',
    assumptionPt:
      'Os 18 regimes e 9 economias moldam tributação, repressão, liberdade civil e distribuição. Monarquias coroam um Rei/Rainha e seguem sucessão dinástica; Ditaduras bloqueiam eleições; o Comunismo Utópico opera sem repressão estatal com produtividade sensível ao coletivismo médio (efeito solidariedade/free-rider); e governantes populistas elevam legitimidade no curto prazo às custas de erosão institucional e polarização gradual.',
  },
  {
    id: 'city-environments',
    topicPt: 'Ambientes e contextos iniciais da cidade',
    assumptionPt:
      'O módulo de Ambiente ajusta condições iniciais (saúde ambiental, fertilidade do solo, tecnologia, capital, moradia, segurança) e multiplicadores regionais de seca, produção de alimentos e natalidade, mantendo a mesma coorte base para experimentos contrafactuais comparáveis.',
  },
  {
    id: 'overall-composite-score',
    topicPt: 'Score Geral (0,00–10,00) por 6 pilares ponderados',
    assumptionPt:
      'O Score Geral sintetiza 6 pilares normalizados (Bem-Estar & Saúde 25%, Prosperidade Econômica 20%, Equidade & Inclusão 18%, Instituições & Liberdade 15%, Sustentabilidade Ambiental 12%, Vitalidade Demográfica 10%), ponderando 60% do estado final + 40% da média histórica, menos penalidade por rupturas de regime (até −0,80). Na Vitalidade Demográfica, a fecundidade abaixo da reposição (< 2,1) sofre penalização assimétrica e perdas populacionais superiores a 25% no longo prazo aplicam redutor proporcional de até −2,00 pts no pilar. Trata-se de índice heurístico comparativo e não medida empírica absoluta.',
  },
  {
    id: 'society-challenges',
    topicPt: 'Desafios da Sociedade & Reação Comportamental dos Cidadãos',
    assumptionPt:
      'Desafios programáveis (Impacto de Meteoro, Apagão Tecnológico, Chuva de Dinheiro, Muro Urbano, Inverno Solar e Avanço Radical da Longevidade) possuem fase de alerta prévio e fase ativa. Cada habitante (>= 14 anos) reage conforme seus 5 eixos de valores, religiosidade, escolaridade, riqueza relativa e legitimidade do regime (Mobilizar, Abrigo Privado, Fé, Protestar ou Adaptar), combinando a aderência popular com a capacidade do modelo de governo para determinar o desfecho.',
  },
  {
    id: 'progressive-welfare-and-reserves',
    topicPt: 'Sustentabilidade fiscal, bem-estar progressivo e preços de equilíbrio',
    assumptionPt:
      'Transferências sociais e investimentos públicos em saúde e educação dependem da arrecadação e das reservas fiscais do governo, escalando em proporção progressiva sem criar moeda infinita. Os preços de bens e serviços reagem de forma elástica à oferta e demanda reais sem travamento artificial em piso fixo.',
  },
  {
    id: 'underground-religion-floor',
    topicPt: 'Persistência minoritária e religiosidade clandestina',
    assumptionPt:
      'Mesmo em regimes secularistas estritos, ateísmo de Estado ou planejamento centralizado coercitivo, uma pequena fração persistente da população preserva crenças religiosas ou práticas informais/clandestinas (~7% a ~8% em horizontes de longo prazo), evitando extinção artificial absoluta da religiosidade.',
  },
  {
    id: 'light-mode-monte-carlo',
    topicPt: 'Execução leve (lightMode) e paralelismo no Monte Carlo',
    assumptionPt:
      'Para lotes longos de Monte Carlo (ex.: dezenas de sementes por até 1.000 anos), stepYear e runSimulation oferecem lightMode: true, que omite snapshots anuais por pessoa e microeventos individuais, e poda pessoas falecidas apenas ao final do ano após herança, sucessão e métricas — mantendo métricas e scores determinísticos bit-a-bit idênticos ao modo completo enquanto múltiplos Web Workers descartáveis processam as sementes em paralelo.',
  },
] as const;
