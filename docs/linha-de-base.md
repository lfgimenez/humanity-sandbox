# Linha de base da bateria (Pacote A)

Gerado com:

```powershell
npm.cmd run battery -- --seeds 1-12,42 --years 500 --out battery/linha-de-base.csv
npm.cmd run battery:check -- battery/linha-de-base.csv
```

## Comparação com o CSV de referência

- Arquivo gerado: `battery/linha-de-base.csv` (391 linhas = cabeçalho + 390 execuções).
- Referência: `docs/refinamento/dados/bateria-13-sementes.csv` (391 linhas).
- Comparação coluna a coluna (34 colunas comparadas, ignorando `ms`): **0 divergências** (100% idêntico).

## Saída de `battery:check`

```text
Bateria: 390 execuções, 30 cenários, 13 sementes

FALHA  Pelo menos um cenário se extingue em parte das sementes
        0 de 390 execuções terminaram em extinção
FALHA  Regime instável troca de 3 a 10 vezes: autocracy
        mediana de 1 trocas
FALHA  Regime instável troca de 3 a 10 vezes: oligarchy_extractivist
        mediana de 1 trocas
FALHA  Regime instável troca de 3 a 10 vezes: anarchy
        mediana de 0 trocas
FALHA  Regime instável troca de 3 a 10 vezes: military_dictatorship
        mediana de 0 trocas
FALHA  Regime instável troca de 3 a 10 vezes: left_populism
        mediana de 0 trocas
FALHA  Regime instável troca de 3 a 10 vezes: right_populism
        mediana de 0 trocas
FALHA  Há troca de regime depois do Ano 50
        2 de 28 execuções com troca tiveram alguma depois do Ano 50
FALHA  PIB per capita do Ano 0 varia entre cenários
        1 valor(es) distinto(s) entre cenários na mesma semente
FALHA  Nenhum cenário termina com o ambiente no piso
        custom_tot_crony_arid, custom_theocracy_arid
FALHA  Expectativa de vida não salta mais de 10 anos de um ano para o outro
        30 cenários com salto mediano acima de 10 anos (baseline, social_democracy, free_market_minarchist, constitutional_monarchy, eco_democracy_arid, minarchy_libertarian, left_populism, right_populism, military_dictatorship, totalitarian_dictatorship, absolute_monarchy, autocracy, oligarchy_extractivist, theocracy, utopian_communism, central_planning_socialism, communitarianism, state_capitalism_tech, technocracy, anarchy, post_crisis_reconstruction, agrarian_commune, custom_anarchy_arid, custom_anarchy_fm_arid, custom_tot_crony_arid, custom_catastrophe_ext, custom_eco_balanced, custom_theocracy_arid, custom_minarchy_ind, custom_socdem_aging)
FALHA  Nenhum cenário termina com Gini de renda abaixo de 0,15
        totalitarian_dictatorship, utopian_communism, central_planning_socialism
FALHA  Anarquia não termina com authority acima de +0,8
        mediana de 0.996
FALHA  O eixo nationalism passa de 0,15 na mediana das execuções
        mediana do máximo absoluto: 0.038
FALHA  A catástrofe composta nunca tem nota maior que o mesmo cenário sem catástrofe
        maior em 7 de 13 sementes
FALHA  O primeiro lugar não é o comunismo utópico
        primeiro: utopian_communism (8.45)

0 de 16 critérios passam.
```
