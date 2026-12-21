# Validação e critique no Chrome (21/12/2026)

Produto: `https://humanity-sandbox.web.app/`, `main` em `0278931`. Navegador: Chrome com a extensão Claude in Chrome, janela de 1920×911.

Cada cenário tem um código, o passo e o resultado esperado. A coluna "Resultado" é preenchida na execução: **ok**, **falha** ou **observação**.

## 1. Cenários de teste

### A. Carga e endereço
| Código | Passo | Esperado |
|---|---|---|
| A1 | Abrir a raiz do site | Vai para `#/simular?cenario=baseline&semente=42&anos=100`, Ano 0, sem erro no console |
| A2 | Abrir link com `cenario=social_democracy&semente=7&anos=200` | Cenário, semente e horizonte certos |
| A3 | Abrir link com cenário inexistente, semente em texto e horizonte negativo | Volta para valores válidos, sem tela branca |
| A4 | Ir de Simular para Comparar e Novo experimento e usar o Voltar do navegador | Volta para a tela anterior |
| A5 | Recarregar a página no meio de uma simulação | Reabre o mesmo cenário no Ano 0, sem erro |

### B. Simulação
| Código | Passo | Esperado |
|---|---|---|
| B1 | Reproduzir em 1×, pausar, trocar para 5× e 20× até o fim | Velocidade muda, pausa funciona, "Horizonte atingido" no fim |
| B2 | Arrastar a linha do tempo para o Ano 50 | Indicadores, mapa e crônica mostram o Ano 50 |
| B3 | Rodar a mesma semente duas vezes | Mesmos números no Ano 100 (determinismo) |
| B4 | Trocar a semente | História diferente |
| B5 | Horizonte de 500 anos em 20× | Termina sem travar a página |
| B6 | Atalho de teclado (espaço) e menu "Mais controles" | Atalho reproduz e pausa; menu abre e fecha |

### C. Palco
| Código | Passo | Esperado |
|---|---|---|
| C1 | Abrir Cidade, Fluxos, Séculos, Gráficos e Economia | Cada visão desenha conteúdo, sem erro |
| C2 | Cidade: alternar Distritos, Vista 3D e Mapa | As três desenham |
| C3 | Trocar a lente pelas 7 opções | Cores e legenda mudam juntas |
| C4 | Clicar num habitante | Abre a ficha da pessoa |
| C5 | Abrir o Guia de símbolos | Abre e fecha com Esc |
| C6 | Gráficos: quatro categorias, marcos, janela, Expandir, Linear/Log | Cada controle muda o gráfico |
| C7 | Economia: conferir o selo "Contas fecham" e os totais | Entrada igual à saída |

### D. Painel de leitura
| Código | Passo | Esperado |
|---|---|---|
| D1 | Resumo depois de 100 anos | Pergunta, síntese, religião e último evento coerentes com os indicadores |
| D2 | Nota: decomposição e "Calcular a faixa em 20 sementes" | Faixa p10–p90 aparece; soma dos pesos 100% |
| D3 | Crônica: eventos por ano, filtros se houver | Ordem cronológica, votos nas eleições |
| D4 | Pessoas: lista, busca e ficha | Ficha com vida, família e eventos |
| D5 | "Por que isso aconteceu" | Explica a causa do último evento |

### E. Intervir
| Código | Passo | Esperado |
|---|---|---|
| E1 | Abrir Intervir e listar desafios e decretos | Cada item tem custo e efeito descritos |
| E2 | Aplicar um decreto no meio da simulação | Aparece na crônica, com custo e ano de liberação |
| E3 | Aplicar um desafio (catástrofe) | Indicadores reagem; evento na crônica |

### F. Relatórios
| Código | Passo | Esperado |
|---|---|---|
| F1 | Relatório da simulação depois de 100 anos | Abre, com síntese, pilares, tabelas e marcos; exportação funciona |
| F2 | Relatório do ranking em Comparar | Abre com mediana e faixa por cenário |
| F3 | Relatório de dois cenários lado a lado | Abre com a comparação por pilar |
| F4 | Relatório com a narração Gemini desligada | Texto de modelo, sem pedir chave à força |

### G. Comparar
| Código | Passo | Esperado |
|---|---|---|
| G1 | Ranking de 8 cenários com 20 sementes | Termina, com empate técnico e "depende da semente" |
| G2 | Trocar o perfil de peso (Bem-estar, Liberdade, Sustentabilidade, Livre) | Ordem e notas mudam; no Livre os pesos são editáveis |
| G3 | Cancelar uma rodada no meio | Para e mantém a tela usável |
| G4 | Clicar no nome de um cenário | Mostra as faixas ao longo do tempo |
| G5 | Dois cenários lado a lado | Rodam e mostram a diferença |
| G6 | Sensibilidade | Roda e mostra o efeito de cada parâmetro |
| G7 | Validação | Roda e mostra o que passa e o que falha |

