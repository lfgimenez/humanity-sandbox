# Contexto para o agente (cole uma vez no início de cada conversa)

Você vai trabalhar no repositório `humanity-sandbox`: um simulador determinístico de sociedades, em TypeScript, React 18, Vite 6, Tailwind 4, Recharts e Vitest. O motor roda em um Web Worker.

Uma análise completa do projeto está em `docs/refinamento/REFINAMENTO-HUMANITY-SANDBOX.md`. Leia as seções 1, 5 e 10 antes de qualquer coisa. Cada tarefa cita um código (M-xx para o motor, S-xx para a nota, D-xx para design, F-xx para funcionalidade). O texto completo de cada código está nas seções 6 a 9 desse documento.

## Regras que valem para todos os pacotes

1. Antes de editar, escreva o plano do pacote: itens, arquivos e testes. Espere meu "ok".
2. Um item por commit. A mensagem começa com o código do item, por exemplo `M-12: livro-razão anual`.
3. Depois de cada item, rode `npm.cmd run typecheck` e `npm.cmd test`. Mostre a saída quando algo falhar.
4. Todo item de motor entra com um teste que falha antes da mudança e passa depois.
5. Não apague nem afrouxe teste para passar. Teste que fixa número exato de calibração vira faixa de aceite.
6. Não crie regra por `id` de regime, economia ou ambiente. Comportamento vem de parâmetro do módulo.
7. Sem `Math.random` e sem `Date` em `src/engine`. A mesma semente repete a mesma história.
8. Não mexa em arquivos fora do escopo do pacote. Se achar outro problema, anote em `docs/refinamento/ACHADOS.md` e siga.
9. Os números de linha do documento são do commit `9ef27df`. Procure pelo nome da função, não pela linha.
10. Quando um item disser "Revisão humana", pare e me mostre o que pedir.
11. Texto de interface em português do Brasil. Um termo por conceito, conforme D-12.
12. Não faça `git push` nem deploy. Eu faço.
13. Quatro achados vieram de leitura, sem execução: M-11 (salto de PIB na troca de regime), M-12 (salto de capital por herança sem herdeiro), M-14 (razão riqueza/renda de longo prazo) e M-22 (efeito do PRNG único sobre o Fork). Antes de corrigir cada um, escreva um teste que mostre o problema. Se o teste não mostrar, pare e me avise.

## Arquivos de apoio

- `scripts/run-battery.ts`: roda os 30 cenários sem interface e grava um CSV.
- `scripts/check-acceptance.ts`: confere os critérios de aceite sobre o CSV.
- `tests/refinementTargets.test.ts`: testes-alvo com `it.fails`. Quando um item corrigir o comportamento, troque `it.fails` por `it`.
- `docs/refinamento/design/tokens.css` e `chartPalette.ts`: base visual.
- `docs/refinamento/design/prototipo/*.html`: telas de referência do redesign. Abra no navegador.

## Formato da entrega de cada pacote

1. Lista de commits, um por item.
2. Saída de `npm.cmd run typecheck` e `npm.cmd test`.
3. Em pacotes de motor: saída de `npm.cmd run battery:check` e as dez maiores mudanças de nota contra a linha de base.
4. Em pacotes de interface: capturas em 1440 px, 1024 px e 375 px, nos temas claro e escuro.
5. O que não foi feito e o motivo.
