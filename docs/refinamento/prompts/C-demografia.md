# Pacote C — Demografia sem termostato

Cole depois de `00-CONTEXTO.md`. Detalhe completo na seção 10.5 de `docs/refinamento/REFINAMENTO-HUMANITY-SANDBOX.md`.

**Branch:** `refino/c-demografia`

## Objetivo

A população pode crescer, encolher e acabar.

## Antes de começar

Leia a seção 10.5 do documento e o texto completo de cada código citado abaixo. Escreva o plano (itens, arquivos, testes) e espere meu "ok".

## Tarefas

1. **M-07.** Estrutura familiar coerente na coorte inicial.
2. **M-05.** Remova o resgate de fecundidade abaixo de 88 habitantes (procure "artificial demographic rescue" em `src/engine/demography.ts`) e o teto populacional por multiplicador. Use capacidade de suporte pela oferta de alimento e moradia.
3. Trate a extinção: `civilizationEnded` com ano e causa. Garanta que a interface não quebra com população zero.
4. **M-06.** Fecundidade ligada a escolaridade, renda e mortalidade infantil.
5. **M-08, M-09, M-10.** Mortalidade por faixa etária e por causa, com medicina endógena. Remova `mortalityCalibrationMultiplier`.
6. Recalibre o Ano 0 do `baseline`: expectativa de vida perto de 72 anos e 2,3 filhos por mulher.
7. Reescreva como faixas os trechos demográficos de `tests/longHorizonCalibration.test.ts`.

## Aceite

- Os critérios "Pelo menos um cenário se extingue" e "Expectativa de vida não salta mais de 10 anos" passam em `battery:check`.
- Mortalidade infantil do `baseline` acima de zero em pelo menos 60% dos anos.
- `baseline` e `social_democracy` se extinguem em no máximo 1 de 20 sementes.
- `npm.cmd run typecheck` e `npm.cmd test` passam.

## Revisão humana

No fim, gere um CSV com a população a cada 25 anos dos 30 cenários, semente 42, e me mostre. Se cenários benignos se extinguirem por acaso, pare: eu decido sobre a população aberta (F-05).

## Entrega

Siga o "Formato da entrega" de `00-CONTEXTO.md`.