### H. Novo experimento
| Código | Passo | Esperado |
|---|---|---|
| H1 | Escolher outra pergunta | Governo, economia, religião e ambiente mudam juntos |
| H2 | Mover um controle deslizante | O cartão "Rode" mostra que o modelo foi alterado |
| H3 | Abrir "Mais ajustes" e "Ver os 22 modelos prontos" | Abrem e fecham |
| H4 | Simular 100 anos a partir do experimento | Vai para Simular com o experimento |
| H5 | Rodar 20 sementes e comparar | Vai para Comparar com o experimento |
| H6 | Importar ou exportar | Exporta um arquivo; importar arquivo inválido mostra erro claro |

### I. Preferências e tema
| Código | Passo | Esperado |
|---|---|---|
| I1 | Alternar tema | Todas as telas trocam sem cor quebrada |
| I2 | Abrir Preferências | Abre e fecha; opções têm efeito |

### J. Bordas do modelo
| Código | Passo | Esperado |
|---|---|---|
| J1 | Cenário que tende a se extinguir (`custom_socdem_aging`, 500 anos) | Extinção com ano e causa; tela segura com população zero |
| J2 | Anarquia (sem Estado) | Formação de Estado aparece na crônica quando ocorre |
| J3 | Autocracia ou teocracia | Repressão e fé clandestina aparecem |

### K. Tamanhos de tela
| Código | Passo | Esperado |
|---|---|---|
| K1 | 375 px | Sem rolagem horizontal; transporte visível |
| K2 | 768 px | Layout de tablet sem sobreposição |

### L. Acessibilidade básica
| Código | Passo | Esperado |
|---|---|---|
| L1 | Navegar por Tab desde o topo | Foco visível, ordem lógica |
| L2 | Botões só com ícone | Têm nome acessível |

## 2. Resultados

Resumo: 39 cenários executados. 24 ok, 12 com falha e 3 com observação. 13 ficaram sem teste nesta rodada (lista no fim da seção).

