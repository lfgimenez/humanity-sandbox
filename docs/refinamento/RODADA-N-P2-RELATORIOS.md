# Rodada N: falhas P2 e enriquecimento dos relatórios

Este documento serve só de contexto para o Antigravity. O trabalho abaixo já foi testado e publicado. Não são necessários testes adicionais.

## Origem

A validação no Chrome (`docs/refinamento/VALIDACAO-CHROME.md`) listou 12 falhas P2 e 14 propostas de enriquecimento dos relatórios (R1 a R14). A rodada M (`RODADA-M-CORRECOES.md`) tratou as falhas P0 e P1. Esta rodada trata o resto.

## Estado ao final

- Testes: 64 arquivos e 401 testes passam, mais 2 testes novos depois dessa rodada completa.
- Typecheck e build passam.
- Bateria com a semente 42 e 500 anos: 13 de 16 critérios, igual ao código anterior. O valor de partida correto é 13, não 14 como dizia a rodada M.

## Falhas P2 de interface

- **P2-11** (`bf68c4a`): dinheiro fora dos relatórios usa o formato curto ("21 mil"). Vale para ficha da pessoa, decretos, Fluxos, mapa, comparação e painel Monte Carlo.
- **P2-12** (`2f63e79`, `75a5df4`, `c6cde17`): o relatório usa os mesmos nomes da aba Nota (Pilares, Descontos, Nota). O título virou "Relatório da simulação", com as abas "Relatório" e "Análise com IA". A linha de cache foi removida. A chave do Gemini tem um termo só em todas as telas. O relatório não mostra mais "−0,00".
- **P2-13** (`8585be3`): a lista de linhagens não repete números empatados. Mostra os 3 valores distintos maiores, com os nomes empatados juntos.
- **P2-14** (`4f245fc`): listas em português correto ("A, B e C"). Depois da extinção, o Resumo diz em que ano a população acabou.
- **P2-15** (`87e223a`): o eixo Coletivismo não mostra "−0,0". A religião aparece como "hinduísmo · religiosidade 31%". O diário mostra a idade da pessoa no ano.
- **P2-16** (`3af2db1`): "Play" virou "Reproduzir". Os botões viraram "+1 ano", "+10 anos" e "+60 anos". O botão do comparador virou "Relatório da comparação".
- **P2-17** (`0dde1da`): a visão Séculos diz "(Ano 0 a N)". As marcas usam o tipo do evento. O resumo da década corta na palavra. Variação menor que 2 p.p. fica em tom neutro.
- **P2-19** (`8035a46`, `8027370`, `914bb4e`): imposto acima de 50% reduz a produção, o investimento e o emprego formal. O efeito cresce com o quadrado do excesso e depende do peso do mercado e da liberdade civil. A varredura de Sensibilidade inclui o valor do cenário base.
- **P2-20** (`ea27fd6`): cenário editado se chama "<cenário base>, N controle(s) alterado(s)".
- **P2-21** (`af45be8`): clicar nos 2% finais da linha do tempo leva ao último ano.
- **P2-22** (`5461baf`, `914bb4e`): cada tela tem um h1.
- **C2** (`f0968f0`): os controles do mapa viraram uma barra acima do desenho e não cobrem mais os rótulos.
- **E2** (`f27c995`): com o horizonte atingido, os decretos ficam desativados e o motivo aparece. O diálogo se chama "Decretos e eventos".
- **D5** (`94a4860`): "Por que isso aconteceu" mostra os detalhes de eventos globais, como duração, queda da produção e mortalidade.

Efeito da mudança no imposto, com a mediana de 10 execuções do cenário base em 100 anos:

| Imposto | Nota antes | Nota depois | Renda por pessoa antes | Renda por pessoa depois |
|---|---|---|---|---|
| 43% | 7,78 | 7,75 | US$ 70.960 | US$ 65.236 |
| 64% | 7,97 | 7,95 | US$ 80.105 | US$ 50.267 |
| 85% | 8,11 | 7,50 | US$ 73.674 | US$ 25.360 |

A nota agora sobe até a faixa de 43% a 64% e cai depois.

## Relatório da simulação (R1 a R10, R14)

O relatório ganhou, nesta ordem:

