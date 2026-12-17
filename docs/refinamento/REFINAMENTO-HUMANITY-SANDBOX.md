# Refinamento do Sandbox da Humanidade: motor, score, design e funcionalidades

Documento de trabalho para aplicar no Antigravity. Base: commit `9ef27df` (Pacote #6) e o app publicado em `https://humanity-sandbox.web.app/`.

Este arquivo faz parte de um pacote com prompts, scripts, testes, tokens e protótipo. A lista está na seção 12. O redesign da interface está na seção 8.4 e o plano de desenvolvimento, na seção 10.

## 1. Veredito

O app é sólido como software e fraco como modelo. O determinismo, o worker, o Monte Carlo e a suíte de testes funcionam. Os resultados de 500 anos, porém, são decididos pelos presets e por remendos de calibração, e não por dinâmica emergente.

Os cinco problemas que mais distorcem os resultados:

1. **A política é estática.** Em 30 cenários de 500 anos houve 2 trocas de regime, ambas antes do Ano 10. A anarquia dura 500 anos com a população no máximo de autoritarismo.
2. **A população é controlada por termostato.** Um resgate de fecundidade abaixo de 88 habitantes e um teto fixo por volta de 2.500 definem o tamanho final.
3. **Vários parâmetros dos presets não têm efeito.** `productiveEfficiency`, `foodMultiplier`, tecnologia e capital iniciais do ambiente se cancelam na calibração do Ano 0.
4. **O dinheiro não fecha.** Há orçamento criado do nada (utopia), tesouro que nunca é gasto e gasto público que rende benefício sem custo.
5. **O score premia o preset.** Liberdade conta sete vezes, há bônus por `id` de regime e 60% da nota vem de um único ano.

No design, a base é boa (tema escuro coerente, paleta daltônica, foco de teclado nos modais). Os problemas são densidade, texto de 10 px, ausência de tokens, tema claro quebrado, celular sem barra de tempo fixa e nenhuma orientação na primeira visita.

A ordem recomendada está na seção 10. Corrija o motor antes de recalibrar, e recalibre antes de mexer no score.

## 2. Como a análise foi feita

- **Simulação sem UI.** Os 30 cenários do arquivo de especificação rodaram por 500 anos com `runSimulation` e `computeScenarioScore`, fora do navegador. Semente 42 com série completa, mais 12 sementes (1 a 12) em `lightMode`.
- **Leitura do código.** Quatro auditorias independentes leram `src/engine`, `src/data`, `src/scenarios` e `src/ui` por inteiro ou quase.
- **Inspeção do app publicado.** Navegação em 1024 px e 375 px, temas escuro e claro, os três modos e os modais principais.
- **Sem alteração no repositório.** Nenhum arquivo do projeto foi modificado.

Os limites desta análise estão na seção 11.

## 3. Resultados da simulação (500 anos, semente 42)

| # | Cenário | Score | Pop. | e0 | TFR | PIB/cap (US$) | Gini renda | Legit. | Amb. | Tech | Trocas | Regime final |
|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| 1 | `baseline` | 7,82 | 367 | 92,6 | 1,98 | 320.478 | 0,43 | 0,71 | 55 | 15,3 | 0 | liberal_democracy |
| 2 | `social_democracy` | 8,10 | 111 | 87,7 | 1,54 | 416.003 | 0,28 | 0,77 | 68 | 17,1 | 0 | social_democracy |
| 3 | `free_market_minarchist` | 7,87 | 223 | 90,6 | 1,86 | 496.187 | 0,41 | 0,72 | 59 | 16,8 | 0 | liberal_democracy |
| 4 | `constitutional_monarchy` | 7,90 | 900 | 90,1 | 2,35 | 338.872 | 0,36 | 0,74 | 49 | 16,7 | 0 | constitutional_monarchy |
| 5 | `eco_democracy_arid` | 7,98 | 166 | 72,2 | 1,69 | 154.806 | 0,28 | 0,74 | 74 | 16,9 | 0 | eco_democracy |
| 6 | `minarchy_libertarian` | 7,47 | 984 | 90,7 | 2,15 | 298.221 | 0,47 | 0,72 | 43 | 14,9 | 0 | minarchy |
| 7 | `left_populism` | 6,61 | 1.068 | 81,1 | 2,33 | 66.321 | 0,39 | 0,49 | 42 | 9,9 | 0 | left_populism |
| 8 | `right_populism` | 5,93 | 2.428 | 86,7 | 1,94 | 65.438 | 0,50 | 0,45 | 33 | 9,6 | 0 | right_populism |
| 9 | `military_dictatorship` | 4,70 | 2.211 | 85,7 | 1,95 | 150.375 | 0,47 | 0,44 | 34 | 10,5 | 0 | military_dictatorship |
| 10 | `totalitarian_dictatorship` | 5,70 | 161 | 89,0 | 1,96 | 135.456 | 0,04 | 0,46 | 51 | 11,3 | 0 | totalitarian_dictatorship |
| 11 | `absolute_monarchy` | 5,51 | 2.565 | 81,8 | 1,93 | 139.665 | 0,42 | 0,48 | 30 | 10,1 | 0 | absolute_monarchy |
| 12 | `autocracy` | 5,49 | 2.451 | 88,4 | 2,12 | 201.787 | 0,43 | 0,50 | 29 | 10,9 | 1 | theocracy |
| 13 | `oligarchy_extractivist` | 6,74 | 231 | 89,9 | 2,35 | 168.135 | 0,41 | 0,50 | 35 | 12,3 | 1 | left_populism |
| 14 | `theocracy` | 5,14 | 2.697 | 79,9 | 1,96 | 103.004 | 0,43 | 0,46 | 28 | 9,6 | 0 | theocracy |
| 15 | `utopian_communism` | 8,40 | 327 | 90,0 | 2,06 | 127.477 | 0,09 | 0,83 | 57 | 13,8 | 0 | utopian_communism |
| 16 | `central_planning_socialism` | 6,90 | 121 | 88,4 | 1,62 | 135.198 | 0,03 | 0,62 | 53 | 11,5 | 0 | central_planning |
| 17 | `communitarianism` | 7,69 | 1.234 | 76,6 | 2,24 | 188.732 | 0,24 | 0,76 | 40 | 13,4 | 0 | communitarianism |
| 18 | `state_capitalism_tech` | 7,48 | 82 | 95,8 | 2,96 | 197.169 | 0,48 | 0,65 | 72 | 18,2 | 0 | technocracy |
| 19 | `technocracy` | 7,55 | 106 | 92,2 | 3,15 | 360.780 | 0,49 | 0,64 | 72 | 16,4 | 0 | technocracy |
| 20 | `anarchy` | 3,40 | 514 | 60,3 | 2,53 | 2.479 | 0,45 | 0,51 | 58 | 2,2 | 0 | anarchy |
| 21 | `post_crisis_reconstruction` | 7,70 | 146 | 94,6 | 1,62 | 440.515 | 0,46 | 0,71 | 55 | 16,1 | 0 | liberal_democracy |
| 22 | `agrarian_commune` | 7,80 | 2.398 | 83,6 | 1,89 | 210.840 | 0,26 | 0,76 | 53 | 12,1 | 0 | communitarianism |
| 23 | `custom_anarchy_arid` | 2,32 | 514 | 50,2 | 2,51 | 2.241 | 0,45 | 0,50 | 40 | 2,1 | 0 | anarchy |
| 24 | `custom_anarchy_fm_arid` | 1,23 | 38 | 16,3 | 0,96 | 888 | 0,45 | 0,47 | 57 | 1,6 | 0 | anarchy |
| 25 | `custom_tot_crony_arid` | 4,67 | 717 | 86,5 | 2,08 | 157.105 | 0,28 | 0,40 | 10 | 11,3 | 0 | totalitarian_dictatorship |
| 26 | `custom_catastrophe_ext` | 3,97 | 284 | 67,0 | 3,43 | 1.878 | 0,44 | 0,51 | 48 | 2,1 | 0 | anarchy |
| 27 | `custom_eco_balanced` | 8,41 | 166 | 92,5 | 1,91 | 127.967 | 0,35 | 0,74 | 94 | 17,0 | 0 | eco_democracy |
| 28 | `custom_theocracy_arid` | 4,80 | 2.583 | 75,2 | 1,96 | 102.744 | 0,39 | 0,48 | 10 | 9,7 | 0 | theocracy |
| 29 | `custom_minarchy_ind` | 7,27 | 403 | 85,5 | 2,21 | 213.922 | 0,43 | 0,72 | 28 | 15,3 | 0 | minarchy |
| 30 | `custom_socdem_aging` | 8,05 | 98 | 93,7 | 1,71 | 182.635 | 0,32 | 0,76 | 67 | 17,6 | 0 | social_democracy |

Colunas: valores do Ano 500. "Amb." é a saúde ambiental (0–100). "Tech" é o multiplicador tecnológico. "Trocas" é o número de eventos `regime_change`.

### 3.1 Variação entre sementes (13 sementes: 1 a 12 e 42)

| # | Cenário | Nota mediana | Mín.–máx. | Pop. final mín.–máx. | Extinções | Sementes com troca de regime | Trocas (máx.) |
|---:|---|---:|---:|---:|---:|---:|---:|
| 1 | `baseline` | 7,87 | 7,71–7,96 | 95–393 | 0 | 0 de 13 | 0 |
| 2 | `social_democracy` | 8,24 | 8,09–8,32 | 105–157 | 0 | 0 de 13 | 0 |
| 3 | `free_market_minarchist` | 7,87 | 7,70–7,96 | 139–783 | 0 | 0 de 13 | 0 |
| 4 | `constitutional_monarchy` | 7,83 | 7,57–8,04 | 487–2020 | 0 | 0 de 13 | 0 |
| 5 | `eco_democracy_arid` | 8,13 | 7,98–8,28 | 85–166 | 0 | 0 de 13 | 0 |
| 6 | `minarchy_libertarian` | 7,45 | 7,05–7,74 | 228–2023 | 0 | 0 de 13 | 0 |
| 7 | `left_populism` | 6,88 | 6,43–7,20 | 155–1425 | 0 | 0 de 13 | 0 |
| 8 | `right_populism` | 5,95 | 5,47–6,08 | 2190–2524 | 0 | 0 de 13 | 0 |
| 9 | `military_dictatorship` | 4,71 | 4,16–4,88 | 2072–2323 | 0 | 0 de 13 | 0 |
| 10 | `totalitarian_dictatorship` | 5,70 | 5,47–5,77 | 81–168 | 0 | 0 de 13 | 0 |
| 11 | `absolute_monarchy` | 5,43 | 5,17–5,51 | 2377–2670 | 0 | 0 de 13 | 0 |
| 12 | `autocracy` | 5,49 | 4,64–7,55 | 527–2690 | 0 | 13 de 13 | 1 |
| 13 | `oligarchy_extractivist` | 6,68 | 4,15–7,39 | 137–661 | 0 | 13 de 13 | 1 |
| 14 | `theocracy` | 5,29 | 4,62–5,38 | 2437–2990 | 0 | 0 de 13 | 0 |
| 15 | `utopian_communism` | 8,45 | 8,38–8,57 | 101–479 | 0 | 0 de 13 | 0 |
| 16 | `central_planning_socialism` | 6,96 | 6,86–7,10 | 100–150 | 0 | 0 de 13 | 0 |
| 17 | `communitarianism` | 7,76 | 7,58–8,18 | 183–2360 | 0 | 0 de 13 | 0 |
| 18 | `state_capitalism_tech` | 7,55 | 7,33–7,70 | 71–115 | 0 | 0 de 13 | 0 |
| 19 | `technocracy` | 7,68 | 7,37–7,82 | 76–158 | 0 | 0 de 13 | 0 |
| 20 | `anarchy` | 3,37 | 1,93–4,06 | 390–626 | 0 | 0 de 13 | 0 |
| 21 | `post_crisis_reconstruction` | 7,73 | 7,61–7,83 | 90–163 | 0 | 0 de 13 | 0 |
| 22 | `agrarian_commune` | 7,90 | 7,80–7,98 | 2343–2689 | 0 | 0 de 13 | 0 |
| 23 | `custom_anarchy_arid` | 2,32 | 1,76–4,02 | 378–524 | 0 | 0 de 13 | 0 |
| 24 | `custom_anarchy_fm_arid` | 3,17 | 0,73–4,64 | 26–160 | 0 | 1 de 13 | 1 |
| 25 | `custom_tot_crony_arid` | 4,62 | 4,32–4,72 | 208–1272 | 0 | 0 de 13 | 0 |
| 26 | `custom_catastrophe_ext` | 3,45 | 1,70–3,97 | 215–529 | 0 | 1 de 13 | 1 |
| 27 | `custom_eco_balanced` | 8,38 | 8,26–8,49 | 99–187 | 0 | 0 de 13 | 0 |
| 28 | `custom_theocracy_arid` | 4,72 | 2,35–4,97 | 2166–2583 | 0 | 0 de 13 | 0 |
| 29 | `custom_minarchy_ind` | 7,27 | 6,96–7,35 | 133–748 | 0 | 0 de 13 | 0 |
| 30 | `custom_socdem_aging` | 8,04 | 7,75–8,23 | 60–114 | 0 | 0 de 13 | 0 |

Leitura das 390 execuções:

- **Nenhuma extinção.** Zero em 390, incluindo a catástrofe composta e o anarcocapitalismo árido, que termina com 26 a 160 habitantes.
- **Trocas de regime concentradas no início.** 362 execuções não têm nenhuma troca. Das 28 trocas registradas, 26 ocorrem entre os Anos 5 e 13. As outras duas ocorrem nos Anos 371 e 382.
- **Autocracia e oligarquia sempre caem uma vez, e só uma.** A troca ocorre em 13 de 13 sementes, sempre na primeira década.
- **O vencedor é fixo.** O comunismo utópico tem a maior nota em 10 de 13 sementes. A eco-democracia equilibrada vence nas outras 3.
- **A nota varia pouco entre sementes no topo.** O desvio-padrão médio dos 14 melhores cenários é 0,10. A ordem do topo reflete os presets, não o acaso.
- **A catástrofe melhora a nota em metade dos casos.** `custom_catastrophe_ext` supera `custom_anarchy_arid` em 7 de 13 sementes, com a mesma semente nos dois.
- **A semente 42 engana no cenário 24.** A nota 1,23 é o pior caso; a mediana é 3,17, acima da anarquia com economia de dádiva no mesmo bioma (2,32).
- **A população final depende muito da semente em alguns regimes.** A monarquia constitucional termina entre 487 e 2.020 habitantes; a minarquia, entre 228 e 2.023.


## 4. Coerência e realismo: o que os dados mostram

Cada item traz a evidência numérica da simulação. A causa no código e a correção estão na seção 6, no identificador indicado.

### 4.1 Política

- **Regimes não caem.** 28 de 30 cenários têm zero trocas em 500 anos na semente 42, e 362 de 390 execuções nas 13 sementes. A ditadura militar fica 500 anos com legitimidade entre 0,33 e 0,45. Nenhum regime real conhecido durou tanto sem ruptura. Ver M-01.
- **As duas trocas ocorrem nos Anos 5 e 8.** Oligarquia vira populismo de esquerda e autocracia vira teocracia. Depois disso há 490 anos de estabilidade. O gatilho é o transiente inicial, não a dinâmica. Ver M-01.
- **Anarquia nunca forma Estado.** O valor médio de `authority` da população chega a +1,00, o teto. A religiosidade sobe de 0,57 para 0,93. O governo segue "anarquia" com legitimidade 0,51. Ver M-03.
- **Eleições não mudam nada.** São 125 eleições por cenário eletivo. O populismo de esquerda mantém legitimidade entre 0,42 e 0,56 por 500 anos e nunca perde. Ver M-04.
- **A população converge para os valores do regime.** Teocracia e monarquia absolutista terminam com `tradition` em +1,00. A ditadura totalitária termina com `authority` +0,91 e `tradition` −0,92. A polarização fica entre 0,03 e 0,09. Não existe dissidência. Ver M-02.
- **O eixo `nationalism` é morto.** A média fica entre −0,04 e +0,06 em todos os 30 cenários.

### 4.2 Demografia

- **Autoritarismo gera megacidades e democracia estagna.** Teocracia, monarquia absolutista, autocracia e populismo de direita terminam entre 2.400 e 2.700 habitantes. Social-democracia termina com 111 e tecnocracia com 106. A diferença de 25 vezes vem de religiosidade e escolaridade na fecundidade, sem freio de renda. Ver M-06.
- **O teto populacional é visível.** Os cenários que crescem param entre 2.400 e 2.800 e oscilam. É o limite espacial com bônus de tecnologia. Ver M-05.
- **O piso populacional também é visível.** `custom_anarchy_fm_arid` cai para 17 habitantes no Ano 50 e sobrevive 450 anos entre 14 e 38 pessoas. A expectativa de vida chega a 16,3 anos e a TFR registrada vai de 0,17 a 13,04. Uma população real de 20 pessoas nessas condições se extingue. Ver M-05.
- **Nenhuma extinção em 390 execuções.** Nem a catástrofe composta com severidade 1,5 extingue. O teste "sobrevivência contra extinção" do cenário 26 tem resposta fixa.
- **Tecnocracia com TFR 3,15 no Ano 500.** Em tecnologia 16 e escolaridade 3,6, a fecundidade deveria estar abaixo de 2. O valor alto é o resgate de população pequena em ação. Ver M-05.
- **Expectativa de vida instável.** O indicador salta até 16 anos de um ano para o outro em democracias, e até 60 anos na anarquia. No cenário 26 ele marca 12,1 anos no Ano 200 enquanto a população cresce. O número exibido não é confiável como série. Ver M-08.
- **Expectativa de vida de 90 a 96 anos em 500 anos.** O ganho vem de "avanços médicos" permanentes, sorteados a 3% ao ano. A anarquia sem hospitais recebe os mesmos avanços. Ver M-09.
- **Mortalidade infantil quase sempre zero.** Em 98% dos anos das democracias o indicador é 0. Em anos isolados ele marca 250‰ ou 500‰. A taxa agregada em 500 anos fica entre 1‰ e 12‰ com Estado e entre 28‰ e 38‰ na anarquia. A base é baixa e o indicador anual é ruído. Ver M-10.
- **A TFR do Ano 0 depende do regime.** Na mesma cidade equilibrada, vai de 2,05 (tecnocracia) a 2,85 (anarquia), com a mesma coorte. Um indicador observado não pode variar antes do primeiro ano simulado. Ver M-07.

### 4.3 Economia

- **Todo cenário parte do mesmo PIB.** O PIB per capita do Ano 0 é US$ 7.878 em todos, inclusive na Metrópole Tech (tecnologia 1,55×) e no Polo Industrial (capital +45%). Ver M-11.
- **A razão capital/produto começa em 10,4.** O valor real fica entre 3 e 4. O capital cai 30% nos primeiros 10 anos do baseline e depois cresce 60 vezes. Ver M-14.
- **O crescimento de longo prazo é igual para todos.** Entre os Anos 100 e 500 o PIB per capita cresce de 0,34% a 0,68% ao ano em todo regime com Estado. A tecnologia cresce de 0,45% a 0,57% ao ano. Livre mercado (inovação 0,90) e planejamento central (0,25) terminam com tecnologia 16,8 e 11,5. O piso de 0,5% domina. Ver M-15.
- **O índice de preços não é inflação.** Fica entre 0,97 e 1,57 em 500 anos, em todos os cenários. A especificação fala em faixa de 0,70 a 4,00. Ver M-16.
- **Gini de 0,03 a 0,05 no planejamento central.** A União Soviética real ficou entre 0,26 e 0,29. O comunismo utópico marca Gini de patrimônio exatamente 0,00. O pilar de equidade dá 9,6 à ditadura totalitária. Ver M-17.
- **A desigualdade cai rápido demais.** Na social-democracia o Gini de renda vai de 0,55 para 0,31 em 10 anos. Países reais levam décadas para mover 5 pontos.
- **O colapso ambiental não tem consequência.** `custom_tot_crony_arid` chega a saúde ambiental 10,04 (o piso) e solo 0,57. A fome é zero, a população cresce para 717 e a expectativa de vida é 86,5. Ver M-18.
- **Desemprego sempre baixo.** Fica entre 0% e 9% em regimes com Estado, sem ciclos. No planejamento central é exatamente 0%. Ver M-17.
- **Escolaridade estaciona em 3,3 a 3,9 (escala 0–5).** Isso ocorre do Ano 100 em diante, com PIB per capita de US$ 400 mil. Na anarquia cai para 0,2, como se não existisse transmissão informal de conhecimento.

### 4.4 Religião e cultura

- **Minorias somem em Estados confessionais.** A monarquia absolutista termina com 2.331 cristãos, 234 sem religião e zero de outras fés. O islamismo parte de 25%. Não há perseguição modelada: é conversão passiva para a fé dominante. Ver M-19.
- **O budismo se extingue em 26 de 30 cenários.** São 4 fundadores. É deriva de população pequena, esperada, mas vale avisar o usuário.
- **Religiosidade bate no piso.** Em regimes laicos cai de 0,57 para 0,07 e fica lá. Metade da população ainda se declara religiosa com religiosidade 0,07.
- **Ateísmo de Estado preserva exatamente 7%.** A ditadura totalitária termina com 12 crentes em 161. É o piso `ceil(0,07 × população)` do código. Ver M-19.

### 4.5 Score

- **Topo comprimido e decidido pelo preset.** Catorze cenários ficam entre 7,47 e 8,41. A ordem quase não muda entre sementes (desvio médio de 0,10), o que mostra que ela vem dos parâmetros declarados.
- **A catástrofe melhora a nota.** Na semente 42, `custom_catastrophe_ext` marca 3,97 e o mesmo cenário sem catástrofe (`custom_anarchy_arid`) marca 2,32. Isso se repete em 7 de 13 sementes. Ver S-03.
- **O comunismo utópico é o melhor em 10 de 13 sementes.** O preset declara corrupção 0,02, imposto 0 e gasto de saúde 0,85. O motor cria o orçamento. A nota é a premissa devolvida. Ver M-12 e S-04.
- **Ditadura totalitária (5,70) um ponto acima da ditadura militar (4,70) e perto do populismo de direita (5,93).** O Gini artificial de 0,04 sustenta a nota.
- **A nota do Ano 0 já difere entre regimes.** O app mostra 6,38 para o baseline e 4,21 para o planejamento central antes de simular um único ano.

## 5. Divergências entre a especificação e o código

Corrija o documento ou o código. Hoje eles dizem coisas diferentes.

| Tema | Especificação | Código |
|---|---|---|
| Eixos de valores 4 e 5 | `meritocracy` e `altruism` | `nationalism` e `pragmatism` (`types.ts:33-45`) |
| Teto populacional | 12× a população inicial (1.200) | 100 × 12 × 1,4 = 1.680, mais bônus de tecnologia; observado até 2.824 |
| Faixa do índice de preços | 0,70 a 4,00 | Observado 0,94 a 1,57; reverte para 1,0 todo ano |
| Crescimento tecnológico | 0,5% a 3,0% ao ano | Observado 0,45% a 0,57% (0,09% a 0,16% na anarquia) |
| Colheita na região árida | 0,90× | O multiplicador se cancela na calibração; efeito zero |
| Capital do Polo Industrial | +45% | O denominador é regravado; efeito inicial zero |
| Tecnologia da Metrópole Tech | 1,55× | PIB inicial igual ao dos outros; só encarece o custo de vida |
| Eleições | "ocorrem a cada 4 anos" | Ocorrem, com candidato único e sem alternância |
| Score | "estado final e trajetória" | 60% do último ano, 40% da média, mais cinco descontos globais |
| Linha de pobreza extrema | ≤ US$ 785 | Custo de subsistência é US$ 900; quem ganha 800 passa fome e é "moderado" |
| Inverno Solar | "queda de fertilidade do solo" | O dano ao solo é sobrescrito no mesmo ano |

## 6. Correções do motor

Prioridade P0 muda o resultado de todos os cenários. P1 muda famílias de cenários. P2 é acabamento. Os números de linha referem-se ao commit `9ef27df`.

### P0 — Estrutura

**M-01. Troca de regime por risco contínuo, não por limiar**
- Onde: `institutions.ts:1375-1418`, `config.ts:209`.
- Problema: o limiar de 0,35 quase nunca é cruzado. A fórmula de legitimidade tem piso alto para qualquer regime. Os tetos `repressionShield ≤ 0,009` e `subThresholdFloor` são remendos.
- Correção: risco anual `h = h0 · exp(k · (L_ref − L)) · (1 + choque)`, com `h0 ≈ 0,01` e `k ≈ 8`. `choque` vem de fome, crise econômica, sucessão contestada e desafio perdido. A repressão reduz o risco (`h *= 1 − 0,6 · repressão · capacidade`) e aumenta o custo quando a crise ocorre.
- Aceite: em 500 anos e 20 sementes, populismos e ditaduras têm mediana de 3 a 10 trocas. Democracias consolidadas têm de 0 a 2. A distribuição dos anos de troca não se concentra antes do Ano 20.

**M-02. Valores com reação contrária e ruído geracional**
- Onde: `culture.ts:230-233`, `264-268`, `281-301`.
- Problema: os valores convergem para o alvo do regime e saturam em ±1. O sinal da polarização vem da paridade do `id` (`p.id % 2`).
- Correção: reduzir `institutionalDriftRate` para cerca de 0,01. Adicionar reatância: com repressão acima de 0,5 e felicidade individual abaixo de 45, o valor se afasta do alvo. Aumentar o ruído na herança de valores. Remover o empurrão para os extremos. Polarização por homofilia nos laços, sem faixa-alvo.
- Aceite: nenhum eixo médio passa de ±0,85. O desvio-padrão dos eixos fica acima de 0,25 no Ano 500. Ditaduras mostram um grupo dissidente mensurável.

**M-03. Formação de Estado a partir da anarquia**
- Onde: `institutions.ts:1388-1392`, `1408`.
- Problema: a condição tripla (`authority > 0,78`, fome > 0,16, legitimidade < 0,49) nunca fecha.
- Correção: risco próprio, `p = 0,01 + 0,10 · max(0, authority) + 0,15 · max(0, 0,5 − segurança)`. O sucessor depende dos valores: facção armada com autoridade alta, pacto comunitário com coletivismo alto.
- Aceite: em 20 sementes, a anarquia forma Estado em até 100 anos em pelo menos 80% das execuções.

**M-04. Eleições com disputa real**
- Onde: `institutions.ts:1049-1123`, `986`, `demography.ts:905`.
- Problema: há um candidato único por `argmax`. O incumbente nunca perde. `engagement` nasce 0,2 e nunca muda. O bônus de lua de mel do populista é permanente porque `termYears` zera a cada reeleição. A liberdade civil de todo regime eletivo converge para 0,80. Eleições desfazem decretos.
- Correção: de 2 a 3 candidatos vindos dos líderes de opinião, cada um com plataforma derivada dos próprios valores. Voto por proximidade de valores mais voto retrospectivo (variação de renda e felicidade no mandato). A política anda em direção à plataforma vencedora, dentro de uma banda relativa a `state.policyBaseline` (preset mais decretos). `engagement` herdado dos pais e atualizado por escolaridade, liberdade e estresse. Contador `populistYearsInPower` sem reinício.
- Aceite: o baseline registra alternância de orientação em pelo menos 20% das eleições. A minarquia mantém gasto de saúde abaixo de 0,15 após 500 anos. Um decreto de renda básica persiste após duas eleições.

**M-05. Remover o termostato populacional**
- Onde: `demography.ts:600-616` (resgate), `706-711` e `635-636` (teto), `521`, `542` (regras de casamento abaixo de 60), `665` (piso de fecundidade 0,2), `economy.ts:732`.
- Problema: abaixo de 88 habitantes a fecundidade é multiplicada por até 2,57 e a fecundidade fora de união sobe de 0,15 para 0,55. O comentário do código chama isso de "artificial demographic rescue". O teto usa `100` escrito à mão. O piso 0,2 mantém partos em fome extrema.
- Correção: remover o estabilizador e os degraus em 60 e 88. Piso de fecundidade 0. Capacidade de suporte emergente: `K = min(alimento / necessidade per capita, moradias × tamanho médio do domicílio)`. Moradia restringe a formação de domicílios, não a fecundidade de todas as mulheres. Para quem quiser população aberta, criar `immigrationPerYear` no cenário, visível na UI.
- Aceite: `custom_anarchy_fm_arid` se extingue em mais da metade de 20 sementes. A catástrofe composta extingue em parte das sementes. A tecnocracia mantém TFR abaixo de 2,2 no Ano 500.

**M-06. Transição demográfica**
- Onde: `demography.ts:628-649`.
- Problema: a renda entra só como razão para a média da cidade. O gradiente de escolaridade vai de 1,00 a 0,66; o real é perto de 3 vezes. A mortalidade infantil não realimenta a fecundidade.
- Correção: `fecundidade = base × f(escolaridade feminina; 1,0 a 0,35) × f(renda real per capita; logística) × f(sobrevivência infantil em 10 anos) × f(religiosidade)`. Calibrar para TFR de 5 a 6 em tecnologia 1 com baixa escolaridade e de 1,5 a 2 em tecnologia alta.
- Aceite: toda sociedade com PIB per capita acima de US$ 50 mil e escolaridade acima de 3 tem TFR entre 1,3 e 2,3. A diferença de população final entre teocracia e social-democracia cai para menos de 5 vezes.

**M-07. Estrutura familiar da coorte inicial**
- Onde: `households.ts:58-75`, `93-94`, `humanidade_100.json`, `metrics.ts:157-164`.
- Problema: há 1 casal em 100 pessoas. São 18 menores sem laço familiar, cada um chefe do próprio domicílio. A TFR dos Anos 0 a 5 é interpolada para uma prevalência de união fictícia de 0,62.
- Correção: no loader, parear adultos compatíveis até cerca de 60% de união entre 20 e 50 anos. Atribuir cada menor a um domicílio adulto da mesma região. Remover a interpolação da métrica. Crianças começam com renda e patrimônio zero (`loader.ts:289-295`).
- Aceite: nenhum domicílio do Ano 0 tem chefe menor de 18. A TFR do Ano 0 é igual em todos os regimes. O Gini de patrimônio do Ano 0 é recalculado e documentado.

**M-11. Calibração do Ano 0 contra regime de referência**
- Onde: `economy.ts:152-157`, `177`, `221-230`, `242-251`, `294-297`, `488-493`; `simulation.ts:124-129`.
- Problema: `A_setor` é dividido pelos mesmos multiplicadores que a produção aplica. `productiveEfficiency`, eficiência institucional, tecnologia inicial e `foodMultiplier` se cancelam. `initialCapital` é regravado depois do multiplicador do ambiente. O solo inicial é sobrescrito no Ano 1. Numa troca de regime o PIB salta pela razão das eficiências.
- Correção: calibrar `A_setor` e `foodPerFarmerBase` uma vez, contra `liberal_democracy + mixed_economy + balanced`. Guardar `referenceCapitalPerCapita` do ambiente equilibrado. Interpolar o efeito do regime nos primeiros 10 anos: `mult = lerp(1, mult_regime / mult_ref, min(1, ano / 10))`. Inicializar o solo pela mesma fórmula do passo anual.
- Aceite: no Ano 10, o PIB per capita do livre mercado supera o da economia de dádiva em pelo menos 25%. A Metrópole Tech parte com PIB maior que o da cidade equilibrada. A região árida colhe 10% menos com a mesma mão de obra. Uma troca de regime não gera salto de PIB acima de 10% no ano.

**M-12. Contabilidade que fecha**
- Onde: `economy.ts:570-584`, `621`, `678-683`, `1104`, `1145-1151`; `demography.ts:997-1002`, `1053-1057`.
- Problema: a utopia recebe orçamento de 18% do PIB sem cobrar de ninguém. O tesouro da utopia só recebe. Na anarquia, 85% das heranças vão a um tesouro cujo gasto tem peso zero. O fator `(0,4 + 0,6 · stateCapacity)` destrói de 10% a 60% da arrecadação. Herança sem herdeiro vira capital produtivo 1 para 1. Dívida some na morte.
- Correção: um `ledger` anual com entradas e saídas (impostos, transferências, perda administrativa, investimento, herança). Descontar o orçamento comunal do bolo antes da partilha. Perda administrativa vira salário público ou perda explícita de PIB. Herança sem herdeiro vai ao tesouro.
- Aceite: novo teste `tests/ledger.test.ts` confirma `Σ entradas = Σ saídas` com tolerância de 0,1% em todos os presets, por 100 anos.

**M-13. Gasto público rende conforme o dinheiro**
- Onde: `demography.ts:144`, `159-164`, `205-207`; `simulation.ts:342`; `economy.ts:441`, `1000`, `1019`.
- Problema: 70% do acesso à saúde vem do parâmetro `healthSpending`, sem custo. `educationBudgetPerStudent` é calculado e descartado. Os controles de gasto só definem fatias; um governo com tudo em 0,9 gasta igual a um com tudo em 0,3. Imposto de 1% com controles em 1,0 recebe quase todo o benefício.
- Correção: benefício = `f(orçamento real per capita / custo de referência)`, com `stateCapacity` como eficiência de execução. O parâmetro passa a ser só a fatia do orçamento. Passar `educationBudgetPerStudent` a `runEducationStep`.
- Aceite: reduzir `taxRate` de 0,40 para 0,10 na social-democracia derruba saúde, escolaridade e expectativa de vida de forma mensurável em 50 anos.

### P1 — Realismo por módulo

**M-08. Expectativa de vida por faixa etária**
- Onde: `metrics.ts:93-113`.
- Problema: a tábua aplica a saúde média da população a todas as idades e inclui o multiplicador de evento do ano.
- Correção: saúde, fome e fragilidade médias por faixa de 5 anos. Excluir o choque do ano ou suavizar em 5 anos. Exibir também a idade média ao morrer dos últimos 10 anos.
- Aceite: a variação ano a ano da expectativa de vida fica abaixo de 3 anos fora de pandemias, em qualquer cenário com mais de 80 habitantes.

**M-09. Mortalidade: um canal por causa e medicina endógena**
- Onde: `demography.ts:40-79`; `config.ts:133-142`; `events.ts:134-138`.
- Problema: idade, tecnologia, ambiente e fome entram de duas a três vezes. O multiplicador `mortalityCalibrationMultiplier: 0,64` esconde a dupla contagem. O avanço médico é permanente, igual em todas as idades e independe de hospitais.
- Correção: `health` como desvio do esperado para a idade. Cada causa em um canal. Redução por medicina ponderada por idade (1,0 até 5 anos, 0,7 de 15 a 60, 0,2 aos 90). Probabilidade de avanço médico multiplicada por tecnologia, escolaridade e gasto de saúde. Remover `adultBaseCap` e o degrau invertido aos 15 anos.
- Aceite: expectativa de vida no Ano 500 entre 80 e 90 em democracias ricas. Anarquia sem hospitais não recebe avanço médico. O multiplicador 0,64 deixa de existir.

**M-10. Mortalidade infantil e materna**
- Onde: `demography.ts:40`, `342`, `749-753`, `781`, `943-951`.
- Problema: a taxa efetiva é 12,8‰, com faixa possível de 7‰ a 26‰. A taxa infantil vale no nascimento e de novo com 1 ano. A morte materna cancela o nascimento. Não há intervalo entre partos; o teto é 65% ao ano por mulher.
- Correção: `q0 = q0_ref · exp(a · fome + b · (1 − acesso à saúde) + c · sem teto) · fator médico`, com faixa de 3‰ a 150‰. Usar `age < 1`. Taxa própria de 1 a 4 anos. Sortear o nascimento antes da morte materna. Guardar `lastBirthYear`.
- Aceite: mortalidade infantil agregada de 3‰ a 8‰ em democracias ricas e acima de 80‰ na anarquia. O indicador exibido é média móvel de 10 anos.

**M-14. Função de produção com um estoque de capital**
- Onde: `economy.ts:297`, `360-372`, `392-407`, `421-423`, `716-727`.
- Problema: o trabalho não tem retornos decrescentes. O capital conta duas vezes (`city.capital` na produção e `p.wealth` no retorno). O investimento privado é 14% do PIB criado do nada. A poupança das famílias não financia capital. Há renda mínima forçada de 250.
- Correção: `Y_setor = A · T · K^0,3 · L_efetivo^0,7`. `K = riqueza produtiva + capital público`. Renda do capital = `0,3 · Y`, distribuída pela riqueza. Investimento = poupança efetiva. `r = α · Y / K − δ`, endógeno.
- Aceite: razão capital/produto entre 2 e 5 em todos os anos. Fatia do capital na renda entre 25% e 40%. O PIB bate com a soma das rendas em todo cenário, inclusive compadrio.

**M-15. Crescimento sensível ao regime**
- Onde: `economy.ts:25-29`, `945-976`.
- Problema: livre mercado e economia mista diferem 8% em tecnologia após 500 anos. O piso de 0,5% ao ano domina.
- Correção: decidir e documentar a elasticidade. Sugestão: `g = 0,2% + 1,8% · (0,4 · escolaridade/5 + 0,4 · inovação + 0,2 · abertura) · massa crítica`. Sem piso para regimes sem escola.
- Aceite: tecnologia no Ano 200 difere pelo menos 40% entre inovação 0,90 e 0,25, com o resto igual.

**M-16. Inflação de verdade ou outro nome**
- Onde: `economy.ts:1064-1073`.
- Problema: o índice reverte para 1,0 todo ano. Não há moeda nem acumulação.
- Correção: acumular `P_t = P_{t−1} · (1 + π)`, com `π = f(déficit fiscal, hiato do produto, escassez)`. Alternativa barata: renomear para "índice de escassez" na UI e no score.
- Aceite: populismo com déficit persistente gera inflação acumulada visível. O PIB real exibido é deflacionado uma vez só.

**M-17. Planejamento central sem resultado por decreto**
- Onde: `economy.ts:660-666`, `1098-1101`, `1244-1247`, `1278-1284`.
- Problema: quem não acha vaga é empregado com produtividade plena. A fome nunca vem da renda. A renda é misturada 72% com a média, inclusive a de crianças.
- Correção: emprego excedente produz com produtividade informal e conta como subemprego. Fome por renda vale no ramo planejado. Compressão salarial limitada (Gini mínimo de 0,18 a 0,22). Filas e escassez como custo de bem-estar.
- Aceite: Gini de renda do planejamento central entre 0,20 e 0,30. Desemprego oculto aparece como métrica.

**M-18. Ambiente como estoque que pode colapsar**
- Onde: `economy.ts:431-493`; `config.ts:97-102`.
- Problema: o ambiente converge 12% ao ano para um alvo, com piso 10. O solo é função direta do ambiente, com piso 0,55. Há piso especial para um bioma e joelho em 24 pontos. Cinco pesos do `config` não são lidos.
- Correção: `ambiente += regeneração logística − pressão`, com histerese abaixo de 30. Solo como estoque próprio, com `soilDamage` persistente. Safra cai de forma forte abaixo de solo 0,5. Usar os pesos do `config` ou apagá-los.
- Aceite: `custom_tot_crony_arid` sofre fome e queda populacional quando o ambiente passa de 20. A eco-democracia árida recupera o ambiente em décadas, não em 10 anos.

**M-19. Religião: perseguição real e sem pisos**
- Onde: `culture.ts:243-244`, `315-359`; `demography.ts:813-823`; `institutions.ts:1487`.
- Problema: o destino padrão de conversão é a fé dominante. A pressão confessional soma no máximo 0,96% ao ano. O piso de 7% e o teto de 64% forçam o resultado. A herança religiosa perde no mínimo 10% por geração em qualquer contexto. Teocracia pode nascer com ateísmo de Estado, porque `'sem religião'` é uma string não vazia.
- Correção: destino proporcional à exposição nos laços. Com tolerância abaixo de 0,4, minorias sofrem penalidade de renda e emprego, estresse e risco de conflito. Fé clandestina: afiliação pública oculta e religiosidade privada. `inheritProb = f(religiosidade dos pais, escolaridade, influência religiosa)`. Função `alignReligionForGovernment` com tabela completa.
- Aceite: nenhum resultado religioso coincide com `ceil(0,07 × população)`. Minorias em Estado confessional encolhem com custo visível em felicidade e legitimidade.

**M-20. Desafios e decretos com efeito e custo**
- Onde: `challenges.ts:426-476`, `505-510`, `572-584`, `613`, `669-673`; `decrees.ts:65-77`, `135-143`; `economy.ts:1004`.
- Problema: o dano ao solo do Inverno Solar e da reforma agrária é sobrescrito no mesmo ano. A renda da Chuva de Dinheiro também. O meteoro não mata direto e o abrigo privado não protege. O projeto de preparação é grátis. Dois desafios simultâneos aplicam efeitos de postura em dobro. Qualquer `stressAdd > 0` derruba a segurança em 0,12 fixo. Decretos são repetíveis sem limite e sem custo.
- Correção: estoques persistentes (`soilDamage`, `soilBonus`, `transferIncome`). Meteoro com morte direta `sev · 0,25 · (1 − mitigação)`, reduzida a 30% para quem tem abrigo. Mitigação contínua, sem degraus em 40%. Projeto coletivo consome orçamento. Uma postura por pessoa por ano. Decreto com custo fiscal, intervalo mínimo e `clamp` nos campos.
- Aceite: Inverno Solar de severidade 1,5 por 15 anos causa fome mensurável na democracia liberal. `custom_catastrophe_ext` tem nota menor que `custom_anarchy_arid` em pelo menos 80% das sementes.

**M-21. Custo de transição e sucessão**
- Onde: `institutions.ts:945-961`, `1236`, `1466-1539`.
- Problema: golpe e revolução não custam nada. O sucessor é escolhido de forma quase uniforme. "Colapso total" só leva à anarquia a partir de três regimes. A sucessão dinástica só enxerga a coorte inicial. O novo governo descarta todas as políticas anteriores.
- Correção: peso do sucessor `exp(β · afinidade)`, com `β ≈ 4`. Tabela por tipo de transição: revolução e golpe geram conflito de 1 a 3 anos, produção ×0,85 e capital −5%. Anarquia como candidata universal em colapso. Sucessão percorrendo `childrenIds`. Herdar 30% das políticas.
- Aceite: o regime sucessor correlaciona com os valores médios da população em 20 sementes.

**M-22. Substreams do PRNG**
- Onde: `prng.ts:10`; `simulation.ts:116`, `270`, `980`; `cityLayout.ts:104-108`; `demography.ts:862`.
- Problema: um fluxo único. O sorteio cosmético de posição no mapa desloca nascimentos e mortes. Um decreto muda quais secas ocorrem depois. O Fork compara mundos com eventos exógenos diferentes. A semente 0 equivale à semente 1. O ruído de `roleTier` vem de hash do `id`, igual em toda semente.
- Correção: `prng.fork('eventos' | 'demografia' | 'eleições' | 'layout')`, derivados por hash de semente e ano.
- Aceite: dois cenários com a mesma semente recebem as mesmas secas, pandemias e crises nos mesmos anos.

### P2 — Acabamento do motor

- **M-23. Domicílios.** Chefe obsoleto após casamento e divórcio (`households.ts:264-324`). Menores deixados para trás quando o responsável sai. Emancipação sem idade máxima. Criar `repairHead(hh)` e `dependentsOf(person, hh)`.
- **M-24. Consanguinidade.** O bloqueio cobre só pais e irmãos (`demography.ts:381-398`). Subir três gerações e bloquear coeficiente ≥ 0,125. Exibir endogamia média.
- **M-25. Herança.** Netos não herdam se os filhos morreram. Dívida some. Tornar a partilha parâmetro do regime.
- **M-26. Pobreza por domicílio.** Hoje aposentado em casa rica conta como pobreza extrema (`metrics.ts:49-67`). Usar renda domiciliar equivalente no Gini, na pobreza e na felicidade (`culture.ts:512`).
- **M-27. Previdência contínua.** O degrau em `redistribution >= 0,45` (`economy.ts:621`) separa democracia liberal de monarquia constitucional por um limiar binário.
- **M-28. Comportamento por parâmetro, não por `id`.** Há cerca de 49 comparações `gov.id === '...'` ou `econ.id === '...'`. Bônus de ambiente de +16 e +10 por nome, eficiência 0,96 fixa para a utopia. Um regime personalizado com os mesmos números não recebe nada. Criar campos (`envRegulation`, por exemplo) e derivar o resto.
- **M-29. Constantes.** `100` como população inicial em cinco pontos. `gdpRatio = gdp / (100 · 11000)`. Guardar `initialPopulation` e `initialGdp` no estado.
- **M-30. Descontinuidades.** Degraus em renda relativa, moradia, idade 60, fome 0,05 e população 14. Trocar por funções contínuas.
- **M-31. Razão de sexo e mortalidade por sexo.** Usar 0,512 no nascimento e multiplicadores de mortalidade (homens 1,15; mulheres 0,87).
- **M-32. Eventos.** Desastre natural não mata. Pandemia ignora densidade e leitos. Crise econômica tem a mesma chance em mercado e em dádiva. Conflito interno ocorreu 5 vezes em 12.000 anos-cenário.
- **M-33. Código morto.** `computeLegitimacy`, `isAutocraticLineageRegime`, `polarizationBoost`, `lastYearBirthsByAgeGroup`, `households` no hook, `healthFactorMax`, cinco pesos ambientais do `config`, textos com acento que nunca casam no loader (`loader.ts:231`, `243`).
- **M-34. Curva verde.** `1,5 + (T − 1,5)^0,65` aumenta a tecnologia efetiva entre 1,5 e 2,5. Usar `1,5 + ((1 + x)^0,65 − 1) / 0,65`.
- **M-35. Eixo `nationalism`.** Dar função ao eixo (migração, conflito, política comercial) ou removê-lo.
- **M-36. Importação de JSON.** `scenarioIO.ts:70-80` aceita módulos sem validar faixa. Validar campo a campo e recusar arquivo acima de 2 MB.

## 7. Score

**S-01. Uma variável, um pilar.** A liberdade percebida entra em felicidade, legitimidade, pilar de instituições, modulador de polarização, teto do pilar, arrasto global de até −1,8 e teto geral de 6,2 (`scoring.ts:155-163`, `212-219`, `303-308`, `350-352`). Fome, expectativa de vida e desemprego contam de duas a três vezes. Contar cada variável uma vez. Se o teto por falta de liberdade for uma escolha de valor, mostrá-lo na tela como "penalidade normativa", com interruptor.

**S-02. Estado final como média.** 60% da nota vem de um ano (`scoring.ts:271-274`). Usar a média dos últimos 20 anos. Uma seca no Ano 500 não pode mover a nota.

**S-03. Catástrofe não pode melhorar a nota.** O pilar demográfico dá nota máxima entre 170 e 450 habitantes e pune população maior (`scoring.ts:169-188`). Uma catástrofe que corta a população leva o cenário para a faixa "ideal". Pontuar estabilidade e razão de dependência, não o nível. Somar custo humano acumulado (mortes prematuras por 1.000 habitantes-ano) ao pilar de bem-estar.

**S-04. Sem bônus por nome.** Remover os pontos de ambiente por `id` e a eficiência fixa da utopia (M-28). Remover `Gini = 0` quando a soma é zero (`metrics.ts:40`): miséria universal não é equidade. Multiplicar equidade por suficiência (`min(1, renda mediana / subsistência)`).

**S-05. Prosperidade que não satura.** O teto de US$ 250 mil é atingido por volta do Ano 200 por todo regime razoável (`scoring.ts:124-130`). Normalizar pelo crescimento em relação ao Ano 0 ou reportar o percentil entre cenários.

**S-06. Penalidade de regime por século.** Hoje três trocas em 100 anos custam o mesmo que três em 500 (`scoring.ts:334-337`). Depois de M-01, isso passa a pesar. Usar trocas por século e somar o custo humano da transição.

**S-07. Nota com incerteza.** Hoje a nota varia pouco entre sementes porque o modelo é rígido. Depois dos pacotes B a D ela vai variar mais, e uma semente deixará de sustentar um ranking. Mostrar a nota como mediana e faixa p10–p90 de pelo menos 20 sementes sempre que o usuário comparar cenários. Com semente única, escrever "uma história possível" ao lado da nota.

**S-08. Dois nomes, não seis.** Hoje aparecem "Score", "Score Geral", "Score Composto" e "Score Anual". Usar "Nota do ano" (retrato) e "Nota do cenário" (trajetória). A nota do Ano 0 não deve aparecer antes de simular.

**S-09. Pesos ajustáveis.** O ranking depende dos pesos 25/20/18/15/12/10. Oferecer três perfis prontos (bem-estar, liberdade, sustentabilidade) e um modo livre. Mostrar como o ranking muda. Isso torna o juízo de valor explícito.

Aceite do bloco: nenhum cenário vence só por parâmetros declarados sem custo. Quando a diferença entre dois cenários é menor que o desvio entre sementes, o app avisa "empate técnico".

## 8. Design

### 8.1 Diagnóstico

Observado no app publicado e confirmado no código.

**Primeira visita**
- O app abre no Ano 0 com uma pessoa selecionada e três fixadas, sem dizer o que fazer (`useSimulation.ts:79-80`).
- A barra superior tem 10 controles de mesmo peso e nenhuma ação principal.
- As dicas das visões mostram nomes internos: "Conceito C · Cidade 2.5D evolutiva", "Grade clássica corrigida" (`CivilizationStage.tsx:70-88`).
- A nota aparece como "SCORE 6,38/10" sem explicação. O popover não fecha com Esc nem com clique fora.
- Trocar o cenário no seletor apaga a simulação sem confirmação (`TopBar.tsx:130-132`).

**Legibilidade**
- 73% das declarações de tamanho de texto são de 11 px ou menos. Há texto de 8,5 px na bússola política. O `h1` usa 14 px.
- `text-slate-500` sobre fundo escuro aparece 107 vezes, com contraste perto de 3,7:1. O mínimo para texto pequeno é 4,5:1.
- Rótulos abreviados: "POP. 100 (90c)", "FELIC.", "AMB.", "LEGIT.", "EXP. VIDA 72,0a".
- A fonte Inter é declarada e nunca carregada (`styles.css:11`).

**Consistência**
- Não há tokens. São 132 cores hexadecimais distintas, 79 `rgba()` e seis raios de borda sem regra.
- Não há componentes compartilhados. A casca de modal se repete em 9 arquivos com 3 fundos e 5 alturas. O seletor de cenários está copiado 5 vezes.
- O Mapa 2D empilha duas barras de ferramentas com controles duplicados ("Lente" e "Cores", dois botões "Daltônico").
- No tema claro, os botões secundários da barra superior parecem desabilitados. Os cartões de líderes de opinião continuam escuros. Os tooltips de gráfico são sempre escuros.
- O tema não respeita a preferência do sistema nem é lembrado.

**Layout**
- Em 1024 px o título "Sandbox da Humanidade" fica cortado atrás dos botões de modo.
- Em 1024 px a barra de tempo quebra: "Ano 100", o controle deslizante e "Simulado: 100 /" se sobrepõem.
- Em 375 px há cerca de 260 px de cabeçalho antes do conteúdo. A linha de botões e a barra de tempo estouram a largura. O botão Play sai da tela.
- No Mapa 2D os rótulos "Setor Institucional" e "Bairro Alto" se sobrepõem.

**Gráficos**
- O PIB per capita usa eixo linear; em 500 anos os três primeiros séculos ficam achatados.
- Domínios fixos cortam os casos extremos: expectativa de vida `[40, 95]` e fecundidade `[0, 4]`. A anarquia marca 16 anos e TFR 13.
- Nascimentos e óbitos usam verde e vermelho fixos e ignoram o modo daltônico (`FullStatsPanel.tsx:278-279`).
- Cada gráfico recebe todos os anos; em 2.000 anos são 2.000 pontos por linha.
- Os gráficos do Comparador não têm unidade, formato pt-BR nem rótulo "Ano" no tooltip. A animação reinicia a cada passo.
- A unidade muda entre "US$" e "$".

**Acessibilidade**
- O Diorama, visão padrão, é um canvas só de mouse, sem alternativa textual (`IsometricDioramaView.tsx:715-722`).
- Os marcadores da linha do tempo têm 8×8 px e se distinguem só pela cor.
- A "Crônica" usa `aria-live` e muda a cada ano; em 20x o leitor de tela não para.
- Os atalhos de teclado continuam ativos com o painel de estatísticas expandido.

**Robustez**
- Não há `ErrorBoundary`. Um erro de render deixa a tela em branco.
- O Comparador guarda o retrato de todos os anos sem limite (`ScenarioComparatorView.tsx:341-342`).
- A árvore inteira renderiza a cada ano simulado; não há `React.memo`.
- `firebase.json` não define cabeçalhos de segurança.

Pontos a preservar: `lang="pt-BR"`, foco visível global, foco preso nos 9 diálogos, paleta Okabe-Ito, simulação em worker, Monte Carlo cancelável, carregamento sob demanda dos modos, canvases com `devicePixelRatio`.

### 8.2 Direção proposta

O produto é um instrumento de observação de uma sociedade ao longo de séculos. A interface deve parecer um almanaque de laboratório: números legíveis, pouca decoração, um único destaque por tela. Hoje ela parece um painel de jogo com dez botões coloridos.

**Princípios**
1. Uma pergunta por tela. Simulação responde "o que está acontecendo". Estatísticas responde "por quê". Comparador responde "e se".
2. A cor carrega significado. Azul, âmbar, verde e rosa na barra superior hoje são decoração. Reservar cor para estado (bom, atenção, crítico) e para séries de dados.
3. Texto de leitura com no mínimo 13 px. Rótulo em caixa alta com no mínimo 11 px.
4. Todo número leva unidade e contexto (seta, faixa, referência).

**Tokens (substituem as cores soltas)**

Criar em `src/ui/styles.css`, com `@theme` do Tailwind 4. Tema claro no `:root`, escuro em `.dark`.

```css
:root {
  /* Superfícies: neutros com leve viés para o azul-petróleo do destaque */
  --color-bg: #f4f6f7;
  --color-surface: #ffffff;
  --color-surface-raised: #eef2f3;
  --color-border: #d3dbde;
  --color-text: #14212a;
  --color-text-muted: #4d5f6b;   /* 6,4:1 sobre --color-surface */
  /* Destaque único: ação principal, seleção, ano atual */
  --color-accent: #0b6e7f;
  --color-accent-contrast: #ffffff;
  /* Estado: separado do destaque */
  --color-good: #1d7a4f;
  --color-warn: #a86400;
  --color-bad: #b3324a;
  /* Forma */
  --radius-control: 6px;
  --radius-card: 10px;
  --radius-pill: 999px;
  /* Tipo */
  --font-body: "IBM Plex Sans", ui-sans-serif, system-ui, sans-serif;
  --font-data: "IBM Plex Mono", ui-monospace, monospace;
  --text-label: 11px;  /* caixa alta, espaçado */
  --text-body: 13px;
  --text-strong: 15px;
  --text-title: 20px;
}
.dark {
  --color-bg: #0c1418;
  --color-surface: #131e24;
  --color-surface-raised: #1a2830;
  --color-border: #2a3b45;
  --color-text: #e6edf0;
  --color-text-muted: #9db0ba;   /* 7,9:1 sobre --color-surface */
  --color-accent: #3fb6c8;
  --color-accent-contrast: #06181c;
  --color-good: #4cc38a;
  --color-warn: #e0a030;
  --color-bad: #ef6b85;
}
```

- **Tipografia.** IBM Plex Sans no texto e IBM Plex Mono com `tabular-nums` em todo número (indicadores, eixos, tabelas). Auto-hospedar com `@fontsource`. Remover a referência a Inter.
- **Paleta de dados.** Um arquivo `src/ui/theme/chartPalette.ts` serve Recharts e canvas. Padrão já daltônico (Okabe-Ito), com traço diferente por série. O botão "Daltônico" deixa de existir.
- **Raios.** Três: controle, cartão, pílula.

**Componentes base**

Criar `src/ui/primitives/`: `Button` (primário, secundário, fantasma, perigo), `Modal`, `Popover` (fecha com Esc e clique fora), `Tabs` (setas do teclado, `aria-controls`), `Select`, `Card`, `Badge`, `ScenarioSelect`, `ChartTooltip`, `ScoreBadge`, `Stat`. Trocar as nove cascas de modal e as cinco cópias do seletor.

### 8.3 Propostas por área

**D-01. Barra superior em três grupos**
- Esquerda: nome do app e seletor de cenário (com "Configurar" dentro do mesmo grupo).
- Centro: modos (Simular, Comparar, Monte Carlo).
- Direita: "Intervir" (menu com Decretos, Desafios, Bifurcar), "Relatório" (botão primário) e menu de preferências (tema, suposições, glossário).
- De dez botões para cinco alvos. O único botão preenchido é a ação principal da etapa: "Simular" antes de rodar, "Relatório" ao atingir o horizonte.

**D-02. Faixa de indicadores legível**
- Seis indicadores com rótulo por extenso: População, Renda por pessoa, Desigualdade, Felicidade, Expectativa de vida, Legitimidade. Ambiente entra em telas largas.
- Cada um com valor em Plex Mono 15 px, seta com variação em 10 anos e minigráfico de 40 px.
- A nota fica à direita, maior, com conceito por extenso ("7,4 · Bom") e abre o painel explicativo.
- No celular: faixa com rolagem horizontal, três indicadores visíveis mais a nota.

**D-03. Primeira visita**
- Cartão sobre o palco, com três passos: escolha um cenário, aperte Simular, leia o Relatório. Dispensável.
- Começar sem pessoa selecionada. O painel direito abre em "Resumo": três frases sobre o cenário e o que observar.
- Cada preset ganha uma pergunta-guia. Exemplo para o baseline: "A democracia liberal sustenta bem-estar por um século?".

**D-04. Nota explicada**
- Painel lateral em vez de popover. Contém: definição em uma frase, os seis pilares com barra e peso, a decomposição real (estado final, trajetória, descontos) e o link "Como é calculada".
- Mostrar a penalidade normativa separada, quando houver (S-01).
- Com uma semente só, exibir "uma história possível; rode 20 sementes para ver a faixa".

**D-05. Palco com uma barra só**
- Uma linha: visões (Cidade, Fluxos, Linha do tempo, Mapa) à esquerda; lente de cor e legenda à direita.
- Zoom, mapa de calor e balões aparecem só no Mapa, como controles flutuantes no canto do canvas.
- Dicas das visões reescritas: "Veja a cidade crescer", "Quem migra para onde", "Como a sociedade mudou", "Cada habitante no mapa".
- Rótulos de distrito com detecção de colisão no Mapa.
- Diorama com `role="img"`, resumo textual por distrito e distritos como botões reais sobrepostos.

**D-06. Barra de tempo**
- Ordem fixa: Reproduzir, velocidade, linha do tempo (ocupa o espaço livre), "Ano 100 de 100", menu "mais" (voltar 1 ano, +10 anos, reiniciar, pausar em crise).
- "Bifurcar" sai daqui e vai para "Intervir".
- Marcadores de evento agrupados por faixa de pixels, com forma por tipo (losango, triângulo, círculo) e área de toque de 24 px.
- Abaixo de 1024 px a barra fica fixa no rodapé e nunca quebra em duas linhas.
- Reiniciar e trocar de cenário pedem confirmação quando há anos simulados.

**D-07. Estatísticas**
- Um componente `MetricLineChart` orientado por configuração substitui os cerca de 20 blocos copiados.
- Alternador "Linear | Log" no PIB e na população. Domínio dinâmico com piso e teto mínimos.
- Redução para 300 pontos preservando mínimos e máximos. Seletor de janela: 50 anos, 100 anos, tudo.
- Marcador do ano atual neutro, igual em todo o app.
- Unidade única "US$ 12 mil". Toda formatação por `formatNum`; proibir `.toFixed(` em JSX por regra de lint.
- Os cinco eixos de valores viram cinco gráficos pequenos lado a lado.
- Indicadores ruidosos (expectativa de vida, TFR, mortalidade infantil) exibem média móvel de 10 anos, com o valor anual em linha fina.
- Aviso automático quando a população é menor que 50: "indicadores instáveis com população pequena".

**D-08. Configuração de cenário**
- Título curto: "Configurar cenário". Exportar e importar viram menu próprio.
- Cada controle deslizante ganha uma frase de efeito e a marca do valor do preset no trilho. Exemplo: "Mais repressão: menos protesto agora, menos legitimidade depois".
- Mudar só semente ou duração não renomeia o cenário para "Personalizado".
- No celular o modal ocupa a tela toda.

**D-09. Comparador e Monte Carlo**
- Seletor de visão uma vez só, acima dos dois palcos.
- Tabela de diferenças com unidade correta: pontos percentuais para taxas, variação relativa para moeda.
- Gráficos com eixo numérico, unidade, formato pt-BR e animação desligada.
- Monte Carlo mostra a nota como faixa (p10, mediana, p90) em um gráfico de pontos por cenário. É a visualização que sustenta um ranking.
- "Configurar" fica oculto fora do modo Simular, ou mantém o modo ao aplicar.

**D-10. Celular (abaixo de 768 px)**
- Cabeçalho em uma linha: nome, modo e menu.
- Palco com `55dvh`. Painel direito como folha inferior com as quatro abas.
- Barra de tempo fixa com Reproduzir, velocidade e ano. O resto vai para o menu.
- Alvos de toque de 44 px.

**D-11. Tablet (768 a 1023 px)**
- Hoje cai no layout de celular. Definir: palco em cima, painel embaixo com altura fixa, barra de tempo fixa.

**D-12. Texto**
- Português em tudo: "Reproduzir", "Nota", "Modelo pronto", "Revendo o passado".
- Um termo por conceito: "Lente" (não "Cores"), "Relatório" (não "Resumo & IA"), "Horizonte" (não "Duração"), "Bifurcar".
- Nome comum primeiro, sigla em dica: "Filhos por mulher (TFR)", "Faixa provável (80% dos casos)", "Semente: o mesmo número repete a mesma história".
- Glossário dentro de Suposições.
- Tipos de evento traduzidos na agenda (hoje aparece o `enum` em inglês, `ScenarioConfigModal.tsx:632`).
- O limite de horizonte muda entre telas (2.000 e 1.000 anos) sem aviso. Igualar ou explicar.

**D-13. Acessibilidade**
- Token `--color-text-muted` nos 107 pontos de `text-slate-500`.
- `aria-live="off"` na Crônica durante a reprodução; anunciar ao pausar.
- Diorama respeita `prefers-reduced-motion`, como o Mapa já faz.
- `aria-label` no botão de fechar do popover e no controle deslizante do Comparador. `aria-pressed` nos alternadores do Mapa.
- Contador de modais abertos desliga os atalhos globais.
- Botão primário em tom que dê 4,5:1 com texto de 12 px.

**D-14. Robustez e desempenho**
- `ErrorBoundary` na raiz e por região, com "Recarregar visão".
- Esqueleto de carregamento enquanto o worker não responde.
- Cache LRU de retratos no Comparador, fora do estado.
- `React.memo` em `TopBar`, `TimeControlBar`, `CivilizationStage` e painéis. Estado em dois contextos (tempo e dados).
- Linha do tempo da pessoa buscada só ao pausar ou trocar de pessoa.
- Eventos individuais ficam no worker; o estado guarda só os eventos maiores.
- Camada estática do Mapa desenhada uma vez por zoom; `pan` aplicado com `drawImage`.
- `devicePixelRatio` limitado a 2.
- Estatísticas atualizam a 4 Hz durante a reprodução.

**D-15. Segurança e publicação**
- Cabeçalhos em `firebase.json`: `Content-Security-Policy`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`. Testar a política em produção antes de valer.
- Painel da chave Gemini: orientar a restringir a chave ao domínio publicado (hoje o texto cita `localhost`). Avisar que os fatos da simulação são enviados ao Google.
- Os identificadores de modelo fixos em `geminiNarrator.ts:22-24` precisam de conferência na documentação da API. Listar modelos pela API quando a chave for válida.
- `index.html` sem descrição, favicon, `theme-color` e Open Graph.

**D-16. Divisão dos arquivos grandes**

| Arquivo | Linhas | Divisão |
|---|---:|---|
| `CityMapCanvas.tsx` | 1.585 | `map/drawStatic.ts`, `map/drawPeople.ts`, `map/drawChallengeFx.ts`, `map/useMapCamera.ts`, `MapToolbar`, `MapLegend`, `MapTooltip` |
| `NarrativeSummaryModal.tsx` | 1.106 | Uma seção por arquivo; reutilizar `GeminiKeyPanel` (hoje duplicado) |
| `ScenarioComparatorView.tsx` | 948 | `useComparatorSimulation.ts`, `ComparatorControls`, `OverlayChart`, `DiffTable` |
| `IsometricDioramaView.tsx` | 803 | `diorama/render.ts` puro e componente com eventos |
| `FullStatsPanel.tsx` | 801 | `useStatsSeries.ts`, `MetricLineChart`, `StatsTabs`, `ExpandedStatsModal` |
| `PersonPanel.tsx` | 787 | `PersonSearch`, `PersonHeader`, `PersonCharts`, `PersonDiary`, `PersonRelations` |
| `ScenarioConfigModal.tsx` | 784 | Um arquivo por aba, `ParamSlider`, `useScenarioDraft` |
| `useSimulation.ts` | 546 | `useSimulationCore`, `usePlayback`, `useSelection`, `useInterventions` |
| `App.tsx` | 517 | `SimulationScreen`, `useGlobalShortcuts`, `ModalHost` com um `activeModal` |

### 8.4 Redesign completo da interface

Vale a pena redesenhar. Os problemas da seção 8.1 são de estrutura, não de acabamento: dez controles sem hierarquia, três barras de ferramentas empilhadas e uma nota sem explicação. Ajustar cor e tamanho não resolve.

O protótipo está em `design/prototipo/` deste pacote e em um canvas navegável (link no `LEIA-ME.md`). Abra `simular.html` no navegador. Os números do protótipo são reais: cenário `baseline`, semente 42, Ano 212, e a bateria de 13 sementes.

#### 8.4.1 O que muda na estrutura

| Hoje | Redesign | Motivo |
|---|---|---|
| Três modos: Simulação, Comparador, Monte Carlo | Dois modos: **Simular** e **Comparar** | Monte Carlo é a forma correta de comparar. Vira a aba padrão de Comparar. |
| Modal "Configurar" com 784 linhas | Tela **Novo experimento** em três passos | Configurar é o começo do fluxo, não um desvio. |
| Dez botões na barra superior | Cinco alvos: cenário, modo, Intervir, Relatório, tema | Um único botão preenchido por tela. |
| Popover da nota | Aba **Nota** no painel de leitura | Cabe a decomposição inteira e fecha como qualquer aba. |
| Duas barras de ferramentas no palco | Uma barra: visões à esquerda, lente à direita | Remove controles duplicados. |
| Painel direito abre em uma pessoa aleatória | Abre em **Resumo**, com a pergunta do cenário | A primeira tela diz o que observar. |
| Barra de tempo que quebra em 1024 px | Transporte fixo no rodapé com faixa de regime | Reproduzir fica sempre visível. |
| Botão "Daltônico" | Paleta já segura, com forma por tipo | Acessível por padrão. |

#### 8.4.2 Mapa de telas

```
Novo experimento ──Simular N anos──▶ Simular ──Relatório──▶ Relatório (modal)
       │                               │  ▲
       └──Rodar N sementes──▶ Comparar ◀┘  └── clique no cenário (barra superior)
```

- **Novo experimento** é a primeira tela na primeira visita. Depois, abre pelo seletor de cenário.
- **Simular** é a tela de trabalho.
- **Comparar** tem duas abas: "Ranking por sementes" (padrão) e "Dois cenários lado a lado".
- Decretos, Desafios e Bifurcar ficam no menu **Intervir**. Suposições e glossário ficam no menu de preferências.

Rotas sugeridas, sem biblioteca: estado `screen: 'setup' | 'simulate' | 'compare'` em `App.tsx`, espelhado em `location.hash` (`#/novo`, `#/simular`, `#/comparar`). Isso também serve a F-10.

#### 8.4.3 Tela Simular

Protótipo: `simular.html`, `simular-claro.html`, `simular-aba-nota.html`, `simular-aba-cronica.html`.

Cinco regiões, de cima para baixo. Altura total de 900 px em 1440 px de largura, sem rolagem.

**1. Barra superior (56 px).** Marca, seletor de cenário (nome e semente; leva a Novo experimento), modos ao centro, Intervir, Relatório e tema à direita. `flex-wrap` com `gap: 12px 20px`; em telas estreitas quebra em linhas inteiras, nunca corta.

**2. Faixa de indicadores (cerca de 84 px).** Seis indicadores e a nota. Cada indicador tem três linhas:
- rótulo por extenso em caixa alta de 11 px;
- valor em Plex Mono de 20 px, com unidade curta ao lado e minigráfico de 48 px à direita;
- variação em 10 anos em Plex Mono de 12 px. Verde ou vermelho só quando a direção tem juízo claro (população, renda, desigualdade). Neutro nos demais.

Os indicadores: População, Renda por pessoa, Desigualdade (Gini), Felicidade, Expectativa de vida (média móvel de 10 anos), Legitimidade. A nota fica à direita, em fundo elevado, e abre a aba Nota. Cada célula usa `flex: 1 1 150px` e `white-space: nowrap` no valor.

**3. Palco (flexível).** Cartão com uma barra: abas de visão à esquerda (Cidade, Fluxos, Séculos, Gráficos) e a lente à direita. O rodapé do cartão traz a dica de interação e a legenda da lente. Dica e legenda ficam fora do canvas para não cobrir habitantes.

- "Cidade" substitui "Diorama" e "Mapa 2D" como visão padrão: distritos como cartões, um ponto por habitante, cor pela lente. É a leitura mais direta de "quem mora onde e como está".
- O Diorama 2.5D atual vira opção dentro de Cidade ("Vista 3D"), não a visão padrão. Ele é bonito e pouco legível.
- "Séculos" é a visão "Linha do tempo" atual. "Gráficos" abre as estatísticas no palco, em vez de um painel separado.
- A lente usa a rampa sequencial de cinco passos dos tokens. No tema claro a rampa inverte: mais escuro é mais alto.

**4. Painel de leitura (340 a 400 px).** Quatro abas com alvo de 44 px:
- **Resumo**: pergunta do cenário (o único `h1` da tela), três fatos até o ano atual, composição religiosa em barra empilhada, cartão do último evento com o botão "Por que isso aconteceu" (F-02).
- **Nota**: valor e conceito, uma frase de definição, três caixas (estado final, trajetória, descontos), seis pilares com peso e barra, aviso de semente única com botão para Comparar, aviso de modelo de brinquedo (F-09).
- **Crônica**: eventos maiores com ano, forma do tipo e uma frase. Fala só ao pausar (D-13).
- **Pessoas**: busca e estado vazio. Com alguém selecionado, mostra o `PersonPanel` atual, dividido conforme D-16.

**5. Transporte (cerca de 76 px).** Reproduzir (44 px, redondo, preenchido), velocidade (1×, 5×, 20×), linha do tempo, "Ano 212 de 500" e menu de mais controles.
- A linha do tempo tem três camadas: marcadores de evento em cima, faixa de regime no meio, escala de anos embaixo.
- A faixa de regime mostra o nome do regime de cada período (F-08). Hoje é uma faixa só; depois do Pacote D passa a ter segmentos.
- Marcadores com forma por tipo: triângulo para seca, losango para crise econômica, círculo para pandemia, quadrado para troca de regime. Agrupar marcadores que caem no mesmo intervalo de 0,5% da largura.
- Quando o ano mostrado é menor que o simulado, aparece "Revendo o passado" em âmbar.

#### 8.4.4 Tela Comparar

Protótipo: `comparar.html`, `comparar-claro.html`.

- Título em forma de pergunta: "Qual cenário vai melhor, e com que certeza?".
- Tabela real (`<table>`) com seis colunas: posição, cenário, faixa da nota (0 a 10), mediana, mínimo e máximo, sementes com troca de regime.
- A coluna de faixa desenha a barra do pior ao melhor resultado e um ponto na mediana, sobre uma grade de 2 em 2 pontos. É o gráfico que sustenta um ranking (S-07, F-01).
- Selo "Empate técnico" quando as faixas de dois cenários vizinhos se sobrepõem. Selo "Depende da semente" quando a faixa passa de 2,5 pontos.
- Coluna lateral: sementes, horizonte, perfil de pesos (Equilibrado, Bem-estar, Liberdade, Sustentabilidade; S-09), botão de rodar, "Como ler" e contadores da rodada (extinções, trocas de regime).
- A tabela rola na horizontal dentro do cartão quando a tela é estreita. A coluna lateral desce para baixo.
- Estado "rodando": barra de progresso com "cenário 7 de 12, semente 3 de 13" e botão Cancelar. O worker atual já cancela.

A aba "Dois cenários lado a lado" mantém o comparador atual, com as correções de D-09.

#### 8.4.5 Tela Novo experimento

Protótipo: `novo-experimento.html`, `novo-experimento-claro.html`.

Três colunas numeradas, lidas da esquerda para a direita.

1. **Escolha a pergunta.** Seis cartões com a pergunta em destaque e o regime embaixo. O botão "Ver os 22 modelos prontos" abre a lista completa, agrupada por `categoryPt`. Cada preset ganha o campo `questionPt` em `presets.ts`.
2. **Ajuste o que quiser.** Quatro seletores (Governo, Economia, Religião e Estado, Ambiente) e os controles do módulo de governo. Cada controle mostra: nome, valor atual, marca do valor do modelo no trilho, texto "modelo 25%" e uma frase de efeito. O valor fica âmbar quando difere do modelo.
3. **Rode.** Nome do cenário ("Democracia liberal" ou "Cenário próprio, 2 controles alterados"), semente, horizonte, desafios agendados, botão principal "Simular 500 anos" e botão secundário "Rodar 13 sementes e comparar".

Regras:
- Mudar só semente ou horizonte não muda o nome do cenário.
- Importar e exportar ficam em um botão na barra superior desta tela.
- As frases de efeito vivem em um arquivo só (`src/ui/copy/paramEffects.ts`). Depois do Pacote E, o teste de parâmetros mortos garante que cada frase descreve um efeito que existe.

#### 8.4.6 Celular

Protótipo: `celular.html` (390 × 844).

- Cabeçalho de 56 px: marca, nome do cenário, tema e menu. O menu leva a Comparar, Intervir e Relatório.
- Faixa de indicadores com rolagem horizontal. A nota vem primeiro. O corte do terceiro cartão indica que há mais.
- Palco ocupa o espaço que sobra. Visão e lente são botões flutuantes de 44 px.
- Painel de leitura como folha inferior, com as mesmas quatro abas. Arrastar para cima expande.
- Transporte fixo de 76 px: Reproduzir, velocidade e ano com linha do tempo.

Tablet (768 a 1023 px) usa o layout de mesa com o painel de leitura abaixo do palco. O `flex-wrap` do protótipo já faz isso.

#### 8.4.7 Componentes novos

Criar em `src/ui/primitives/` e `src/ui/components/`. Nenhum componente recebe cor por prop: tudo vem dos tokens.

| Componente | Props principais | Onde aparece |
|---|---|---|
| `Button` | `variant: 'primary' \| 'secondary' \| 'ghost' \| 'danger'`, `size: 'md' \| 'touch'` | Todo o app |
| `Tabs` | `items`, `value`, `onChange`, `ariaLabel` | Painel de leitura, visões, Comparar |
| `Stat` | `label`, `value`, `unit?`, `delta?`, `tone?`, `series?` | Faixa de indicadores |
| `ScoreBadge` | `score`, `gradePt`, `seeds`, `onOpen` | Faixa de indicadores, Comparar |
| `PillarBar` | `labelPt`, `weight`, `score` | Aba Nota |
| `RangeBar` | `min`, `median`, `max`, `domain: [0, 10]` | Comparar |
| `Timeline` | `years`, `current`, `simulated`, `regimes`, `events`, `onSeek` | Transporte |
| `EventMark` | `type` | Linha do tempo, Crônica |
| `DistrictMap` | `districts`, `people`, `lens`, `onSelectPerson` | Palco |
| `ParamSlider` | `labelPt`, `value`, `presetValue`, `effectPt`, `onChange` | Novo experimento |
| `QuestionCard` | `questionPt`, `subtitlePt`, `selected`, `onSelect` | Novo experimento |
| `Modal`, `Popover`, `Select`, `Card`, `Badge` | Fecham com Esc e clique fora | Todo o app |

`Timeline` e `DistrictMap` usam `role="slider"` e botões reais por habitante ou por distrito. O canvas continua para desenhar; a camada de acessibilidade fica em HTML por cima.

#### 8.4.8 Estados que cada tela precisa ter

| Estado | Simular | Comparar | Novo experimento |
|---|---|---|---|
| Vazio | Ano 0, sem pessoa selecionada, Resumo com a pergunta | "Escolha os cenários e rode" | Primeiro cartão selecionado |
| Carregando | Esqueleto no palco enquanto o worker responde | Progresso com cancelar | Não se aplica |
| Erro | `ErrorBoundary` por região, "Recarregar visão" | Mensagem por cenário que falhou | Erro de importação, campo a campo |
| Extinção | Faixa vermelha no transporte a partir do ano do fim; Resumo explica a causa | Selo "Extinto no Ano N" na linha | Não se aplica |
| População pequena | Aviso "indicadores instáveis" abaixo de 50 habitantes | Idem, no selo | Não se aplica |
| Horizonte atingido | "Relatório" vira o botão preenchido | Não se aplica | Não se aplica |

Extinção hoje nunca acontece (seção 4.2). O estado precisa existir antes do Pacote C, que a torna possível.

#### 8.4.9 Do arquivo atual para o novo

| Arquivo atual | Destino |
|---|---|
| `TopBar.tsx` | `layout/AppHeader.tsx`, com `ScenarioChip`, `ModeNav`, `InterveneMenu` |
| Faixa de indicadores dentro de `App.tsx` | `layout/IndicatorStrip.tsx` com `Stat` e `ScoreBadge` |
| `views/` (`CivilizationStage`, `IsometricDioramaView`, `CityMapCanvas`) | `stage/Stage.tsx`, `stage/DistrictMap.tsx`; o diorama vira `stage/Diorama3D.tsx` opcional |
| `PersonPanel.tsx`, `EventsHighlightsPanel.tsx`, `LeadersLineagesPanel.tsx` | `reading/ReadingPanel.tsx` com `SummaryTab`, `ScoreTab`, `ChronicleTab`, `PeopleTab` |
| `TimeControlBar.tsx` | `transport/Transport.tsx` com `Timeline` e `EventMark` |
| `scenarios/ScenarioConfigModal.tsx` | `screens/SetupScreen.tsx` com `QuestionCard` e `ParamSlider` |
| `ScenarioComparatorView.tsx` e a tela de Monte Carlo | `screens/CompareScreen.tsx` com `RankingTable`, `RangeBar`, `SideBySide` |
| `stats/FullStatsPanel.tsx` | `stage/ChartsView.tsx` com `MetricLineChart` |
| `styles.css` | Recebe `design/tokens.css` no topo |

Confira os nomes reais em `src/ui/components/` antes de mover. Mova um arquivo por commit.

#### 8.4.10 O que o protótipo não cobre

- Os HTML são estáticos. Abas, tema e controles deslizantes funcionam só no canvas.
- As visões Fluxos, Séculos e Gráficos não foram desenhadas. Mantêm o conteúdo atual dentro do novo palco.
- Relatório, Decretos, Desafios, Bifurcar e Suposições não foram redesenhados. Recebem só a casca nova (`Modal`) e os tokens.
- A aba Pessoas com alguém selecionado não foi desenhada.
- As frases de efeito dos controles foram escritas a partir da leitura do motor. Confira cada uma contra o teste de parâmetros mortos.
- O estado de extinção e o de carregamento estão só descritos, não desenhados.
- Não houve teste com usuário nem com leitor de tela.

## 9. Funcionalidades novas

Ordenadas por valor para o propósito do app.

- **F-01. Ranking com incerteza.** Tela que roda N sementes para vários cenários e mostra a nota como faixa. Marca empates técnicos. Substitui a leitura de ranking por uma semente.
- **F-02. Painel "Por que isso aconteceu".** Em cada troca de regime, extinção ou colapso, listar os três fatores que mais pesaram, com os valores. O motor já tem `causalBreakdown`; falta ligar ao evento.
- **F-03. Livro-razão visível.** Aba de Economia com o fluxo anual: impostos, transferências, investimento, perdas. Depende de M-12. Dá credibilidade ao modelo.
- **F-04. Análise de sensibilidade.** Escolher um parâmetro, varrer cinco valores e ver a curva da nota e de dois indicadores. Mostra ao usuário quais controles importam.
- **F-05. População aberta opcional.** Imigração e emigração por cenário (M-05). Sem isso, 100 pessoas fechadas por 500 anos são um experimento de deriva genética.
- **F-06. Pesos do score ajustáveis** (S-09).
- **F-07. Modo validação.** Tela que compara o Ano 0 e o Ano 50 do baseline com referências reais (expectativa de vida, TFR, Gini, mortalidade infantil, razão capital/produto) e mostra o desvio. Vira teste automatizado.
- **F-08. Linha do tempo de regimes.** Faixa colorida sob a linha do tempo com o regime de cada período. Hoje, depois de M-01, isso passa a ter conteúdo.
- **F-09. Aviso de modelo de brinquedo em contexto.** Hoje fica no README e em Suposições. Mostrar junto da nota e no relatório exportado.
- **F-10. Compartilhar cenário por link.** Cenário e semente codificados na URL. Não exige armazenamento.

## 10. Plano de desenvolvimento no Antigravity

Dez pacotes, de A a J. Cada pacote tem um prompt pronto em `prompts/`. Cole `prompts/00-CONTEXTO.md` uma vez por conversa e depois o prompt do pacote.

### 10.1 Regras de trabalho

1. Um pacote por vez, em um branch próprio: `refino/a-rede-de-seguranca`, `refino/b-economia` e assim por diante.
2. Um item (M-xx, S-xx, D-xx, F-xx) por commit. A mensagem começa com o código do item.
3. Ao fim de cada item, rodar `npm.cmd run typecheck` e `npm.cmd test`. Ao fim de cada pacote, rodar a bateria.
4. Todo item de motor entra com um teste que falha antes e passa depois.
5. Nenhum teste é apagado ou afrouxado para passar. Teste de calibração que fixa número exato vira faixa.
6. Nenhuma regra nova por `id` de regime, economia ou ambiente. Comportamento vem de parâmetro (M-28).
7. Determinismo é inegociável: sem `Math.random` e sem `Date` em `src/engine`.
8. O agente para e pede revisão nos pontos marcados como "Revisão humana".

### 10.2 Ordem e dependências

| Pacote | Conteúdo | Depende de | Tamanho | Muda resultado da simulação |
|---|---|---|---|---|
| A | Rede de segurança | nada | pequeno | não |
| B | Economia que fecha | A | grande | sim |
| C | Demografia sem termostato | A, B | grande | sim |
| D | Política viva | A, C | grande | sim |
| E | Módulos e acabamento do motor | B, C, D | médio | sim |
| F | Score | B a E | médio | sim (só a nota) |
| G | Base de design | A | médio | não |
| H | Telas do redesign | G | grande | não |
| I | Acessibilidade, desempenho, publicação | H | médio | não |
| J | Funcionalidades | F, H | médio | não |

Os pacotes G, H e I não dependem do motor. Duas trilhas podem andar em paralelo: motor (B a F) e interface (G a I). O pacote J junta as duas.

"Tamanho" é esforço relativo, não prazo. Não há estimativa em dias: depende de quanto o agente acerta de primeira.

### 10.3 Pacote A — Rede de segurança

**Objetivo:** medir antes de mexer. Nada aqui muda o resultado da simulação.

**Tarefas**
1. Copiar `scripts/battery-scenarios.ts`, `scripts/run-battery.ts` e `scripts/check-acceptance.ts` deste pacote para `scripts/` do repositório.
2. Copiar `tests/refinementTargets.test.ts` para `tests/`.
3. Adicionar ao `package.json`: `"battery": "vite-node scripts/run-battery.ts --"` e `"battery:check": "vite-node scripts/check-acceptance.ts --"`. Adicionar `vite-node` às dependências de desenvolvimento.
4. Rodar `npm.cmd run battery -- --seeds 1-12,42 --years 500 --out battery/linha-de-base.csv`. Guardar o CSV no repositório. É a linha de base.
5. Rodar `npm.cmd run battery:check -- battery/linha-de-base.csv` e colar a saída em `docs/linha-de-base.md`. Hoje nenhum dos 16 critérios passa; o resultado esperado está em `dados/aceite-linha-de-base.txt`.
6. Criar `tests/ledger.test.ts` com `it.todo` para as identidades de M-12.
7. `ErrorBoundary` na raiz e por região (palco, painel, estatísticas), com "Recarregar visão".
8. Validar a importação de JSON campo a campo, com faixa (M-36).
9. Limitar o cache de retratos do Comparador com o `lruCache.ts` que já existe.
10. Corrigir a especificação conforme a seção 5.

**Aceite:** `npm.cmd test` passa, com os seis testes-alvo marcados como falha esperada. O CSV da linha de base bate com `dados/bateria-13-sementes.csv` deste pacote, coluna a coluna, exceto `ms`.

**Revisão humana:** conferir que a linha de base bate. Se não bater, o repositório mudou depois do commit `9ef27df` e os números deste documento precisam ser refeitos.

### 10.4 Pacote B — Economia que fecha

**Objetivo:** o PIB responde ao cenário e o dinheiro não aparece nem some.

**Ordem dos itens:** M-12, M-11, M-14, M-13, M-17.

**Tarefas**
1. **M-12.** Criar `src/engine/ledger.ts` com as contas do ano: produção, salários, impostos, transferências, investimento, depreciação, herança, perdas. Trocar `it.todo` por testes reais em `tests/ledger.test.ts`: `Σ entradas = Σ saídas` em todo ano de 200 anos, em 5 cenários.
2. **M-11.** Calibrar o Ano 0 uma vez, contra o regime de referência (`baseline`, ambiente `balanced`). Os outros cenários usam o mesmo fator. `productiveEfficiency`, `foodMultiplier`, tecnologia e capital do ambiente passam a ter efeito no Ano 0.
3. **M-14.** Um estoque de capital só, com razão capital/produto entre 2 e 5 no Ano 0.
4. **M-13.** O orçamento público vem do imposto arrecadado. Remover o orçamento de 18% do PIB com imposto zero.
5. **M-17.** Remover o Gini por decreto do planejamento central. A compressão salarial vira parâmetro, com custo em produtividade.
6. Recalibrar o Ano 0 do `baseline`: PIB per capita perto de US$ 7,9 mil, Gini de renda entre 0,45 e 0,55.
7. Reescrever os trechos de `longHorizonCalibration.test.ts` que fixam número exato de economia. Usar faixas.

**Testes-alvo que devem virar:** "M-11: o PIB do Ano 0 depende do sistema econômico" e "M-17: o planejamento central não termina com Gini de renda abaixo de 0,15". Trocar `it.fails` por `it`.

**Aceite:** critério "PIB per capita do Ano 0 varia entre cenários" passa em `battery:check`. `ledger.test.ts` passa. Razão capital/produto do `baseline` entre 2 e 5 no Ano 0 e no Ano 100.

**Revisão humana:** antes de M-11, conferir o achado com um teste (o salto de PIB na troca de regime foi inferido por leitura; ver seção 11). Depois do pacote, comparar o ranking da bateria com a linha de base e ler as dez maiores mudanças de nota.

**Risco:** recalibrar muda todos os números. Rode a bateria antes e depois e guarde os dois CSV.

### 10.5 Pacote C — Demografia sem termostato

**Objetivo:** a população pode crescer, encolher e acabar.

**Ordem dos itens:** M-07, M-05, M-06, M-08, M-09, M-10.

**Tarefas**
1. **M-07.** Estrutura familiar da coorte inicial: casais e filhos coerentes com as idades do arquivo `humanidade_100.json`.
2. **M-05.** Remover o resgate de fecundidade abaixo de 88 habitantes (`demography.ts:600-616`) e o teto populacional por multiplicador. No lugar: capacidade de suporte pela oferta de alimento e moradia.
3. Tratar a extinção: `civilizationEnded` com ano e causa, e o estado de tela da seção 8.4.8.
4. **M-06.** Fecundidade ligada a escolaridade, renda e mortalidade infantil.
5. **M-08, M-09, M-10.** Mortalidade por faixa etária e por causa, com medicina endógena. Remover `mortalityCalibrationMultiplier`.
6. Recalibrar o Ano 0 do `baseline`: expectativa de vida perto de 72 anos e 2,3 filhos por mulher.

**Aceite:** critérios "Pelo menos um cenário se extingue" e "Expectativa de vida não salta mais de 10 anos" passam. Mortalidade infantil do `baseline` acima de zero em pelo menos 60% dos anos.

**Revisão humana:** olhar as curvas de população dos 30 cenários lado a lado. Extinção em cenário benigno (`baseline`, `social_democracy`) em mais de 1 de 20 sementes é sinal de erro, não de realismo.

**Risco:** com 100 habitantes, a extinção por acaso é frequente. Se ela dominar, o item F-05 (população aberta) deixa de ser opcional.

### 10.6 Pacote D — Política viva

**Objetivo:** regimes caem, anarquia vira Estado, eleição tem disputa.

**Ordem dos itens:** M-22, M-02, M-01, M-03, M-04, M-21.

**Tarefas**
1. **M-22.** Substreams do PRNG por módulo (demografia, economia, política, eventos). Sem isso, qualquer mudança em um módulo embaralha os outros e o Fork perde sentido.
2. **M-02.** Valores da população com reação contrária e ruído entre gerações. Hoje convergem para o regime.
3. **M-01.** Troca de regime por risco anual contínuo, função de legitimidade, repressão, fome e desigualdade. Remover o limiar fixo de 0,35.
4. **M-03.** Formação de Estado a partir da anarquia.
5. **M-04.** Eleições com mais de um candidato e alternância.
6. **M-21.** Custo de transição e crise de sucessão.

**Testes-alvo que devem virar:** "M-02: a população da anarquia não converge para autoridade máxima" e "M-01: a autocracia troca de regime mais de uma vez em 500 anos".

**Aceite:** critérios "Regime instável troca de 3 a 10 vezes", "Há troca de regime depois do Ano 50" e "Anarquia não termina com authority acima de +0,8" passam. Democracias estáveis trocam no máximo uma vez em 500 anos, na mediana.

**Revisão humana:** ler a crônica de três sementes da autocracia e da anarquia. As trocas precisam ter causa legível.

**Risco:** instabilidade demais. Se a mediana de trocas passar de 10, o risco anual está alto.

### 10.7 Pacote E — Módulos e acabamento do motor

**Objetivo:** cada módulo faz o que o nome diz.

**Ordem dos itens:** M-28 primeiro, depois M-15, M-16, M-18, M-19, M-20, depois M-23 a M-27 e M-29 a M-35.

**Tarefas**
1. **M-28.** Trocar as cerca de 49 comparações por `id` por parâmetros do módulo. Fazer antes dos outros: reduz o que cada item seguinte precisa tocar.
2. Itens P1 de módulo: crescimento sensível ao regime (M-15), inflação (M-16), ambiente como estoque (M-18), religião (M-19), desafios e decretos (M-20).
3. Itens P2, na ordem da seção 6.
4. Criar `tests/deadParams.test.ts`: para cada parâmetro numérico de `GovernmentModule`, `EconomicSystemModule` e `ReligiousPolicyModule`, mudar só ele em ±30% e exigir variação acima de 5% em pelo menos um indicador em 100 anos, na mediana de 5 sementes.

**Aceite:** `deadParams.test.ts` passa ou lista os parâmetros removidos de propósito. Critérios "Nenhum cenário termina com o ambiente no piso" e "O eixo nationalism passa de 0,15 na mediana das execuções" passam (ou o eixo foi removido, conforme M-35). Nenhuma ocorrência de `.id ===` em `src/engine` fora de `institutions.ts`.

**Revisão humana:** decidir M-35 (dar função ao eixo `nationalism` ou remover) e M-16 (inflação de verdade ou renomear o índice).

### 10.8 Pacote F — Score

**Objetivo:** a nota mede o que diz medir e vem com incerteza.

**Ordem dos itens:** S-01, S-02, S-03, S-04, S-05, S-06, S-08, S-09, S-07.

**Tarefas**
1. S-01 a S-06 em `src/engine/scoring.ts`, um por commit, cada um com teste.
2. S-08: renomear para "Nota do ano" e "Nota do cenário" em todo o app.
3. S-09: pesos como parâmetro de `computeScenarioScore`, com três perfis prontos.
4. S-07: função `scoreAcrossSeeds(scenario, seeds, years)` que devolve mediana, p10 e p90. É a base da tela Comparar.

**Testes-alvo que devem virar:** "S-03: a catástrofe composta não melhora a nota" e "S-04: o comunismo utópico não vence a social-democracia só por parâmetro declarado".

**Aceite:** todos os critérios de `battery:check` passam com 20 sementes. Liberdade percebida aparece em um pilar só.

**Revisão humana:** os pesos são juízo de valor. Ler o ranking nos três perfis e confirmar que a ordem muda de forma defensável.

### 10.9 Pacote G — Base de design

**Objetivo:** tokens, fontes e componentes base. Nenhuma tela muda de estrutura.

**Tarefas**
1. Copiar `design/tokens.css` para o topo de `src/ui/styles.css`.
2. Instalar `@fontsource/ibm-plex-sans` (400, 500, 600) e `@fontsource/ibm-plex-mono` (400, 500). Importar em `main.tsx`. Remover a referência a Inter.
3. Copiar `design/chartPalette.ts` para `src/ui/theme/chartPalette.ts`. Trocar `utils/colors.ts` por ele nos gráficos e no canvas.
4. Tema: classe `dark` no `<html>`, valor inicial por `prefers-color-scheme`, escolha guardada em `localStorage`.
5. Criar `src/ui/primitives/`: `Button`, `Tabs`, `Modal`, `Popover`, `Select`, `Card`, `Badge`. `Modal` reutiliza `useAccessibleModal`.
6. Trocar as nove cascas de modal por `Modal`. Trocar as cinco cópias do seletor de cenário por um componente.
7. Substituir cores soltas por tokens, um arquivo por commit. Começar por `text-slate-500` (107 ocorrências), que vira `text-muted`.
8. Regra de lint: proibir cor hexadecimal e `.toFixed(` em `src/ui/**/*.tsx`, exceto em `theme/`.

**Aceite:** nenhuma cor hexadecimal em `src/ui/components`. Os dois temas legíveis em todas as telas atuais. Popover da nota fecha com Esc e com clique fora. Texto de leitura com 13 px ou mais.

**Revisão humana:** abrir o app nos dois temas e comparar com `design/prototipo/simular.html` e `simular-claro.html`. Só cor e tipo devem ter mudado.

### 10.10 Pacote H — Telas do redesign

**Objetivo:** aplicar a seção 8.4. Cinco etapas, cada uma entregável sozinha.

**H1. Casca.** Barra superior (D-01), faixa de indicadores (D-02) e transporte (D-06), com `Stat`, `ScoreBadge`, `Timeline` e `EventMark`. Referência: `simular.html`. Aceite: em 1024 px nada corta nem se sobrepõe; em 375 px o botão Reproduzir está visível.

**H2. Palco e painel de leitura.** Uma barra no palco (D-05), `DistrictMap` como visão padrão, painel com as abas Resumo, Nota, Crônica e Pessoas (D-03, D-04). Referência: `simular.html`, `simular-aba-nota.html`, `simular-aba-cronica.html`. Aceite: o app abre sem pessoa selecionada; a aba Nota mostra a decomposição real de `computeScenarioScore`.

**H3. Novo experimento.** Tela no lugar do modal (D-08), com `QuestionCard` e `ParamSlider`. Campo `questionPt` nos 22 presets. Referência: `novo-experimento.html`. Aceite: mudar só a semente não renomeia o cenário; trocar de cenário com anos simulados pede confirmação.

**H4. Comparar.** Tela única com as abas "Ranking por sementes" e "Dois cenários lado a lado" (D-09), `RankingTable` e `RangeBar`. Usa `scoreAcrossSeeds` do Pacote F; antes dele, usa a função atual de Monte Carlo. Referência: `comparar.html`. Aceite: a tabela é um `<table>` com cabeçalhos; faixas sobrepostas recebem o selo "Empate técnico".

**H5. Celular e tablet.** Layouts de D-10 e D-11. Referência: `celular.html`. Aceite: alvos de toque de 44 px; sem rolagem horizontal da página em 375 px.

Em todas as etapas, aplicar D-07 (gráficos) e D-12 (texto) nos arquivos tocados.

**Revisão humana:** ao fim de cada etapa, comparar a tela com o HTML de referência em 1440 px, 1024 px e 375 px, nos dois temas. Usar `checklists/REVISAO.md`.

**Risco:** o Diorama 2.5D sai da posição de visão padrão. Se você preferir mantê-lo, a etapa H2 troca só a barra e o painel.

### 10.11 Pacote I — Acessibilidade, desempenho e publicação

**Itens:** D-13, D-14, D-15, D-16.

**Tarefas**
1. D-16 primeiro: dividir os arquivos grandes conforme a tabela da seção 8.3. Um arquivo por commit, sem mudar comportamento.
2. D-13: camada de acessibilidade do palco, `aria-live` da Crônica, atalhos desligados com modal aberto.
3. D-14: `React.memo`, dois contextos (tempo e dados), redução para 300 pontos nos gráficos, `devicePixelRatio` limitado a 2.
4. D-15: cabeçalhos de segurança em `firebase.json`, texto do painel da chave Gemini, `index.html` com descrição, favicon e Open Graph.

**Aceite:** navegação completa por teclado na tela Simular. Reprodução em 20× sem queda perceptível com 2.000 habitantes. `Content-Security-Policy` testada em um canal de pré-visualização do Firebase antes de valer em produção.

**Revisão humana:** a política de segurança de conteúdo pode quebrar a chamada ao Gemini. Testar a narração com a política ativa.

### 10.12 Pacote J — Funcionalidades

**Ordem:** F-01, F-02, F-08, F-09, depois F-06, F-10, F-03, F-04, F-07, F-05.

- F-01, F-06 e F-08 já têm lugar no redesign (Comparar, perfil de pesos, faixa de regime). O pacote liga os dados.
- F-02 liga `causalBreakdown` ao botão "Por que isso aconteceu".
- F-10 usa as rotas por `location.hash` da seção 8.4.2.
- F-05 sobe de prioridade se a extinção por acaso dominar depois do Pacote C.

**Aceite:** cada funcionalidade com um teste e um estado vazio.

### 10.13 Critério de aceite global

Rodar com 20 sementes:

```
npm.cmd run battery -- --seeds 1-20 --years 500 --out battery/final.csv
npm.cmd run battery:check -- battery/final.csv
```

Os 16 critérios de `check-acceptance.ts` passam. Além deles:
- `Σ entradas = Σ saídas` no livro-razão (`ledger.test.ts`).
- Cada parâmetro de preset, alterado sozinho, muda pelo menos um indicador em mais de 5% em 100 anos (`deadParams.test.ts`).
- Nenhum `it.fails` restante em `refinementTargets.test.ts`.
- `npm.cmd run typecheck`, `npm.cmd test` e `npm.cmd run build` passam.

### 10.14 Como revisar no Antigravity

1. Peça ao agente o plano do pacote antes de qualquer edição. Compare com as tarefas desta seção.
2. Revise o diff item a item. Um commit que toca mais de um item volta.
3. Em pacotes de motor, peça o CSV da bateria antes e depois e a lista das dez maiores mudanças de nota.
4. Em pacotes de interface, peça capturas em 1440 px, 1024 px e 375 px, nos dois temas.
5. Use `checklists/REVISAO.md` ao fim de cada pacote.

## 11. Limites desta análise

- **Sementes.** A série completa é da semente 42. As outras 12 sementes guardaram o Ano 0, o Ano 500, a nota e os eventos de regime. Os números das seções 4.2 a 4.4 são da semente 42.
- **Itens inferidos.** Alguns achados vieram de leitura de código e de contas à mão, sem execução dedicada: o salto de PIB na troca de regime (M-11), a razão riqueza/renda de longo prazo (M-14), o salto de capital por herança sem herdeiro (M-12) e o tamanho do efeito do PRNG único sobre o Fork (M-22). Confirme com um teste antes de corrigir.
- **Números de linha.** Referem-se ao commit `9ef27df` e mudam a cada edição.
- **Design.** A inspeção cobriu 1024 px e 375 px no app publicado. Leitor de tela, teclado ponta a ponta e medição de desempenho não foram executados. Os contrastes foram calculados a partir dos valores do Tailwind.
- **Modais não abertos.** Decretos, Desafios, Bifurcar, Relatório e Suposições foram avaliados pelo código, não na tela.
- **Gemini.** A narração por API não foi testada. Os identificadores de modelo não foram conferidos.
- **Referências reais.** Os valores de comparação (Gini soviético, razão capital/produto, mortalidade infantil mundial, gradiente de fecundidade por escolaridade) são ordens de grandeza conhecidas, citadas de memória. Confira as fontes antes de usá-los como alvo de calibração.

## 12. Arquivos do pacote

Este documento faz parte de uma pasta. Copie a pasta inteira para `docs/refinamento/` no repositório. O `LEIA-ME.md` traz o passo a passo.

| Caminho | Conteúdo | Uso |
|---|---|---|
| `LEIA-ME.md` | Como usar o pacote | Leia primeiro |
| `REFINAMENTO-HUMANITY-SANDBOX.md` | Este documento | Fonte de cada item |
| `AGENTS.md` | Regras do agente | Raiz do repositório |
| `prompts/00-CONTEXTO.md` | Contexto e regras | Uma vez por conversa |
| `prompts/A-…` a `J-…` | Um prompt por pacote | Um por vez, em ordem |
| `scripts/battery-scenarios.ts` | Os 30 cenários da bateria | `scripts/` do repositório |
| `scripts/run-battery.ts` | Bateria sem interface, saída em CSV | `scripts/` do repositório |
| `scripts/check-acceptance.ts` | 16 critérios de aceite sobre o CSV | `scripts/` do repositório |
| `tests/refinementTargets.test.ts` | Seis testes-alvo e dois de determinismo | `tests/` do repositório |
| `design/tokens.css` | Tokens dos dois temas | Topo de `src/ui/styles.css` |
| `design/chartPalette.ts` | Paleta de dados | `src/ui/theme/` |
| `design/prototipo/*.html` | Nove telas de referência | Abrir no navegador |
| `dados/bateria-13-sementes.csv` | 390 execuções do motor atual | Linha de base |
| `dados/aceite-linha-de-base.txt` | Saída de `check-acceptance.ts` hoje | Ponto de partida |
| `dados/ranking-13-sementes.md` | Ranking resumido | Leitura |
| `dados/serie-baseline-semente-42.csv` | Série anual do `baseline` | Números do protótipo |
| `checklists/REVISAO.md` | Lista de revisão por pacote | Ao fim de cada pacote |

Os scripts e o arquivo de testes foram executados contra o commit `9ef27df`. O restante é especificação.
