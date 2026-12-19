# Pacote D — Política viva

Cole depois de `00-CONTEXTO.md`. Detalhe completo na seção 10.6 de `docs/refinamento/REFINAMENTO-HUMANITY-SANDBOX.md`.

**Branch:** `refino/d-politica`

## Objetivo

Regimes caem, a anarquia vira Estado e a eleição tem disputa.

## Antes de começar

Leia a seção 10.6 do documento e o texto completo de cada código citado abaixo. Escreva o plano (itens, arquivos, testes) e espere meu "ok".

## Tarefas

1. **M-22.** Substreams do PRNG por módulo (demografia, economia, política, eventos). Faça primeiro. Teste: mudar um sorteio de um módulo não altera a sequência dos outros.
2. **M-02.** Valores da população com reação contrária ao regime e ruído entre gerações.
3. **M-01.** Troca de regime por risco anual contínuo, função de legitimidade, repressão, fome e desigualdade. Remova o limiar fixo.
4. **M-03.** Formação de Estado a partir da anarquia.
5. **M-04.** Eleições com mais de um candidato e alternância.
6. **M-21.** Custo de transição e crise de sucessão.
7. Em `tests/refinementTargets.test.ts`, troque `it.fails` por `it` nos testes M-02 e M-01.

## Aceite

- Os critérios "Regime instável troca de 3 a 10 vezes", "Há troca de regime depois do Ano 50" e "Anarquia não termina com authority acima de +0,8" passam.
- Democracias estáveis trocam no máximo uma vez em 500 anos, na mediana de 20 sementes.
- O Fork com a mesma semente e sem intervenção reproduz a linha original.
- `npm.cmd run typecheck` e `npm.cmd test` passam.

## Revisão humana

No fim, me mostre a crônica de regime de três sementes da `autocracy` e da `anarchy`. Cada troca precisa citar a causa.

## Entrega

Siga o "Formato da entrega" de `00-CONTEXTO.md`.
