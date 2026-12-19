# Relatório final do refinamento (contexto para o agente)

**Como usar este arquivo.** Ele serve só de contexto. O refinamento descrito em `docs/refinamento/REFINAMENTO-HUMANITY-SANDBOX.md` foi executado, validado, enviado ao GitHub e publicado. Não refaça nenhum pacote. Não rode testes, bateria ou build para validar o que está aqui: tudo isso já foi executado e os resultados estão abaixo. A partir daqui, trabalhe só no que o dono pedir. As pendências conhecidas estão na seção 6 e não são tarefa, a menos que ele peça.

## 1. Estado final

- **Data:** 19/12/2026.
- **Repositório:** `lfgimenez/humanity-sandbox`, branch `main`, commit `c635230`.
- **App publicado:** `https://humanity-sandbox.web.app/`, pelo workflow `firebase-hosting-merge.yml` (execução com sucesso no push de `c635230`).
- **Ponto de partida:** commit `9ef27df`. Entre ele e o `main` atual há 124 commits.
- **Branches enviados:** `refino/a-rede-de-seguranca`, `b-economia`, `c-demografia`, `d-politica`, `e-modulos`, `f-score`, `g-base-de-design`, `h-telas`, `i-acabamento`, `integracao` e `j-funcionalidades`. Todos estão contidos em `main`.
- **Quem fez:** os pacotes A, B, C e o começo do D foram feitos no Antigravity. O resto do D e os pacotes E a J foram feitos no Claude Code, em duas trilhas paralelas (motor e interface), unidas sem conflito.

## 2. Verificação executada no `main` unido

| Verificação | Resultado |
|---|---|
| `npm run typecheck` | passa |
| `npm run lint` (ESLint em `src/ui`) | passa |
| `npm test` | 39 arquivos, 264 testes, todos passam |
| `npm run build` | passa |
| `npm ci` com npm 10 (o do deploy) | passa |
| Bateria final: 30 cenários, 20 sementes, 500 anos | `battery/pos-pacote-f-20.csv` |
| `battery:check` sobre a bateria final | 13 de 16 critérios (linha de base: 0 de 16) |
| Deploy no Firebase Hosting | sucesso |

Conferido no navegador, no app local e no publicado:

- Tela Simular em 1440 px, tema escuro: abre no Ano 0, roda 100 anos em 20×, sem erro no console.
- Aba Nota: decomposição por pilar, estado final, trajetória e descontos.
- Tela Comparar: ranking de 8 cenários com 20 sementes rodou no pool de workers e mostrou mediana, faixa p10–p90, extinção, empate técnico e "depende da semente".
- 375 px, tema claro: sem rolagem horizontal, barra de tempo visível.
- Link com cenário e semente: `#/simular?cenario=social_democracy&semente=7&anos=100` abre o cenário e a semente certos.
- Site publicado: carrega a interface nova, sem erro no console, com os cabeçalhos `X-Content-Type-Options`, `Referrer-Policy` e `Strict-Transport-Security`.

A sessão de interface também guardou capturas em 1440, 1024 e 375 px, nos dois temas, em `docs/refinamento/capturas/`.

## 3. O que foi feito, por pacote

### A — Rede de segurança (`86ffc3b`)
Scripts da bateria, testes-alvo, linha de base, `ErrorBoundary` por região, validação da importação de cenário (limite de 2 MB), cache LRU no Comparador e alinhamento da especificação de cenários.

### B — Economia (`38d828b`)
- `M-12`: livro-razão anual com fechamento contábil.
- `M-11`: calibração única do Ano 0 e transição gradual entre regimes.
- `M-14`: função de produção Cobb-Douglas com um estoque de capital.
- `M-13`: gasto público sai do imposto arrecadado.
- `M-17`: planejamento central sem igualação por decreto.

### C — Demografia (`85db162`)
- `M-07`: estrutura familiar coerente na coorte inicial.
- `M-05`: sem termostato populacional; capacidade de suporte emergente.
- Extinção tratada, com ano e causa; interface segura com população zero.
- `M-06`: transição demográfica ligada a escolaridade, renda e sobrevivência infantil.
- `M-08`, `M-09`, `M-10`: mortalidade por faixa etária e por causa, medicina endógena, mortalidade infantil e materna.

### D — Política (`78b5c59`)
- `M-22`: substreams do PRNG por módulo; o Fork fica isolado.
- `M-02`: valores com reatância ao regime e ruído entre gerações.
- `M-01`: troca de regime por risco anual contínuo.
- `M-03`: formação de Estado a partir da anarquia.
- `M-04`: eleições com disputa e alternância.
- `M-21`: custo de transição e crise de sucessão.

