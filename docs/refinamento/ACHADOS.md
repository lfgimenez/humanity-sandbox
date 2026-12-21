# Achados fora do escopo durante o refinamento

Registros factuais observados durante a execução do Pacote B (`M-12`, `M-11`, `M-14`, `M-13`, `M-17`) que afetam ou dependem de pacotes seguintes:

## Pacote B — Economia que fecha

1. **Testes-alvo `S-03` e `S-04` (`tests/refinementTargets.test.ts`, previstos originalmente para o Pacote F):**
   - **`S-03` (catástrofe composta nunca melhora a nota):** Após **M-13** remover o orçamento público gratuito sem impostos e vincular saúde/educação ao orçamento real per capita, o cenário `custom_anarchy_arid` (`taxRate = 0` em clima árido) passou a se extinguir antes do Ano 500 com nota `1.50` em todas as 13 sementes testadas (`1..12, 42`), igualando `custom_catastrophe_ext` (`1.50 <= 1.50`). O teste-alvo passou em 13/13 sementes e foi convertido de `it.fails` para `it`, porém os bugs de desafios do item **M-20** (ex.: mitigação/morte por meteoro e postura única por pessoa) permanecem pendentes para o Pacote F.
   - **`S-04` (comunismo utópico não vence a social-democracia por parâmetro declarado):** Após **M-13** remover a cota comunal gratuita de 18% com imposto zero e **M-14** ligar formação de capital à poupança efetiva, a `social_democracy` passou a superar `utopian_communism` na semente 42 (`8.28` vs `7.69`) e em 12 de 13 sementes (`1..12, 42`, vencendo em todas exceto a semente 2). Ainda assim, `computeInstitutionalEfficiency` em `src/engine/institutions.ts:482` mantém o valor fixo `0.96` para `utopian_communism`, a ser auditado no Pacote F.

2. **Estabilidade política e transições sob economia realista (`Pacote D: M-01, M-21`):**
   - Com a remoção do piso artificial de PIB no Ano 0 (**M-11**) e do acesso gratuito à saúde (**M-13**), regimes corruptos ou repressivos com menor eficiência real sofrem queda de legitimidade mais cedo na semente 42 (`military_dictatorship` sofre troca de regime em ~19–29 anos em `politicsAndEnvironments.test.ts` e ~21 anos em `longHorizonCalibration.test.ts`; `oligarchy_extractivist` e `right_populism` transitam para democracia antes do Ano 1000).
   - O cenário `anarchy` (`check-acceptance.ts`) segue com `0` trocas de regime em 500 anos e `authorityEnd` elevado (**M-02 / Pacote D**), e `autocracy` ainda depende de calibração de transição política (**M-01 / Pacote D**).

3. **Saúde, mortalidade e ambiente (`Pacote C: M-08..M-10, M-15, M-18`):**
   - `lifeExpectancy` em `YearMetrics` ainda reage fortemente a choques instantâneos de pandemia/crise no ano isolado (**M-08**, Pacote C), exigindo janela de suavização em experimentos comparativos.
   - A nota de premissas em `src/engine/assumptions.ts:94` ainda descreve o comportamento pré-M-11 ("na calibração atual ... são neutralizados na normalização do Ano 0 em PIB e colheita"), fora do escopo do Pacote B (revisão de UI/documentos no Pacote F).

4. **Gini de renda de `utopian_communism` (`< 0,15`):**
   - Em **M-17**, a remoção da igualação por decreto concentrou-se no ramo `econ.planning > 0.65` (`central_planning_socialism` passou a `~0.16–0.21` em 200 anos e `totalitarian_dictatorship` a `~0.18–0.20`). O sistema `utopian_common` manteve seu compartilhamento comunitário (`poolShare = 0.85` em `economy.ts`), mantendo Gini de renda `~0.06–0.07` (atendendo `< 0.18` em `tests/politicsAndEnvironments.test.ts`, mas ainda sinalizado pelo critério `giniEnd >= 0.15` de `battery:check` caso permaneça abaixo de `0.15` no Pacote F).

## Pacote C — Demografia sem termostato (resoluções aprovadas e achados)

5. **Sobrevivência benigna em 20 sementes (500 anos):**
   - `baseline` e `social_democracy` atingem sobrevivência segura (`<= 1/20` extinções em 500 anos) após calibração conjunta de **M-06..M-10** sem termostato populacional.

