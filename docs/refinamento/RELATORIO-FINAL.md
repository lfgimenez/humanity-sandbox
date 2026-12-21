# Relatório final do refinamento (contexto para o agente)

**Como usar este arquivo.** Ele serve só de contexto. O refinamento descrito em `docs/refinamento/REFINAMENTO-HUMANITY-SANDBOX.md` foi executado em três rodadas, validado, enviado ao GitHub e publicado. Não refaça nenhum pacote. Não rode testes, bateria ou build para validar o que está aqui: tudo isso já foi executado e os resultados estão abaixo. A partir daqui, trabalhe só no que o dono pedir. As pendências conhecidas estão na seção 6 e não são tarefa, a menos que ele peça.

## 1. Estado final

- **Data:** 21/12/2026.
- **Repositório:** `lfgimenez/humanity-sandbox`, branch `main`. O último commit de código é `c0474f5`. Este relatório entrou depois, num commit só de documentação.
- **App publicado:** `https://humanity-sandbox.web.app/`, pelo workflow `firebase-hosting-merge.yml` (execução com sucesso no push de `c0474f5`).
- **Ponto de partida:** commit `9ef27df`. Entre ele e `c0474f5` há 165 commits.
- **Três rodadas:**
  1. Pacotes A a J (plano original). `main` em `c635230`.
  2. Pacote K: pendências da primeira rodada, em duas trilhas (motor e interface). `main` em `02a7320`.
  3. Pacote L: sete ajustes de design vistos no site publicado. `main` em `c0474f5`.
- **Branches enviados:** `refino/a-rede-de-seguranca`, `b-economia`, `c-demografia`, `d-politica`, `e-modulos`, `f-score`, `g-base-de-design`, `h-telas`, `i-acabamento`, `integracao`, `j-funcionalidades`, `k-motor-pendencias`, `k-interface-pendencias`, `k-integracao` e `l-ajustes-design`. Todos estão contidos em `main`.
- **Quem fez:** os pacotes A, B, C e o começo do D foram feitos no Antigravity. O resto foi feito no Claude Code, em duas trilhas paralelas (motor e interface). As uniões não tiveram conflito.

## 2. Verificação executada no `main` unido

| Verificação | Resultado |
|---|---|
| `npm run typecheck` | passa |
| `npm run lint` (ESLint em `src/ui`) | passa |
| `npm test` | 51 arquivos, 314 testes, todos passam |
| `npm run build` | passa |
| `npm ci` com npm 10 (o do deploy) | passa |
| Bateria final: 30 cenários, 20 sementes, 500 anos | `battery/pos-pacote-k-20.csv` |
| `battery:check` sobre a bateria final | 14 de 16 critérios (linha de base: 0 de 16; primeira rodada: 13 de 16) |
| Deploy no Firebase Hosting | sucesso em `02a7320` e em `c0474f5` |

Conferido no site publicado, depois do pacote L:

- Simular em 1440×900, tema escuro: roda 100 anos em 20× sem erro no console. A página não rola: `scrollHeight` igual a `innerHeight` (900).
- Aba Economia do palco: valores abreviados ("US$ 12,2 mi", "US$ 1,7 mi", "US$ 525 mil").
- Mapa de distritos: o mesmo passo entre pontos em todos os distritos, a partir do canto superior esquerdo.
- Botão "Relatório" com contorno e ponto de destaque quando há relatório novo.
- Comparar: abas com o mesmo recuo e pesos do perfil numa lista de seis linhas com barra.
- 375 px, tema claro: sem rolagem horizontal; as cinco abas do palco cabem; a legenda da lente mostra as quatro faixas; o eixo do tempo mostra 0, 50 e 100.
- Também conferidos na segunda rodada: aba Nota, Crônica, Gráficos, Novo experimento, ranking de 8 cenários com 20 sementes e tema claro em 1440 px.

As capturas estão em `docs/refinamento/capturas/`. O confronto tela a tela com o protótipo está em `docs/refinamento/CONFRONTO-PROTOTIPO.md`.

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
`vite-node` passou de 6.0 para 2.1, a mesma linha do `vitest` instalado. A versão 6 puxava um `vite` 8 que o `npm ci` do deploy não conseguia fechar no `package-lock.json`.