### E — Módulos (`7201618`)
- `M-28`: comportamento por parâmetro do módulo, não por `id`.
- `M-15`: elasticidade do crescimento tecnológico documentada e travada em teste.
- `M-16`: o índice de preços virou índice de escassez (opção de menor escopo; sem inflação acumulada).
- `M-18`: ambiente como estoque com histerese.
- `M-19`: religião com perseguição real e fé clandestina.
- `M-20`: desafios e decretos com efeito persistente, custo e intervalo.
- `M-29`, `M-33` e o teste de parâmetros mortos (`tests/deadParams.test.ts`).

### F — Nota (`37be9e4`)
- `S-01`: cada variável conta em um pilar só; pilares combinados por média geométrica.
- `S-02`: estado final é a média dos últimos 20 anos.
- `S-03`: demografia pontua estabilidade e razão de dependência; mortes prematuras pesam no bem-estar.
- `S-04`: equidade multiplicada pela suficiência da renda mediana.
- `S-05`: prosperidade pontua o crescimento real desde o Ano 0.
- `S-06`: penalidade de 0,25 por troca de regime por século.
- `S-07`: `scoreAcrossSeeds` e `runScoreAcrossSeedsPool`, no worker, com cancelamento.
- `S-08`: dois nomes: "Nota do ano" e "Nota do cenário".
- `S-09`: quatro perfis de peso (Equilibrado, Bem-estar, Liberdade, Sustentabilidade).

### G — Base de design (`3af68d6`)
Tokens dos dois temas, IBM Plex Sans e Mono, paleta única de dados, primitivos (`Button`, `Tabs`, `Modal`, `Popover`, `Select`, `Card`, `Badge`), seletor de cenário único, cores hexadecimais fora dos componentes e regra de lint contra hexadecimal e `.toFixed(`.

### H — Telas (`de6a2d0`)
- H1: barra superior, faixa de indicadores e transporte fixo.
- H2: palco com uma barra, mapa de distritos como visão padrão ("Cidade"; o Diorama virou "Vista 3D") e painel de leitura com Resumo, Nota, Crônica e Pessoas.
- H3: tela "Novo experimento" no lugar do modal de configuração.
- H4: tela Comparar com "Ranking por sementes" e "Dois cenários lado a lado".
- H5: celular e tablet.

### I — Acabamento (`a4df7ca`)
- `D-13`: camada de acessibilidade do palco, atalhos desligados com modal aberto.
- `D-14`: `React.memo` na casca, redução de pontos nos gráficos.
- `D-15`: cabeçalhos de segurança em `firebase.json` e metadados do `index.html`.
- `D-16`: parte dos arquivos grandes dividida.

### J — Funcionalidades (`a931823`)
- `F-01`: ranking e aba Nota com mediana, p10, p90, extinção e empate técnico.
- `F-06`: perfis de peso ativos na tela Comparar.
- `S-08` e `S-05` na interface: nomes da nota e referência do Ano 0.
- `M-16` na interface: rótulo "Índice de escassez".
- `F-02`: "Por que isso aconteceu" usa as causas do evento de troca de regime.
- `F-08`: faixa de regime por período, com a forma de entrada.
- `F-09`: aviso de modelo de brinquedo junto da nota e nos relatórios.
- `F-10`: cenário, semente e horizonte no `location.hash`.
- `M-20` na interface: painel de decretos com custo, ano de liberação e recusa.

### Ajuste de build (`c635230`)
`vite-node` passou de 6.0 para 2.1, a mesma linha do `vitest` instalado. A versão 6 puxava um `vite` 8 que o `npm ci` do deploy não conseguia fechar no `package-lock.json`. Os scripts `battery` e `battery:check` continuam funcionando.

## 4. Decisões tomadas sem o dono

O dono pediu execução autônoma. Cada decisão tem motivo e alternativa nos arquivos abaixo.

- `docs/refinamento/DECISOES.md`: motor, itens D-1 a D-21.
- `docs/refinamento/DECISOES-INTERFACE.md`: interface, pacotes G a J.
- `docs/refinamento/ACHADOS.md`: achados fora de escopo e pendências entre trilhas.

As que mais mudam o comportamento:

- A nota mudou de fórmula (`S-01` a `S-06`). Notas antigas não são comparáveis com as novas.
- O teto de 6,2 por falta de liberdade virou a opção `normativeFreedomPenalty`, desligada por padrão.
- O tema da interface não é gravado em `localStorage`: um teste de auditoria do repositório proíbe. Fica só em memória.
- A `Content-Security-Policy` não está em `firebase.json`. Há uma proposta em `docs/refinamento/CSP-PROPOSTA.md`.
- Na tela Comparar, "depende da semente" mede p90 menos p10, com limite de 2,0.
- Só cenários prontos viajam no link. Cenário editado não entra no `location.hash`.