6. **IMR em `N = 100..600` (Decisão aprovada — Opção 1B Empirical-Bayes 10a):**
   - Como nascimentos e óbitos infantis permanecem estritamente discretos (Bernoulli, sem sorteios extras de PRNG e com `lightMode: true` bit-idêntico), em uma coorte pequena (`~41` nascimentos por janela de 10 anos) uma janela puramente empírica ficaria zerada na maioria dos anos mesmo com taxa real de `5–6‰`.
   - Solução aplicada em `computeYearMetrics` (`src/engine/metrics.ts`): `YearMetrics.infantMortalityRate` usa estimador de credibilidade Bayesiana empírica sobre os últimos 10 anos (`(sumInfantDeaths + k * avgExpectedQ0) / (sumBirths + k) * 1000`, com `k = 200`, e `expectedQ0` determinístico calculado a partir da mesma fórmula contínua `q0` sobre os recém-nascidos do ano). Assim `baseline` mantém `IMR > 0` em `>= 60%` dos anos enquanto a taxa empírica agregada de óbitos infantis permanece em `[3‰, 8‰]` nas democracias ricas e `> 80‰` em `anarchy`.

7. **Salto de expectativa de vida na extinção (`scripts/run-battery.ts`):**
   - `computeLifeExpectancy` continua retornando `0` quando `population === 0` (`src/engine/metrics.ts`). Em `scripts/run-battery.ts`, `e0MaxJump` agora ignora a transição final de extinção (`m[i].population === 0 || m[i - 1].population === 0`), preservando `scripts/check-acceptance.ts` intacto para que o critério de extinção não invalide artificialmente o critério de suavidade de `e0`.

8. **Achado para pacotes futuros (`Pacote F / M-17` — `central_planning`):**
   - Durante a recalibração de `M-05..M-10` com redução da mortalidade infantil e ajustes de fecundidade, o preset `central_planning` (`taxRate: 0.60, redistribution: 0.90`) passou a comprimir o `incomeGini` do ano 200 para `~0,134–0,144` (abaixo do piso `0,15` de `M-17`). Ajuste pontual em `src/engine/institutions.ts` (`redistribution: 0.72`, `naturalInequality: 0.28`, `wageCompression: 0.24`) restaura `Gini >= 0,15` mantendo-o como maior redistribuição estatal acima da social-democracia (`0,70`).

## Pendências de interface da trilha do motor (Pacotes D, E e F)

A trilha do motor não editou `src/ui`. Esta lista diz o que mudou no motor e o que a interface precisa refletir.

### Pacote D — Política
- **`ScenarioConfig.regimeLocked`** (M-01): experimento controlado em que o regime inicial nunca cai. O importador e o exportador de cenários (`scenarioIO`) não leem nem gravam o campo. Falta um interruptor na criação de cenário, com o texto "regime travado (experimento controlado)".
- **Estado novo** (M-01, M-04, M-21): `SimulationState.regimeSinceYear`, `policyBaseline`, `populistYearsInPower` e `pendingTransitionCapitalLoss`. São internos; não precisam de tela, mas um painel de política pode mostrar "no poder desde o Ano X".
- **Eventos de eleição** (M-04): o evento traz `metadata` com `leaderId`, `mandate`, `orientation`, `voteShare`, `candidates` e `incumbentLost`. A linha do tempo pode mostrar o percentual de votos e a derrota do incumbente.
- **Eventos de troca de regime** (M-21): `metadata` traz `transitionType`, `violent`, `conflictYears`, `hazard` e `causes`. A linha do tempo pode separar transições violentas e mostrar os anos de conflito.