| Código | Resultado | O que aconteceu |
|---|---|---|
| A1 | ok | Abre em `baseline`, semente 42, 100 anos, Ano 0. Sem erro do app no console. |
| A2 | ok | `social_democracy`, semente 7, 200 anos abre certo. |
| A3 | observação | Ao abrir a página com valores inválidos, volta para `baseline` 42/100 e corrige o endereço. Com o app já aberto, o endereço inválido é ignorado e fica errado na barra. |
| A4 | falha | Com uma simulação feita, colar o link de outro cenário não faz nada: o endereço volta ao cenário antigo, sem aviso. Só recarregando a página o link vale. |
| A5 | ok | Recarregar reabre o mesmo cenário no Ano 0. |
| B1 | ok | 1×, pausa, 5× e 20× funcionam. 100 anos em 20× levam de 6 a 7 s. |
| B2 | ok | Clicar no Ano 50 atualiza indicadores, mapa, resumo e último evento ("Revendo o passado"). |
| B3 | ok | A semente 42 deu os mesmos números no Chrome e no navegador embutido (189 hab., 64,3 mil, Gini 0,44, nota 7,6), com ou sem pausas. |
| B4 | ok | Semente 7 conta outra história. |
| B5 | ok | `state_capitalism_tech`, 500 anos, chegou à extinção no Ano 384 em 21 s, sem travar. |
| B6 | observação | Espaço pausa e retoma. Com o foco num botão de velocidade, o espaço aperta o botão em vez de pausar. |
| C1 | ok | As cinco visões desenham. |
| C2 | falha | Distritos e Vista 3D ok. No Mapa, o seletor "Sem mapa de calor / Balões" cobre o nome "Zona Agrícola". |
| C3 | ok | As sete lentes trocam cores e legenda juntas. |
| C4 | ok | Clicar num habitante abre a ficha. Problemas de texto na ficha estão na seção 3. |
| C7 | ok | Economia mostra "Contas fecham" e valores abreviados. |
| D1 | ok | Resumo coerente com os indicadores no ano escolhido. |
| D2 | falha | A faixa de 20 sementes roda (mediana 7,5; faixa 6,8 a 7,6). A decomposição não fecha: 0,6 × 7,70 + 0,4 × 7,32 − 0,11 = 7,44, e a nota mostrada é 7,6. |
| D3 | ok | Crônica em ordem, com votos, candidatos e "o governo da vez perdeu". |
| D5 | falha | "Por que isso aconteceu" repete a definição da categoria ("Crise: um choque derruba produção…") em vez da causa. Na extinção, diz só "a população chegou a zero". |
| E1 | ok | Oito decretos com custo (4% do PIB) e intervalo de 10 anos. |
| E2 | falha | O decreto aprovado no Ano 30 entra no relatório, mas não aparece na Crônica nem na linha do tempo. No horizonte, o painel ainda deixa aprovar decretos que não têm mais efeito, e o aviso cita a tela "Configurar", que não existe mais. |
| E3 | ok | "Conflito interno" injetado no Ano 35 aparece na Crônica. |
| F1 | falha | O relatório da simulação abre cortado: o card tem 2.694 px numa janela de 911 px, o topo fica 891 px acima da tela e não há rolagem. Título, nota, síntese, "Copiar" e "Baixar" ficam inacessíveis com mouse. Esc fecha. |
| F2 | falha | Não existe relatório do ranking. Em Comparar, o botão "Relatório" do cabeçalho abre o relatório da simulação. |
| F3 | falha | O relatório comparativo abre com o mesmo corte (topo 277 px acima da tela). O conteúdo está certo. |
| F4 | ok | Sem chave, usa o texto de modelo e oferece "Inserir chave". |
| G1 | ok | Ranking de 8 cenários e 20 sementes em 17 s, com empate técnico e "depende da semente". |
| G2 | observação | Trocar o perfil não muda a tabela. Um aviso pede para rodar de novo (17 s), embora mudar pesos só reponderasse pilares já calculados. |
| G4 | falha | O detalhe do cenário abre cortado (topo 264 px acima). Ele roda outras sementes (`semente + i × 7919`) e mostra mediana 6,43 para a Teocracia, enquanto a tabela, que diz "sementes 1 a 20", mostra 5,62. |
| G5 | falha | Com o Baseline puro, a semente 42 repete a tela Simular (189 hab., US$ 64.344). Com "Cenário Atual" com decreto e conflito, dá 214 hab. e US$ 53.467, contra 156 hab. e US$ 66.266 em Simular: as intervenções não são refeitas do mesmo jeito. |
| G6 | ok | Sensibilidade roda 5 valores × 10 sementes em 7 s. A crítica ao resultado está na seção 3. |
| G7 | falha | A Validação congela a página por mais de 45 s (o Chrome marcou a aba como sem resposta). Depois mostra 4 de 5 indicadores na faixa no Ano 0 (Gini 0,55 fora) e 5 de 5 no Ano 50. |
| H1 | ok | Escolher outra pergunta troca governo, economia, religião e ambiente. |
| H2 | ok | Mexer num controle muda o cartão para "Cenário próprio, 1 controle alterado". |
| H4 | ok | "Simular" pede confirmação antes de descartar a história atual e abre Simular no Ano 0. |
| J1 | falha | A tela com população zero fica estável, com o selo "Extinta no Ano 384". A causa mostrada é "catástrofe severa e colapso das condições ambientais e alimentares", com ambiente em 96%. O regime ainda muda no Ano 384 ("pacto ecológico") com 0 ou 1 habitante. |
| L1 | ok | Foco visível (contorno de 2 px), ordem lógica no cabeçalho. |
| L2 | ok | Nenhum botão sem nome acessível. A página não tem `h1`. |

Não testados nesta rodada: C5, C6, D4, G3, H3, H5, H6 (exige baixar arquivo), I1 e I2 no Chrome, J2, J3, K1 e K2. Tema e larguras de 375 e 768 px foram conferidos na rodada L, no navegador embutido.

Os dois erros no console ("A listener indicated an asynchronous response…") vêm da extensão do Chrome, não do app.

## 3. Critique

### P0. Impede o uso

1. **Modais altos cortados, sem rolagem.** Atinge o relatório da simulação, o relatório comparativo, o relatório Monte Carlo, o detalhe do ranking e os gráficos expandidos. Causa provável: em `src/ui/primitives/Modal.tsx`, a classe `sm:h-auto` convive com `sm:h-[92vh]` quando `tall` é verdadeiro, e a primeira vence. O card cresce até o tamanho do conteúdo dentro de um fundo fixo sem rolagem. Correção: com `tall`, não aplicar `sm:h-auto`; dar `overflow-y-auto` ao corpo do modal; como rede de segurança, `overflow-y-auto` no fundo.
2. **Validação trava a página.** A rodada de 5 sementes × 50 anos roda na thread principal. Deve usar o pool de workers, como o ranking e a sensibilidade.

