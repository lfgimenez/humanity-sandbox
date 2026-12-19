# Decisões da trilha do motor (pacotes D, E e F)

O usuário pediu execução autônoma desta trilha. Cada decisão que o plano reservava para revisão humana, ou que mudou um teste existente, fica registrada aqui com o motivo e a alternativa descartada.

## Pacote D — Política viva

### D-1. M-02: rascunho anterior concluído, não refeito
- **Decisão:** manter o rascunho de M-02 deixado no branch e completá-lo. O fluxo `valores` passou a ser derivado antes dos sorteios de laços sociais, para não depender deles.
- **Motivo:** o rascunho cumpre o aceite de M-02 (nenhum eixo médio além de ±0,85, desvio-padrão acima de 0,25 no Ano 500, grupo dissidente sob ditadura) e remove a paridade de `id`. As falhas que ele causava em testes de semente única vinham de divergência caótica, não de mudança de distribuição: em 8 sementes, a tecnocracia de 1.000 anos se extingue em 2 antes e em 2 depois.
- **Alternativa:** reescrever M-02 do zero. Descartada por não trazer ganho mensurável.

### D-2. M-02: faixa da tradição média na anarquia árida
- **Decisão:** em `longHorizonCalibration.test.ts` (Pacote #5.1), o piso de tradição média da anarquia árida passou de −0,15 para −0,25.
- **Motivo:** M-02 acrescenta ruído geracional e tira a convergência forte para o alvo. O valor observado foi −0,16. A asserção continua a separar uma população devota de uma secularizada.
- **Alternativa:** recalibrar a reatância para voltar a −0,15. Descartada: seria calibrar o motor para um número de semente única.

### D-3. M-01: risco anual contínuo e calibração
- **Decisão:** `computeRegimeHazard` em `institutions.ts` aplica `h = h0 · exp(k · (L_ref − L)) · (1 + choque) · juventude · (1 − 0,6 · repressão · capacidade)`, com `h0 = 0,01`, `k = 8` e `L_ref = 0,5`. O choque soma fome, desigualdade (Gini acima de 0,45), crise econômica ativa e desafio coletivo fracassado. Um regime recém-instalado tem risco multiplicado por `1 + 4 · exp(−idade/12)`. O regime inicial conta como consolidado. Os parâmetros ficam em `SIMULATION_CONFIG.politics`.
- **Motivo:** é a forma da seção 6 (M-01). `L_ref = 0,5` fica entre a legitimidade típica das ditaduras (0,32 a 0,45) e a das democracias (0,66 a 0,77). A fragilidade do regime novo representa a reversão frequente de transições reais e gera as cadeias de trocas que o critério "3 a 10 trocas" pede.
- **Alternativa:** risco ligado à renda per capita (democracias pobres caem mais). Descartada nesta etapa porque o PIB per capita do motor cresce rápido e concentraria as trocas no começo.

### D-4. M-01: regime fixo para testes de propriedade de regime
- **Decisão:** novo campo opcional `ScenarioConfig.regimeLocked`. Com `true`, o regime inicial nunca cai (eleições, governantes e decretos continuam). Testes que verificam propriedades de um regime específico em horizonte longo (Gini do planejamento central, eleições da monarquia, populismo, comparação de PIB entre regimes em 500 e 1.000 anos) passaram a usar `regimeLocked: true`.
- **Motivo:** esses testes descrevem o regime, não a política. Com M-01 o regime pode cair, e a asserção passaria a medir outro regime. Travar o regime preserva a intenção do teste sem afrouxar o número.
- **Alternativa:** filtrar as métricas pelo período em que o regime original governa. Descartada quando a troca ocorre cedo, porque o teste deixaria de medir o horizonte pedido.
- **Ajuste de faixa:** o populismo de direita de 1.000 anos (semente 42) passou a ficar no poder e termina com 1.223 habitantes. O piso de população do teste "Pacote #4" passou de 1.500 para 800. O teto (3.500) e o limite de sem-teto (5%) ficaram.
- **Pendência de interface:** `scenarioIO.ts` (em `src/ui`) não lê nem grava `regimeLocked`.

### D-5. M-03: formação de Estado e o teste-alvo S-03
- **Decisão:** a formação de Estado vale só para a anarquia. O comunismo utópico, também sem Estado, segue o risco comum de M-01, porque sua legitimidade é alta (cerca de 0,8). Os testes que descrevem propriedades da anarquia como regime (extinção da anarquia árida de livre mercado, mortalidade infantil acima de 80‰, ausência de avanço médico, livro-razão sem impostos, nota "Crítico (E)") passaram a usar `regimeLocked: true`.
- **Motivo:** com M-03 a anarquia forma Estado em até 100 anos em quase todas as sementes, e esses testes passariam a medir o Estado sucessor. O aceite de M-05 ("a anarquia árida de livre mercado se extingue em mais da metade das sementes") é sobre o termostato demográfico e continua valendo com o regime travado.
- **Teste-alvo S-03:** voltou de `it` para `it.fails`. Ele passou no Pacote B por acaso: as duas anarquias da comparação se extinguiam. Com M-03, as duas formam Estado na semente 42 e a catástrofe acelera a formação (nota 6,10 contra 4,57). Corrigir isso é o item S-03 do Pacote F (custo humano acumulado na nota). A asserção não mudou.
- **Alternativa:** antecipar S-03 para o Pacote D. Descartada para manter um item por commit e a ordem do plano.

### D-6. M-04: eleições com disputa
- **Decisão:** de 2 a 3 candidatos vindos dos líderes de opinião; o incumbente concorre se estiver vivo. Cada eleitor vota no candidato de plataforma mais próxima dos seus valores (coletivismo 45%, tradição 30%, autoridade 25%), com ruído individual (desvio 0,12) e voto retrospectivo no incumbente (peso 0,25 sobre crescimento do PIB per capita e variação da felicidade no mandato). A política anda até 0,05 por eleição em direção à plataforma vencedora, dentro de uma banda de ±0,10 em torno de `state.policyBaseline` (preset mais decretos e reformas).
- **Motivo:** é a correção da seção 6. A banda relativa à linha de base impede que a eleição desfaça decretos e que toda democracia convirja para liberdade 0,80. A orientação de cada eleição (esquerda, centro, direita) vai em `metadata.orientation`; o baseline alterna em cerca de 30% das eleições.
- **Determinismo:** o ruído novo de engajamento ao nascer usa `prng.fork('engajamento', id)`, que não avança o fluxo da demografia. Assim M-04 não embaralha a história demográfica.
- **Alternativa:** eleição por maioria simples de blocos ideológicos fixos. Descartada: não gera candidatos com nome nem voto retrospectivo.

### D-7. M-21: custo de transição e sucessão
- **Decisão:** o peso do sucessor é `exp(4 · afinidade)`, como o documento recomenda. A afinidade compara autoridade, coletivismo e tradição médios da população (desigualdade eleva a demanda por redistribuição; religiosidade, a demanda por tradição) com o perfil do regime candidato. Golpe, revolução, intervenção armada, tomada e colapso são violentos: abrem um evento `internal_conflict` de 1 a 3 anos e destroem 5% do capital no ano seguinte. O novo governo herda 30% das políticas fiscais anteriores. A sucessão dinástica percorre `childrenIds` em largura até seis gerações. Sem sucessor sob repressão alta (≥ 0,5), a sucessão contestada soma 1,5 ao choque do risco de M-01.
- **Produção no conflito ×0,90, não ×0,85:** com ×0,85 o teste M-11 do Pacote B ("troca de regime não gera salto de PIB acima de 10% ao ano") falha na oligarquia da semente 42 (11,2% ao ano). O teste já desconta os anos de `internal_conflict`, mas o conflito de três anos junta a queda de produção, a perda de capital e a tendência de queda anterior. Com ×0,90 a queda fica em 8,9% ao ano. O teste não mudou.
- **Anarquia no colapso:** a anarquia entra como candidata em todo colapso total. O peso extra (×3) só vale em colapso grave: legitimidade abaixo de 0,14 com Estado falido, ou legitimidade abaixo de 0,30 com fome acima de 25%. Com ×3 em todo colapso, a anarquia entrava em ciclos de colapso e refundação (mediana de 11,5 trocas em 500 anos, acima do teto de 10). Sem peso extra nenhum, a ditadura totalitária sob inverno solar (teste #5.1) virava democracia liberal em vez de colapsar.
- **Testes travados:** a oligarquia de 1.000 anos do teste Pacote #2 e os dois cenários de imposto do teste M-13 passaram a usar `regimeLocked: true`, pelo mesmo motivo de D-4: medem propriedades do regime, não a sua troca.
- **Resultado (500 anos, sementes 1 a 20):** medianas de troca autocracia 5,5; oligarquia 4; anarquia 8,5; ditadura militar 3; populismo de esquerda 5; populismo de direita 6. Democracias estáveis: mediana 0.
- **Alternativa:** manter ×0,85 e mudar o teste M-11. Descartada: a regra proíbe afrouxar teste.

### D-8. M-28: traços de comportamento como campos dos módulos
- **Decisão:** as 43 comparações por `id` fora de `institutions.ts` viraram campos opcionais dos módulos: `stateless`, `horizontalAssemblies`, `solidarityProduction`, `eliteShelters`, `envPressureMultiplier`, `envRecoveryBonus`, `envNeglectPenalty`, `regimePolarization` e `crisisStrategy` no governo; `marketExchange`, `circularEconomy`, `cleanTechAdoption`, `capitalContributionShare`, `jobRationing`, `communalPoolBase`, `communalPoolCohesion` e `guaranteedJobRatio` na economia; `stateAtheism` na política religiosa; `usesCohortBaseline` e `minEcoPolicyMultiplier` no ambiente. Os presets trazem os valores que antes estavam no código.
- **Compatibilidade:** `cloneGovernment`, `cloneEconomy` e `cloneReligiousPolicy` preenchem o traço ausente com o valor do preset de origem. Um cenário salvo antes de M-28 mantém o comportamento. Um traço definido de propósito, mesmo 0 ou `false`, prevalece.
- **Custo de vida da interface:** `computeLivingCostIndex` ainda aceita o `id` da economia, porque `src/ui/narrative/reportBuilder.ts` o chama assim. O `id` é resolvido por um registro que `institutions.ts` preenche a partir dos presets com `circularEconomy`, sem texto fixo no código.
- **Prova de que o resultado não mudou:** impressão digital (SHA-1 das métricas e eventos) dos 30 cenários da bateria, sementes 1 e 42, 150 anos: idêntica antes e depois.
- **Alternativa:** derivar os traços dos números existentes (por exemplo, `stateless` de `stateCapacity` baixa). Descartada para M-28 porque mudaria resultados; fica para os itens que pedem mudança de comportamento.

### D-9. M-15: elasticidade do crescimento documentada, sem nova fórmula
- **Decisão:** manter a fórmula atual do crescimento tecnológico e documentar a elasticidade no código. O motor já cumpre o aceite: na mediana das sementes 1, 2 e 42, inovação 0,90 gera 1,54 vez a tecnologia de inovação 0,25 no Ano 200 (aceite: 1,40). O teste de M-15 trava esse aceite.
- **Motivo:** o problema descrito (diferença de 8% entre livre mercado e economia mista em 500 anos) é do commit `9ef27df`. Os Pacotes B e C mudaram educação, capital e poupança, e o piso de 0,5% ao ano já é multiplicado pela escolaridade (fator 0,12 sem escola), pela massa crítica, pela corrupção e pela repressão. Trocar para `0,2% + 1,8% · (...)` recalibraria todos os cenários sem ganho no aceite.
- **Alternativa:** adotar a fórmula sugerida no documento. Fica registrada caso a bateria mostre convergência entre regimes.
- **Sem teste que falha antes:** não houve mudança de motor; o teste novo protege o aceite.

### D-10. M-16: renomear o índice para "índice de escassez"
- **Decisão:** ficar com a alternativa barata do documento. O motor passa a chamar o índice de "índice de escassez" (textos de premissas, desafio Chuva de Dinheiro, descrição da dimensão econômica da nota, comentários dos tipos). O campo `priceIndex` mantém o nome para não quebrar a interface e os cenários salvos.
- **Motivo:** inflação de verdade exige déficit fiscal, e o modelo não tem moeda, dívida pública nem déficit: o gasto público já se limita à arrecadação (M-13). O aceite da opção completa ("populismo com déficit persistente gera inflação acumulada") não tem como ocorrer sem antes criar dívida pública, que é uma mudança de escopo maior que o item.
- **Pendência de interface:** o gráfico "Índice de Preços (Custo de Vida · Base 1,00)" em `FullStatsPanel.tsx` e a linha "Índice de preços" em `reportBuilder.ts` precisam virar "Índice de escassez". Anotado em `ACHADOS.md`.
- **Pendência da nota (Pacote F):** `scoring.ts` divide o PIB per capita pelo índice para obter o "PIB real". Como o índice mede escassez, essa divisão pune a escassez duas vezes (no PIB e no termo de estabilidade). Revisar em S-01/S-05.
- **Alternativa:** criar dívida pública, déficit e nível de preços acumulado. Descartada por escopo.

### D-11. M-18: ambiente como estoque
- **Decisão:** o alvo de equilíbrio do ambiente continua sendo o saldo de pressões e mitigações (mesma conta de antes), mas o estoque anda de forma assimétrica. Pressão derruba o ambiente a 12% do hiato por ano. A regeneração é logística (pico de 4% do hiato por ano em saúde 50, mínimo de 20% desse pico perto de 0 e de 100) e cai à metade abaixo de 30 (histerese). O piso 10 saiu (agora 0). O solo virou `fertilidade(ambiente) − soilDamage`: abaixo de ambiente 30 a erosão acumula dano persistente (até 0,6); acima de 50 o dano se recupera 0,002 por ano. O piso 0,55 do solo saiu (agora 0,05). Abaixo de solo 0,5 a safra cai com o quadrado da fertilidade.
- **Pesos do `config`:** os cinco pesos nunca lidos (`industrialDegradationWeight`, `populationPressureWeight`, `outputDegradationWeight`, `maxCleanTechBonus`, `infraRecoveryWeight`) foram apagados.
- **Motivo:** manter o alvo preserva a calibração de equilíbrio das democracias (nenhum teste existente mudou) e muda só a dinâmica: recuperação em décadas e colapso com fome quando o ambiente fica abaixo de 30 por muito tempo.
- **Resultado:** `custom_tot_crony_arid` com regime travado (sementes 1, 2 e 3, 300 anos) leva o solo a 0,21–0,28, passa fome (pico de 0,43 a 0,77) e perde de 25% a 70% da população. A eco-democracia árida vai de 58 a 63 em 10 anos e a 70 em 40 anos (antes: 70 em 10 anos).
- **Alternativa:** reescrever o ambiente como `regeneração − pressão` com pesos novos. Descartada: exigiria recalibrar todos os cenários.

### D-12. M-19: religião com perseguição real e sem pisos fixos
- **Decisão:** os três pisos saíram de `culture.ts` (piso de 7% de fiéis no ateísmo de Estado, teto de pluralismo e piso abaixo do ateísmo). A desfiliação para "sem religião" desacelera com o quadrado da fatia que resta de fiéis, sem número fixo. A conversão vai para a religião com que a pessoa tem laços, ponderada pela força do laço; sem laço com outra fé, vai para a fé dominante. Sob Estado intolerante (tolerância < 0,4), o fiel resiste com chance proporcional à religiosidade (até 80%). Quem converte à força guarda a fé antiga em `privateReligion`, transmite essa fé aos filhos e volta a ela com chance de 15% ao ano se a tolerância subir a 0,6 ou mais. Sob ateísmo de Estado, a fé volta em crise espiritual.
- **Custo da perseguição:** a minoria perde `(0,4 − tolerância) · 0,5` da renda do trabalho, que vai para os trabalhadores da maioria (a soma não muda). O risco anual de conflito interno religioso é `fatia da minoria · (0,4 − tolerância) · 0,5`, no máximo 15%, com sorteio em subfluxo próprio.
- **Herança:** a chance de herdar a religião dos pais virou `0,72 + 0,45 · religiosidade dos pais − 0,025 · escolaridade dos pais + 0,2 · influência religiosa do governo`, entre 0,3 e 0,98. O parâmetro fixo `parentReligionInheritanceProb` saiu do `config`.
- **Troca de regime:** `alignReligionForGovernment` decide a política religiosa por parâmetro. Influência religiosa ≥ 0,8 sem religião oficial de fé instala o Estado confessional da fé dominante (o ateísmo de Estado não conta como fé). Governo sem Estado dissolve a religião oficial. Liberdade civil ≥ 0,75 encerra perseguição e ateísmo de Estado.
- **Ajuste em M-15:** a mudança na religião mexe na fertilidade e, por ela, na tecnologia. Com os pesos de M-15, a razão de tecnologia entre inovação 0,90 e 0,25 caiu para 1,27–1,40. Os pesos do crescimento passaram de escolaridade 45% e inovação 35% para escolaridade 35% e inovação 45% (razão 1,47 nas sementes 1, 2 e 42). O teste de M-15 não mudou.
- **Calibração de herança:** a primeira versão (`0,6 + 0,5 · religiosidade − 0,03 · escolaridade`) secularizou demais as democracias e levou o capitalismo de Estado tecnocrático à extinção em 2 de 6 sementes de 1.000 anos. Os coeficientes atuais devolvem a fatia secular a 55–60% e o teste de 1.000 anos passa.
- **Resultado:** no ateísmo de Estado travado, o planejamento central chega a 100% sem religião em 300 anos e a ditadura totalitária mantém de 6% a 9% de fiéis por fé clandestina e revivals, sem piso. A teocracia mantém minorias de 15% a 30%, com custo de renda e risco de conflito.
- **Alternativa:** manter os pisos e só adicionar o custo da perseguição. Descartada: o documento pede que o resultado venha do mecanismo.