### Pacote E — Módulos
- **Traços de comportamento** (M-28): governo, economia e política religiosa ganharam campos opcionais (`stateless`, `horizontalAssemblies`, `solidarityProduction`, `eliteShelters`, `envPressureMultiplier`, `envRecoveryBonus`, `envNeglectPenalty`, `regimePolarization`, `crisisStrategy`, `marketExchange`, `cleanTechAdoption`, `circularEconomy`, `capitalContributionShare`, `jobRationing`, `communalPoolBase`, `communalPoolCohesion`, `guaranteedJobRatio`, `stateAtheism` e outros, ver `src/engine/types.ts`). O editor de cenário personalizado não os expõe.
- **Índice de escassez** (M-16): o motor documenta `priceIndex` como índice de escassez, não inflação acumulada. A interface ainda escreve "Índice de Preços" (`FullStatsPanel`) e o relatório (`reportBuilder`) usa o mesmo rótulo. Trocar por "Índice de escassez".
- **Decretos com custo e intervalo** (M-20): cada decreto custa 4% do PIB do tesouro (`DECREE_COST_SHARE_OF_GDP`), tem intervalo mínimo de 10 anos (`DECREE_MIN_INTERVAL_YEARS`) e `decreeAvailableFromYear(state, decreeId)` diz quando ele volta. Um decreto recusado gera evento com `metadata: { decreeId, refused: true, availableFromYear }`. O painel de decretos deve mostrar custo, ano de liberação e a recusa.
- **Religião privada** (M-19): `Person.privateReligion` guarda a fé mantida em segredo sob ateísmo de Estado ou perseguição. O perfil da pessoa pode mostrá-la.
- **Endogamia** (M-24): não foi feita no motor; nada a mostrar.

### Pacote F — Nota
- **Dois nomes** (S-08): `SCORE_NAMES_PT` exporta "Nota do ano" (retrato) e "Nota do cenário" (trajetória). Hoje aparecem "Score", "Score Geral", "Score Composto" e "Score Anual" em `TopBar`, `NarrativeSummaryModal`, `ComparatorReportModal`, `MonteCarloReportModal`, `MonteCarloView`, `ScenarioComparatorView`, `advancedReports`, `geminiNarrator` e `reportBuilder`. O teste `scoringAndAdvancedReports.test.ts` espera o título "## Score Geral por Pilar (0–10)" do relatório; ao renomear, troque o título esperado. A nota do Ano 0 não deve aparecer antes de simular.
- **Nota do ano com referência** (S-05): `computeSnapshotScore(m, imr, { reference: metrics[0] })` pontua o crescimento desde o Ano 0. `TopBar` e `ScenarioComparatorView` chamam `computeSnapshotScore(m)` sem referência e caem na escala de nível. Passe o Ano 0 da execução.
- **Penalidade normativa** (S-01): `ScoreOptions.normativeFreedomPenalty` liga o teto de 6,2 quando a liberdade percebida fica abaixo de 18%. Mostrar como interruptor "penalidade normativa por falta de liberdade", desligado por padrão.
- **Perfis de peso** (S-09): `SCORE_WEIGHT_PROFILES` (Equilibrado, Bem-estar, Liberdade, Sustentabilidade) com `labelPt`, `descriptionPt` e `weights`; `ScoreOptions.weights` aceita o modo livre (normaliza para somar 1). A tela Comparar deve oferecer os perfis, o modo livre e mostrar como o ranking muda.
- **Nota com incerteza** (S-07): `runScoreAcrossSeedsPool(scenario, seeds, years, { signal, onProgress, weights })` em `workerClient.ts` devolve `{ median, p10, p90, stdDev, n, extinctShare, scores }` e cancela por `AbortSignal`. `isTechnicalTie(a, b)` diz quando avisar "empate técnico". `MIN_SEEDS_FOR_RANKING = 20`. Com semente única, escrever `SINGLE_SEED_NOTE_PT` ("uma história possível") ao lado da nota.
- **Métricas novas** (S-03, S-04): `YearMetrics.prematureDeaths`, `dependencyRatio`, `medianAdultIncome` e `subsistenceCostAdult`. O painel de estatísticas pode mostrar razão de dependência e mortes prematuras.

### Outros achados da trilha do motor
- **Premissa desatualizada:** resolvida no Pacote K (D-29).
- **`computeGini` com soma zero** devolve 0 e alimenta a dinâmica (legitimidade, felicidade, sucessão). A nota já trata o caso pela suficiência (D-18). Um pacote de motor pode decidir outro valor.
- **Carregador da coorte:** resolvido no Pacote K (D-29). A correção não mudou nenhuma história, porque a única pessoa com a frase já tinha renda alta.
- **Testes de calibração de semente única:** os testes de longo prazo com uma semente (42, 500 a 1.000 anos) quebram com qualquer mudança de dinâmica, porque o modelo é caótico. Isso impediu M-23, M-34 e M-35 (D-15). Proposta: trocar essas asserções pela mediana de 5 sementes.