### P1. Resultado errado ou contraditório

3. **O detalhe do ranking usa outras sementes.** A tabela diz "sementes 1 a 20", e o detalhe roda `semente + i × 7919`. As duas medianas aparecem lado a lado e não batem (5,62 e 6,43).
4. **A decomposição da nota não fecha.** A aba Nota sugere uma soma ponderada de estado final e trajetória menos descontos. A fórmula real combina pilares misturados no tempo por média geométrica. Quem confere a conta chega a 7,44, não 7,6. Mostrar a conta real, ou trocar por uma cascata de pilares que some até a nota.
5. **Causa de extinção errada.** O texto fala em colapso ambiental e alimentar com ambiente em 96%. A causa registrada no motor (K-5) é demográfica. O "Por que" deve ler a causa registrada.
6. **Instituições funcionam com população zero.** Troca de regime por "pacto ecológico" no ano da extinção. Congelar política e eleições abaixo de um mínimo de adultos.
7. **Decreto invisível na Crônica e na linha do tempo.** Só o relatório registra o decreto.
8. **"Cenário Atual" em Comparar não repete a simulação.** Com intervenções, a história muda. Ou a comparação refaz as intervenções no mesmo ano, ou o nome deixa claro que elas não entram.
9. **Link ignorado em silêncio.** Com uma história em andamento, colar um link não faz nada e o endereço volta. Mostrar o mesmo diálogo "Recomeçar do ano 0?" que a tela Novo experimento já usa.
10. **Trocar o perfil de peso exige rodar tudo de novo.** O ranking já tem as notas por pilar de cada semente. Reponderar é instantâneo.

### P2. Texto, formato e realismo

11. **Dinheiro fora do padrão.** "US$ 21.048/hab" (Séculos), "US$ 29.943" (ficha), "US$ 486.442" (decretos), "US$ 8.850" (Fluxos) e todas as tabelas dos relatórios. O padrão da faixa de indicadores é "21 mil".
12. **Relatório com nomes trocados.** "Ano final" e "Média trajetória" no relatório; "Estado final" e "Trajetória" na aba Nota. O regime aparece como "Democracia liberal (Direita)" com governo de centro-esquerda. "Cache em memória: 0 diários · 0 biografias" é texto de depuração. "Relatório Completo" aparece duas vezes no topo.
13. **Linhagens empatadas.** O 1º e o 2º têm "56 descendentes · US$ 10.841.613", e o 3º e o 4º também empatam. A lista não informa nada; ver a seção 4.
14. **Frases montadas sem revisão.** "Cristianismo e Islamismo e Hinduísmo e Budismo e Outras desapareceram". Depois da extinção: "a desigualdade caiu para 0,00" e "a renda foi para US$ 0".
15. **Ficha da pessoa.** Biografia de infância numa mulher de 54 anos ("cresce com creche, tablet e dois idiomas"). "−0,0" no eixo Coletivismo. "hinduísmo (31%)" sem dizer o que é o percentual.
16. **Comparar lado a lado.** Botão "Play" em inglês. "+1a", "+10a" e "+60a" são abreviações inventadas. Há dois botões "Relatório" na mesma tela.
17. **Séculos.** Título "(0 → 100A)". Marcas genéricas "Ano 13 · Evento". Resumo da década cortado no meio da palavra.
18. **Eleições pouco plausíveis.** Vitórias de 84% a 92% são frequentes numa democracia liberal. Vale calibrar a dispersão do voto.
19. **Sensibilidade de imposto monotônica.** Carga de 85% dá a melhor nota (8,11) e a pior é 0% (4,77). A renda por pessoa sobe com o imposto até 43%. Falta custo de incentivo. Os cinco valores testados também não incluem o valor do cenário base (25%).
20. **Nome do cenário próprio.** "Cenário próprio, 1 controle alterado" perde a base. Melhor: "Democracia Social, 1 controle alterado".
21. **Fim da linha do tempo.** Clicar no fim da trilha cai no Ano 99. Aumentar a área de clique do fim ou encaixar no último ano.
22. **Sem `h1`.** Leitores de tela não acham o título da página.

### O que está bom

- Determinismo: a mesma semente repete a história em navegadores diferentes, com pausas e com rebobinagem.
- Extinção não quebra a interface.
- Ranking, sensibilidade e faixa de 20 sementes são rápidos.
- Confirmação antes de descartar uma história.
- Nomes acessíveis em todos os botões e foco visível.

## 4. Enriquecimento dos relatórios

### Diagnóstico

