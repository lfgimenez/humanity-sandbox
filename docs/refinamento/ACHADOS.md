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
