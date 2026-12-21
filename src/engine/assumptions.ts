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
      'A saúde individual converge para um equilíbrio específico por idade, fragilidade, acesso médico, capacidade de leitos hospitalares, estresse, fome, moradia e poluição (evitando saturação artificial em 100). A curva base usa mortalidade infantil (0–1 ano, com acesso a cuidados individuais/públicos e teto/piso fisiológicos), mortalidade de 1–4 e 5–14 anos, e curva de Gompertz a partir dos 15 anos calibrada por adultGompertzCoeff para atingir e0 ≈ 72 anos no Ano 0 do baseline, com redução gradual via tecnologia médica limitada por minTechMortalityFactor e penalidade severa quando há déficit crítico de leitos e infraestrutura.',
  },
  {
    id: 'tech-frontier-and-baumol',
    topicPt: 'Fronteira tecnológica, efeito Baumol e equilíbrio agrícola',
    assumptionPt:
      'A taxa base nominal de avanço tecnológico (0,5%–3,0%/ano) é modulada por rendimentos decrescentes perto da fronteira (techFrontierDamping), capital humano, massa crítica e atrito institucional — resultando na linha de base em crescimento observado de ~0,45%–0,57%/ano com Estado (e ~0,09%–0,16%/ano em anarquia). Custos urbanos e consumo mínimo acompanham parcialmente a produtividade.',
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
      'A fecundidade responde organicamente a renda, escolaridade, acesso a moradia, intervalo pós-parto (lastBirthYear) e sobrevivência infantil (média móvel de 10 anos), sem teto rígido artificial nem termostato de população-alvo. fertilityCalibrationMultiplier calibra o baseline inicial para TFR ≈ 2,3 filhos por mulher, evoluindo na transição demográfica conforme mudam escolaridade, saúde infantil e urbanização.',
  },
  {
    id: 'endogenous-politics-and-elections',
    topicPt: 'Eleições periódicas, sucessão e transições de regime',
    assumptionPt:
      'Os cidadãos carregam 5 eixos contínuos de valores: authority, tradition, collectivism, nationalism (−1 a +1) e pragmatism (0 a 1). Regimes com participação política >= 0,6 realizam eleições a cada 4 anos, atualmente com candidato único selecionado por proximidade (argmax) à média da população (sem alternância efetiva até M-04). Crises graves de legitimidade escolhem sucessores e podem desencadear transições de regime.',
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
    topicPt: 'Ambientes, densidade e calibração inicial da cidade',
    assumptionPt:
      'O módulo de Ambiente define as condições iniciais (saúde ambiental, fertilidade e teto do solo, tecnologia, capital, moradia, segurança) e os multiplicadores do bioma. Desde M-11, a produtividade e a colheita são calibradas uma vez, contra uma referência fixa (economia mista na cidade equilibrada). Por isso o multiplicador de alimento (0,90 no árido), a tecnologia inicial (1,55 na Metrópole Tecnológica) e o capital inicial (+45% no Polo Industrial) já valem no Ano 0: o PIB per capita e a colheita do Ano 0 mudam com o ambiente e com o sistema econômico. Não há teto populacional fixo: acima de 180 unidades de moradia, o custo de construir cresce com a densidade, e a tecnologia (verticalização) adia esse aumento.',
  },
  {
    id: 'overall-composite-score',
    topicPt: 'Nota do ano e Nota do cenário (0,00–10,00) por 6 pilares ponderados',
    assumptionPt:
      'A Nota do ano é o retrato de um ano. A Nota do cenário resume a trajetória. As duas combinam 6 pilares (Bem-Estar & Saúde 25%, Prosperidade Econômica 20%, Equidade & Inclusão 18%, Instituições & Liberdade 15%, Sustentabilidade Ambiental 12%, Vitalidade Demográfica 10%) por média geométrica ponderada, e cada variável conta em um pilar só: fome e estresse no bem-estar, desemprego na prosperidade, pobreza extrema na equidade, liberdade percebida nas instituições e expectativa de vida na demografia. A prosperidade pontua o crescimento real do PIB per capita desde o Ano 0 (de −0,5% a +2% ao ano). A equidade é multiplicada pela suficiência (renda mediana adulta sobre o custo de subsistência). A demografia pontua estabilidade e razão de dependência, não o tamanho da população. A Nota do cenário pondera 60% da média dos últimos 20 anos e 40% da média histórica, soma ao bem-estar as mortes prematuras por 1.000 habitantes-ano e desconta 0,25 ponto por troca de regime por século (até −0,80). O teto de 6,20 quando a liberdade fica abaixo de 18% é uma penalidade normativa opcional, desligada por padrão. Os pesos são juízo de valor: há perfis prontos (Equilibrado, Bem-estar, Liberdade, Sustentabilidade). Com uma semente só, a nota é uma história possível; para comparar cenários, use a mediana e a faixa p10–p90 de 20 sementes. Trata-se de índice heurístico comparativo e não medida empírica absoluta.',
  },
  {
    id: 'society-challenges',
    topicPt: 'Desafios da Sociedade & Reação Comportamental dos Cidadãos',
    assumptionPt:
      'Desafios programáveis (Impacto de Meteoro, Apagão Tecnológico, Chuva de Dinheiro, Muro Urbano, Inverno Solar e Avanço Radical da Longevidade) possuem fase de alerta prévio e fase ativa. Cada habitante (>= 14 anos) reage conforme seus 5 eixos de valores, religiosidade, escolaridade, riqueza relativa e legitimidade do regime (Mobilizar, Abrigo Privado, Fé, Protestar ou Adaptar). Observação da linha de base (pré-M-18/M-20): no Inverno Solar, a redução de soilFertility aplicada pelo desafio é sobrescrita no mesmo ano pela convergência ambiental.',
  },
  {
    id: 'progressive-welfare-and-reserves',
    topicPt: 'Sustentabilidade fiscal, escassez e limiar de subsistência vs pobreza',
    assumptionPt:
      'Transferências sociais e investimentos públicos em saúde e educação escalam sobre o orçamento efetivo. O índice de escassez (o modelo não tem moeda nem nível de preços acumulado) mede o custo relativo da subsistência: opera na faixa configurada [0,70; 4,00] (piso 0,98 em planejamento central) com reversão anual para 1,0 (0,6 × atual + 0,4 × alvo), permanecendo na faixa observada de 0,94 a 1,57. A linha de pobreza extrema usa <= US$ 785/ano (indexado pelo custo de vida), abaixo do custo base de subsistência adulta de US$ 900/ano (logo rendas entre US$ 785 e US$ 900 geram fome parcial mesmo na faixa moderada).',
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