Há três relatórios: o da simulação, o comparativo e o Monte Carlo. Os três descrevem bem o estado: tabelas do Ano 0 contra o ano final, pilares, religiões, faixas de renda, marcos a cada 25 anos e a lista de eventos. A síntese é uma lista de números em prosa. Falta o que um leitor quer saber:

- a resposta à pergunta do cenário;
- quanto esta história é típica;
- por que a nota é essa e quando ela mudou;
- quem ganhou e quem perdeu;
- o que mudaria o resultado.

O ranking, a tela mais útil para decidir, não tem relatório.

### Propostas, por ordem de valor

| # | Bloco novo | O que mostra | Dados já existentes? |
|---|---|---|---|
| R1 | Veredito no topo | Responde à pergunta do cenário com "sim", "não" ou "em parte", três evidências e o grau de confiança. Exemplo: "Sim. A renda cresceu 8 vezes e a felicidade 18 pontos sem troca de regime. Confiança alta: 20 de 20 sementes acima de 6,8." | Sim, com a faixa de 20 sementes |
| R2 | Onde esta semente cai | Percentil desta história entre as 20 sementes e distância da mediana do cenário e do Baseline. Exemplo: "Esta semente está no topo: 7,6, contra mediana 7,5." | Sim |
| R3 | Cascata da nota | Contribuição de cada pilar, em pontos ponderados, do Ano 0 ao fim, somando até a nota. Substitui a decomposição que hoje não fecha. | Sim |
| R4 | Pontos de virada | As três maiores subidas e quedas da nota do ano, com os eventos do período e o pilar que mais mexeu. Exemplo: "Anos 28 a 32: pandemia e duas crises; bem-estar −0,9." | Sim, nos retratos anuais |
| R5 | Quem ganhou e quem perdeu | Crescimento da renda por quinto da população, por distrito, por etnia, por religião e por sexo. Mobilidade: filhos de pobres que chegaram à renda média. | Em parte; mobilidade exige cruzar a linhagem |
| R6 | Custo humano | Mortes prematuras e mortes por causa (pandemia, fome, conflito, parto), anos de vida perdidos e órfãos. | Em parte (mortalidade por causa existe, M-08) |
| R7 | Política com medida | Alternância de poder, margem média, duração dos governos, vitórias esmagadoras, polarização. Decretos com efeito medido: mesma semente com e sem o decreto. | Sim; o contrafactual exige uma rodada extra |
| R8 | Riscos à frente | Tendência do ambiente e do solo, anos até o limite crítico mantida a tendência, fecundidade abaixo da reposição e razão de dependência como alerta de extinção. | Sim |
| R9 | O que mudaria esta história | Os dois controles que mais mexem na nota, tirados da Sensibilidade, com o efeito estimado. | Sim, com uma rodada de sensibilidade |
| R10 | Gráficos no relatório | Linha de cada pilar, pirâmide etária do Ano 0 contra o final, faixa de regimes com eventos. | Sim |
| R11 | Relatório do ranking | Por que o 1º vence, pilar por pilar; onde há empate técnico; se a ordem resiste aos quatro perfis de peso; as sementes extremas de cada cenário, com link para abrir. | Sim |
| R12 | Monte Carlo explicativo | O que separa as boas das más sementes (exemplo: "pandemia antes do Ano 30 tira 0,8 da nota"); causas de ruptura e de extinção; regime final por pilar. | Sim |
| R13 | Comparativo com divergência | Ano em que as trajetórias se separam, diferença por pilar ao longo do tempo e teste com 20 sementes para dizer se a vantagem é robusta. | Sim, com rodada extra |
| R14 | Formato e exportação | Sumário de cinco linhas no topo e seções recolhíveis. CSV dos dados anuais, PDF e link que reproduz a história com cenário, semente, horizonte e intervenções. | Sim |

### Correções que vêm antes

- Corrigir o corte dos modais (P0-1): sem isso, o topo do relatório, onde ficariam o veredito e o sumário, não aparece.
- Usar as mesmas sementes no detalhe e no ranking (P1-3).
- Trocar a lista de linhagens por R5: hoje ela repete números empatados.
- Tirar o texto de depuração e alinhar os nomes com a aba Nota.
- Usar o mesmo formato de dinheiro da interface também nas tabelas.

### Por onde começar

R1, R2, R3 e R4 usam só dados que o app já tem e mudam o relatório de "o que aconteceu" para "o que isso quer dizer". R11 é o segundo passo, porque o ranking é a tela de decisão. R6, R7 com contrafactual, R9 e R13 pedem rodadas extras e ficam para depois.