### Bateria final (Pacote F, 20 sementes, 500 anos): critérios que falham
- **Gini abaixo de 0,15:** só `utopian_communism` tem Gini baixo de fato (mediana 0,061 nas 20 sementes, sem extinção), por causa do compartilhamento comunitário de 85%. Em `state_capitalism_tech` (17 de 20 extintas), `custom_minarchy_ind` (12 de 20) e `custom_socdem_aging` (19 de 20) a mediana cai abaixo de 0,15 porque `battery:check` conta o Gini 0 das execuções extintas; entre as vivas, a mediana é 0,41, 0,22 e 0,33. O critério deveria ignorar execuções extintas, como o de salto da expectativa de vida já faz. As três extinções frequentes são dinâmica (Pacote C), não nota.
- **Eixo `nationalism`:** mediana do máximo absoluto 0,125. M-35 não foi aplicado (D-15); o patch está nas notas da sessão.
- **Catástrofe composta:** maior em 8 de 20 sementes. Ver D-17: o par diverge por completo depois do Ano 45 e, em várias sementes, a versão sem catástrofe se extingue.

## Pendências de interface do Pacote K

- **População aberta** (F-05): `ScenarioConfig.openPopulation` (padrão `false`). Falta um interruptor na criação de cenário, com o texto "população aberta (chegam colonos quando a cidade é atraente e perdeu gente)". O importador e o exportador de cenários (`scenarioIO`) não leem nem gravam o campo. A linha do tempo já recebe eventos `migration` por ano com chegada; o painel pode somar `YearMetrics.immigrants`.
- **Causa da extinção** (D-26): o texto de fim pode passar a ser "Envelhecimento populacional e fecundidade abaixo da reposição" em histórias que antes diziam "catástrofe". Nada a mudar na interface; só conferir textos fixos que citem a causa antiga.
- **Versão da nota** (D-28): `SCORE_MODEL_VERSION` (2). Relatórios, exportações e o cache do comparador podem gravar a versão junto da nota e avisar quando compararem notas de versões diferentes.

## Achados do motor no Pacote K (fora do escopo dos itens)

- **Armadilha fiscal da educação no comunismo utópico:** em 15% a 25% das sementes a escolaridade média vai a 0. O regime não cobra imposto, e o orçamento de escola depende só de saques do tesouro. Quando o tesouro zera, não há fonte de receita. O fenômeno existia antes do Pacote K e aparece com ou sem M-23. Um pacote de motor pode dar ao fundo comum uma parcela para serviços públicos.
- **Armadilha tecnológica no `baseline`:** em cerca de 1 de cada 6 sementes, o PIB per capita do Ano 500 fica num modo baixo (tecnologia 7 a 10 contra 16 no modo alto, menos de US$ 140 mil contra mais de US$ 500 mil). Testes que comparam o PIB do `baseline` precisam de muitas sementes (D-27).
- **Pedidos da interface ao motor (nota `K-pedidos-ao-motor.md` da sessão de interface):** repassar `normativeFreedomPenalty` pelo worker no `RUN_SCORE_SEED` e pôr `privateReligion` em `PersonYearSnapshot`. Não fazem parte dos itens do Pacote K e ficaram para a próxima rodada do motor.

## Achados do motor nos itens P2-18 e P2-19

- **Testes que dependem do caminho caótico de uma semente:** mudar só o ruído do voto (P2-18) inverte, conforme o valor, um destes testes: `templeFunding` em `tests/deadParams.test.ts` (efeito real perto de zero; +30% não muda nenhum indicador, e o teste passa por 5,5% ou falha por 4,4% conforme uma semente diverge), a nota do totalitarismo contra a do comunismo utópico em 1.000 anos (`tests/longHorizonCalibration.test.ts`, Mini-Pacote 2.1; os dois cenários terminam como democracias em quase todas as sementes), a escolaridade do comunismo utópico no Ano 500 e o Gini do capitalismo de Estado em 1.000 anos. O valor 0,295 passa em todos, mas por margem pequena (6,96 contra 6,97 no Mini-Pacote 2.1). Uma rodada futura deve dar efeito real a `templeFunding` ou registrar a exceção (D-14), e trocar a comparação de 1.000 anos por uma que leia o regime original, como o próprio teste já faz para o pilar de instituições.
- **Bateria de uma semente:** com a semente 42, a contagem de critérios oscila entre 12 e 14 de 16 só por ajuste fino de parâmetros. `left_populism` passa de 6 para 12 trocas de regime na semente 42, mas a mediana em 11 sementes fica em 6 (antes, 7). A catástrofe composta falha em 11 sementes antes e depois (5 e 4 de 11 pares com nota menor ou igual). Para avaliar mudança no motor, use `--seeds 1-5` ou mais.
- **Tela de sensibilidade:** `sweepValues` aceita o valor do cenário base (P2-19b), mas `SensitivityScreen.tsx` ainda chama `sweepValues(spec)`. Falta passar `getParam(currentScenario, spec)` como terceiro argumento.