## 5. Critérios da bateria que não passam (conhecidos, com motivo)

Resultado: 13 de 16, com 20 sementes e 500 anos. Os três que falham:

1. **Gini de renda abaixo de 0,15.** Só `utopian_communism` tem Gini baixo de fato (mediana 0,061), pelo compartilhamento comunitário de 85%. Nos outros cenários apontados, o critério conta como Gini 0 as execuções extintas. O defeito é do critério em `scripts/check-acceptance.ts`.
2. **Eixo `nationalism`.** A mediana do máximo absoluto é 0,125, abaixo de 0,15. `M-35` não foi aplicado: o patch quebrava testes de calibração de longo prazo com semente única.
3. **Catástrofe composta.** Em 8 de 20 sementes a versão com catástrofe tem nota maior, porque a versão sem catástrofe se extingue mais tarde por outro caminho. O teste-alvo `S-03` continua como `it.fails`, com a asserção intacta. É o único `it.fails` de comportamento não resolvido.

## 6. Pendências conhecidas (não são tarefa sem pedido do dono)

**Motor**
- Não foram aplicados: `M-23`, `M-34` e `M-35` (implementados, mas quebravam testes antigos de calibração) e `M-24` a `M-27` e `M-30` a `M-32` (não tentados, pelo mesmo motivo). Ver D-15 em `DECISOES.md`. Os três patches não estão no repositório.
- Extinção alta em alguns cenários: `state_capitalism_tech` se extingue em 17 de 20 sementes, `custom_socdem_aging` em 19 de 20 e `custom_minarchy_ind` em 12 de 20. Pode ser excesso de calibração e merece uma leitura do dono.
- Os testes de longo prazo com semente única (42, 500 a 1.000 anos) quebram com qualquer mudança de dinâmica. A proposta é trocar por mediana de 5 sementes.
- `src/data/loader.ts`: a condição `bio.includes('saúde de primeira')` nunca casa, porque a biografia chega sem acentos. Corrigir recalibra todas as histórias.
- `src/engine/assumptions.ts`, item `city-environments`: o texto descreve a calibração antiga.

**Interface**
- `F-03`, `F-04`, `F-05` e `F-07` não foram feitos. O plano pedia confirmação do dono.
- Modo livre de pesos e o interruptor `normativeFreedomPenalty` não têm tela.
- `regimeLocked` não tem interruptor nem entra no importador de cenários.
- `questionPt` vive em `src/ui/copy/presetQuestions.ts`, não em `src/scenarios/presets.ts`.
- `D-16`: faltou dividir o desenho do mapa, `diorama/render.ts`, os pedaços do painel de gráficos e `PersonPanel`.
- Razão de dependência, mortes prematuras, percentual de votos e `privateReligion` existem no motor e não aparecem na interface.

**Sem validação**
- A `Content-Security-Policy` proposta não foi testada.
- A narração do Gemini não foi testada com chave ligada, e os identificadores de modelo em `geminiNarrator.ts` não foram conferidos.
- Não houve teste com leitor de tela nem com usuário.
- O confronto visual com o protótipo foi feito tela a tela em parte das capturas; as demais passaram só pela checagem de largura.
- Não há teste de renderização de componente: o projeto não tem `jsdom` nem `testing-library`.

## 7. Onde está cada coisa

| Assunto | Arquivo |
|---|---|
| Análise, redesign e plano | `docs/refinamento/REFINAMENTO-HUMANITY-SANDBOX.md` |
| Decisões do motor | `docs/refinamento/DECISOES.md` |
| Decisões da interface | `docs/refinamento/DECISOES-INTERFACE.md` |
| Achados e pendências | `docs/refinamento/ACHADOS.md` |
| Proposta de CSP | `docs/refinamento/CSP-PROPOSTA.md` |
| Baterias por pacote | `battery/linha-de-base.csv`, `pos-pacote-b.csv` a `pos-pacote-f-20.csv` |
| Capturas de tela | `docs/refinamento/capturas/` |
| Protótipo de referência | `docs/refinamento/design/prototipo/` |

## 8. Nota sobre o `AGENTS.md`

As regras 1 (esperar aprovação do plano), 12 (sem push e sem deploy) e 13 (parar em "Revisão humana") foram suspensas pelo dono para esta rodada. Elas continuam no arquivo e voltam a valer, a menos que o dono diga o contrário.
