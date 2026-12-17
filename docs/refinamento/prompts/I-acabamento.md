# Pacote I — Acessibilidade, desempenho e publicação

Cole depois de `00-CONTEXTO.md`. Detalhe completo na seção 10.11 de `docs/refinamento/REFINAMENTO-HUMANITY-SANDBOX.md`.

**Branch:** `refino/i-acabamento`

## Objetivo

Dividir os arquivos grandes e fechar acessibilidade, desempenho e publicação.

## Antes de começar

Leia a seção 10.11 do documento e o texto completo de cada código citado abaixo. Escreva o plano (itens, arquivos, testes) e espere meu "ok".

## Tarefas

1. **D-16.** Divida os arquivos grandes conforme a tabela da seção 8.3. Um arquivo por commit, sem mudar comportamento.
2. **D-13.** Camada de acessibilidade do palco em HTML sobre o canvas, `aria-live` da Crônica só ao pausar, atalhos desligados com modal aberto.
3. **D-14.** `React.memo` nos componentes de casca, dois contextos (tempo e dados), redução para 300 pontos nos gráficos, `devicePixelRatio` limitado a 2.
4. **D-15.** Cabeçalhos de segurança em `firebase.json`, texto do painel da chave Gemini, `index.html` com descrição, favicon, `theme-color` e Open Graph.

## Aceite

- Toda a tela Simular funciona só com teclado.
- Reprodução em 20× fluida com 2.000 habitantes.
- `npm.cmd run build` passa.
- `npm.cmd run typecheck` e `npm.cmd test` passam.

## Revisão humana

Não ative a `Content-Security-Policy` em produção. Me mostre a política proposta: eu testo em um canal de pré-visualização do Firebase, com a narração do Gemini ligada.

## Entrega

Siga o "Formato da entrega" de `00-CONTEXTO.md`.