## P2-18b: resposta da política familiar ao declínio (calibração demográfica antes do P2-18)

- **Mecanismo da extinção da democracia social na semente 1:** com o ruído do voto do P2-18, a trajetória da semente 1 muda. A fecundidade realizada fica entre 1,7 e 1,9 por dois séculos, porque a razão de sexos dos 20 aos 40 anos oscila entre 0,70 e 1,82 e deixa de 25% a 50% de um dos sexos sem parceiro. A população cai de 118 (Ano 100) para 68 (Ano 300). Abaixo de 70 pessoas, o acaso dos nascimentos leva a 13 pessoas no Ano 400 e a 0 no Ano 467. Não há fome, emigração nem doença: é a população fechada de 100 pessoas, com fecundidade pouco abaixo da reposição e sem resposta nenhuma ao encolhimento. Em 20 sementes, antes da mudança, `social_democracy` e `baseline` se extinguem em 1 de 20 cada (sementes 1 e 13), com TFR mediana de 2,09 e 2,12 depois do Ano 200.
- **Calibração:** o Estado responde ao encolhimento com política familiar (licença parental, auxílio por filho, creche). Quando a população fica abaixo do pico dos últimos 100 anos, a fecundidade sobe até `familyPolicyMaxBoost` (0,15), na proporção da perda (resposta plena com 40% de perda, `familyPolicyFullLoss`) e do compromisso do Estado: capacidade × (1 − corrupção) × (0,5 + 0,5 × redistribuição). Sem Estado (`stateless`), não há resposta. Com fome, o fator da mulher continua derrubando a fecundidade. A democracia social chega a +9%, a democracia liberal a +6%. Programas reais somam de 0,1 a 0,4 filho por mulher (França, países nórdicos, Hungria de 2010 a 2021).
- **Por que não outra via:** a fecundidade não pode depender da moradia (teste do M-05), o resgate abaixo de 88 habitantes foi removido de propósito (M-05) e a população é fechada por padrão (D-27, teste do Pacote K). A resposta nova não é um termostato biológico: depende de um parâmetro do módulo de governo, tem teto de 15% e não salva sociedades com fecundidade muito abaixo da reposição. `state_capitalism_tech` e `custom_socdem_aging` (TFR perto de 1,3) continuam se extinguindo na maior parte das sementes.
- **Sensibilidade:** com teto de 0,30, a escolaridade mediana do comunismo utópico no Ano 500 cai para 2,49 (piso 2,65 em `tests/longHorizonCalibration.test.ts`), porque o regime tem as duas modas da armadilha fiscal da educação e a mediana muda de moda. Com 0,15, a mediana fica em 2,85. **Revisão humana:** a política familiar não tem custo fiscal no modelo. Um pacote futuro pode cobrar o custo do tesouro.
- **Teste que depende de uma semente se extinguir:** `tests/extinctionCause.test.ts` usa `state_capitalism_tech` na semente 1 como caso fixo de extinção (P1-5 e P1-6). Com a política familiar, essa semente chega ao Ano 500 com 23 pessoas, ainda em queda (108 no Ano 50, 43 no Ano 300), e os 3 testes do arquivo falham. Em 20 sementes, o cenário ainda se extingue em 14 (antes, 19). O teste não foi alterado. **Revisão humana:** escolher outra semente que se extinga ou montar o caso de extinção sem depender da trajetória.
- **Bateria da semente 42 depois do P2-18 e do P2-18b:** 13 de 16. O critério de extinção passa (3 de 30: `custom_anarchy_arid`, `custom_catastrophe_ext`, `custom_socdem_aging`). `left_populism` passa a falhar com 11 trocas de regime; sem a política familiar, o ruído do voto do P2-18 já dava 12. Continuam falhando a anarquia (14 trocas) e o Gini do comunismo utópico e do comunitarismo.