1. Sumário de 5 linhas.
2. Veredito, que responde à pergunta do cenário com "Sim", "Não" ou "Em parte".
3. Posição da semente na faixa de 20 sementes.
4. Cascata da nota, que soma exatamente a nota.
5. Pontos de virada.
6. Gráficos: um por pilar, a pirâmide etária e a faixa de regimes.
7. Quem ganhou e quem perdeu.
8. Custo humano.
9. Política com números.
10. Riscos à frente.
11. "O que mudaria esta história", que só roda quando a pessoa clica no botão.

Todas as seções podem ser recolhidas. O relatório exporta os dados anuais em CSV, copia um link que reproduz a história e inclui os blocos novos no Markdown. A lógica fica em `src/ui/narrative/reportInsights.ts`, `reportPeople.ts` e `reportFormat.ts`, e os blocos visuais em `src/ui/components/report/`.

## Relatórios do ranking, do Monte Carlo e do comparativo (R11 a R14)

- **R11** (`2a073d7`, `e744638`): botão "Relatório do ranking". Ele explica o primeiro lugar pilar a pilar, mostra os empates técnicos e a posição de cada cenário nos 4 perfis de peso. Também mostra a melhor e a pior semente de cada cenário, com um link que abre essa história em Simular. O commit `e744638` corrige `App.tsx`: antes, um link que trocava rota e cenário ao mesmo tempo era ignorado.
- **R12** (`4e90318`): o Monte Carlo compara o terço de cima com o de baixo e mostra o efeito médio de cada tipo de evento na nota. Também lista as causas de ruptura e de extinção. Os números são correlação, não causa.
- **R13** (`9218fee`, `28c806b`): o comparativo mostra o ano em que as trajetórias se separam e a diferença por pilar ao longo do tempo. O botão "Testar em 20 sementes" diz se a vantagem é robusta.
- **R14**: os três relatórios têm sumário, seções recolhíveis, CSV e Markdown.

## O que ficou de fora e por quê

- **P2-18, eleições com placar realista.** Está pronto no ramo local `worktree-agent-a7ee8b444e6a92323`, sem merge. Com ele, o vencedor sai com mediana de 49% dos votos em vez de 62%. As eleições acima de 75% caem de 24,8% para 1,6%. Mas qualquer valor de ruído do voto muda histórias longas e quebrou algum teste de 500 anos. No melhor valor (0,295), a Democracia Social da semente 1 se extingue no ano 467, e `tests/demographyPacoteC.test.ts` exige as 5 sementes vivas no ano 500. Afrouxar o teste é proibido. Decisão humana: aceitar a extinção e rever o teste, ou calibrar a demografia antes.
- **`templeFunding` sem efeito real.** Ao variar o ruído do voto, `tests/deadParams.test.ts` passou a falhar por uma semente. Aumentar `templeFunding` em 30% não muda nenhum indicador. Decisão humana: dar efeito ao parâmetro ou registrar uma exceção.
- **R7, botão "Medir efeito" de um decreto.** Exige refazer os decretos dentro do worker, no motor.
- **P2-15, biografia por fase da vida.** O texto de infância vem do gerador de diário em `src/ui/narrative`. Só a idade foi acrescentada ao título.
- **C2, cartão de desafio.** Quando há desafio ativo, o cartão ainda pode cobrir o rótulo "Zona Agrícola".
- **R13, limiar de separação.** O ano em que as trajetórias se separam pode sair muito cedo, como o Ano 3 do cenário base contra o planejamento central. O limiar de 0,5 ponto por 10 anos merece revisão.
- **Pendentes da rodada M.** Em Comparar, reformas de política feitas à mão ainda não são repetidas. Um endereço inválido com o app aberto ainda não é corrigido (A3).
- **Observação nova.** Um modal aberto continua aberto quando a rota muda pelo endereço.

## Bateria

Com a semente 42 e 500 anos, 3 critérios falham:
- Nenhum cenário se extingue: 0 de 30 execuções.
- A anarquia troca de regime 18 vezes, e o limite é 10.
- `utopian_communism` e `communitarianism` terminam com Gini de renda abaixo de 0,15.

## Próximo passo sugerido

Decidir o P2-18 e o `templeFunding`. Depois, fazer o "Medir efeito" do R7 no motor e calibrar o limiar do R13.