### K — Pendências da primeira rodada, motor (`refino/k-motor-pendencias`, decisões D-22 a D-33)
- K-1: o critério do Gini ignora as execuções extintas. O Gini do comunismo utópico (mediana 0,061) foi aceito como resultado do compartilhamento de 85% (D-30).
- K-2: os testes de longo prazo usam a mediana de 5 sementes em vez de uma semente só.
- `M-35` aplicado: eixo `nationalism`. O critério da bateria passou.
- `M-34` aplicado: curva verde (D-32).
- K-5: a extinção registra a causa. A causa da extinção alta é aritmética: população fechada com fecundidade entre 1,3 e 1,8.
- `F-05`: população aberta (migração), opcional e desligada por padrão (D-27).
- K-6: `SCORE_MODEL_VERSION = 2`, com aviso no `README.md` de que notas da versão 1 não são comparáveis.
- K-7: texto de `city-environments` em `assumptions.ts` e a condição de acento em `src/data/loader.ts` corrigidos.
- K-4: `S-03` investigado (D-31). Continua `it.fails`.
- K-3: `M-23`, `M-24` e `M-31` testados e não aplicados (D-33).

Extinção em 20 sementes, antes e depois:

| Cenário | Pacote F | Pacote K, população fechada | Pacote K, população aberta |
|---|---|---|---|
| `state_capitalism_tech` | 17 | 18 | 0 |
| `custom_socdem_aging` | 19 | 19 | 0 |
| `custom_minarchy_ind` | 12 | 7 | 0 |

Maiores mudanças de nota em relação ao pacote F: `custom_minarchy_ind` de 1,50 para 4,54; `oligarchy_extractivist` de 6,12 para 5,15; `custom_catastrophe_ext` de 4,58 para 5,37.

### K — Pendências da primeira rodada, interface (`refino/k-interface-pendencias`, seções K1 a K7 de `DECISOES-INTERFACE.md`)
- Confronto com o protótipo, tela a tela, com correções e 40 capturas `k-*` (`CONFRONTO-PROTOTIPO.md`).
- `F-03`: aba Economia no palco, com o livro-razão do ano e o selo "Contas fecham".
- `F-04`: aba Sensibilidade em Comparar.
- `F-07`: aba Validação (modo validação) em Comparar.
- Modo livre de pesos ("Livre") nos perfis da nota.
- Interruptor `regimeLocked` em Novo experimento, também no importador de cenários.
- Razão de dependência e mortes prematuras nos gráficos; percentual de votos na Crônica; botão de fé privada.
- `D-16`: `App.tsx` de 570 para 324 linhas, `FullStatsPanel` de 390 para 246, `PersonPanel` de 821 para 162, `CityMapCanvas` de 1.409 para 873, `IsometricDioramaView` de 823 para 738.
- Acessibilidade: correções e registro em `ACESSIBILIDADE.md`. Contraste: token `--color-control-border`.
- CSP: ligada só com `VITE_CSP=1` no build, testada no app local (`CSP-PROPOSTA.md`).

### L — Ajustes de design vistos no site publicado (`refino/l-ajustes-design`)
- L1 (`08ca517`): a partir de 1024 px a página tem a altura da janela; só o palco e o painel de leitura rolam.
- L2 (`434b73e`): `formatUsdShort` abrevia milhões e bilhões ("US$ 12,2 mi", "US$ 3,4 bi").
- L3 (`cb8efda`): mapa de distritos com passo fixo de 16 entre pontos, a partir do canto superior esquerdo, com a altura do título reservada.
- L4 (`3fae768`): abas do palco cabem em 375 px, sem barra de rolagem visível; a legenda da lente mostra as faixas no celular.
- L5 (`72bc12c`): com a trilha abaixo de 240 px, o eixo do tempo mostra 0, 50 e 100.
- L6 (`3192dc3`): "Relatório" sempre com contorno; relatório novo vira ponto de destaque.
- L7 (`93c96a8`): abas de Comparar com o mesmo recuo e a mesma distância; pesos do perfil em lista de seis linhas com barra.

## 4. Decisões tomadas sem o dono

O dono pediu execução autônoma. Cada decisão tem motivo e alternativa nos arquivos abaixo.

- `docs/refinamento/DECISOES.md`: motor, itens D-1 a D-33.
- `docs/refinamento/DECISOES-INTERFACE.md`: interface, pacotes G a K.
- `docs/refinamento/ACHADOS.md`: achados fora de escopo e pendências entre trilhas.

As que mais mudam o comportamento:

- A nota mudou de fórmula (`S-01` a `S-06`, `SCORE_MODEL_VERSION = 2`). Notas antigas não são comparáveis com as novas.
- O teto de 6,2 por falta de liberdade virou a opção `normativeFreedomPenalty`, desligada por padrão.
- A população aberta (`F-05`) existe, mas está desligada em todos os cenários. Ligada por padrão, nenhuma das 600 execuções se extingue e o critério "pelo menos uma extinção" falha.
- O tema da interface não é gravado em `localStorage`: um teste de auditoria do repositório proíbe. Fica só em memória.
- A `Content-Security-Policy` não está em `firebase.json`. Ela só entra no build com `VITE_CSP=1`.
- Na tela Comparar, "depende da semente" mede p90 menos p10, com limite de 2,0.
- Só cenários prontos viajam no link. Cenário editado não entra no `location.hash`.
- Na aba Nota, o botão de reproduzir continua preenchido, como no protótipo, ao lado de "Calcular a faixa em 20 sementes". É a única tela com dois botões preenchidos.

## 5. Critérios da bateria que não passam (conhecidos, com motivo)

Resultado: 14 de 16, com 20 sementes e 500 anos. Os dois que falham:

1. **Gini de renda abaixo de 0,15.** O critério pede que nenhum cenário fique abaixo de 0,15. `utopian_communism` fica (mediana 0,061) pelo compartilhamento comunitário de 85%. A falha foi aceita como resultado do modelo (D-30).
2. **Catástrofe composta.** Com catástrofe, a mediana é 5,37; sem, 4,12. A versão com catástrofe tem nota menor ou igual em só 7 de 20 sementes. Sem catástrofe, a anarquia árida cresce e colapsa entre os Anos 150 e 300; a catástrofe adia o colapso. O teste-alvo `S-03` continua `it.fails`, com a asserção intacta. D-31 traz dois caminhos possíveis e pede decisão do dono.

## 6. Pendências conhecidas (não são tarefa sem pedido do dono)

**Decisões do dono**
- Se algum cenário deve vir com população aberta (`F-05`) por padrão.
- Qual dos dois caminhos de D-31 seguir para `S-03`.

**Motor**
- `M-23`, `M-24` e `M-31`: implementados, quebram de 3 a 6 testes de calibração cada e ficaram fora do repositório (D-33).
- `M-25`, `M-26`, `M-27`, `M-30` e `M-32`: não tentados.
- O modelo `gemini-3.1-flash-lite`, uma das opções de `src/ui/narrative/geminiNarrator.ts`, sai do ar em 7 de maio de 2027. O padrão é `gemini-3.5-flash-lite`.

**Interface**
- O interruptor `normativeFreedomPenalty` não tem tela.
- `privateReligion` não entra no retrato anual do motor, então a interface não o mostra ao longo do tempo.
- O controle de população aberta (`F-05`) não tem tela.
- `useSimulation` não foi dividido.
- `questionPt` vive em `src/ui/copy/presetQuestions.ts`, não em `src/scenarios/presets.ts`.

**Sem validação**
- A narração do Gemini não foi testada com chave ligada, nem junto com a CSP.
- Não houve teste com leitor de tela real nem com usuário.
- O redimensionamento ao vivo da janela não foi testado: o navegador usado não dispara o evento. L3 e L5 foram conferidos com a página recarregada em cada largura.
- Não há teste de renderização de componente: o projeto não tem `jsdom` nem `testing-library`.

## 7. Onde está cada coisa

| Assunto | Arquivo |
|---|---|
| Análise, redesign e plano | `docs/refinamento/REFINAMENTO-HUMANITY-SANDBOX.md` |
| Decisões do motor | `docs/refinamento/DECISOES.md` |
| Decisões da interface | `docs/refinamento/DECISOES-INTERFACE.md` |
| Achados e pendências | `docs/refinamento/ACHADOS.md` |
| Confronto com o protótipo | `docs/refinamento/CONFRONTO-PROTOTIPO.md` |
| Acessibilidade | `docs/refinamento/ACESSIBILIDADE.md` |
| Proposta de CSP | `docs/refinamento/CSP-PROPOSTA.md` |
| Baterias por pacote | `battery/linha-de-base.csv`, `pos-pacote-b.csv` a `pos-pacote-k-20.csv` |
| Capturas de tela | `docs/refinamento/capturas/` |
| Protótipo de referência | `docs/refinamento/design/prototipo/` |

## 8. Nota sobre o `AGENTS.md`

As regras 1 (esperar aprovação do plano), 12 (sem push e sem deploy) e 13 (parar em "Revisão humana") foram suspensas pelo dono nas três rodadas. Elas continuam no arquivo e voltam a valer, a menos que o dono diga o contrário.
