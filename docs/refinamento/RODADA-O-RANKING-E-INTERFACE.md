# Rodada O: ranking de 20 sementes, decretos e comparativo

Este documento registra a rodada para dar contexto ao Antigravity. Não são necessários testes adicionais: cada item publicado entrou com o seu teste.

## O que foi publicado

**U1, "Medir efeito" de cada decreto** (commit `ec0ef9e`)
- O botão fica no relatório da simulação, no bloco "Política com medida".
- O cálculo refaz a mesma semente sem o decreto e mostra a diferença na nota e em cada pilar.
- O botão "Testar em 10 sementes" dá um veredito:
  - "se mantém" quando o decreto vence em 75% ou mais das sementes;
  - "tendência" quando vence em 60% ou mais;
  - "depende da semente" abaixo disso.
- A margem de empate é de 0,05 ponto.
- Nada roda sem clique, e o cálculo pode ser cancelado.
- O relatório em Markdown ganha a mesma seção.
- Arquivos: `src/ui/narrative/decreeEffect.ts`, `src/ui/hooks/useDecreeEffect.ts` e `src/ui/components/report/DecreeEffectBlock.tsx`.
- Testes: `tests/uiDecreeEffect.test.ts`.

**U2, separação das trajetórias no comparativo** (commit `55cc4d4`)
- A regra ignora os primeiros 10 anos, ou 10% do horizonte.
- A diferença precisa durar 20 anos. Perto do fim vale o que resta, com mínimo de 3 anos.
- Quando a diferença volta para baixo do limite por 10 anos ou mais, o texto diz: "separaram-se no Ano X e voltaram a se aproximar no Ano Y".
- Conferido no navegador com o caso real: Baseline contra Planejamento Central, semente 42, 100 anos.
  - Antes, o relatório marcava a separação no Ano 3.
  - Agora diz que as trajetórias não se separam de forma persistente.
- Arquivo: `src/ui/narrative/comparatorDivergence.ts`.

## Análise do ranking de 5 cenários, 20 sementes e 1000 anos

O ranking enviado (perfil Equilibrado) teve três achados:
- O Comunismo Clássico Utópico ficou em primeiro nos quatro perfis.
  - Equidade 9,90 e Gini de renda mediano de 0,060, irreal.
  - Instituições & Liberdade 8,30 vem do preset: liberdade civil 0,9, repressão 0 e participação 1,0.
- O Capitalismo de Estado & Metrópole Tech se extinguiu nas 20 sementes.
  - O ambiente `aging_tech` dá fecundidade realizada de cerca de 1,55 filho por mulher.
  - A reposição pede cerca de 2,05.
  - Numa cidade fechada, sem imigração, a extinção em 1000 anos é a consequência matemática.
- A política familiar (P2-18b) mede a perda contra um pico de 100 anos. Num declínio lento ela "esquece" a perda e deixa de responder.

## Trabalho do motor que não foi publicado

O ramo `worktree-agent-a3431cb96742e3104` traz os itens abaixo. Ele não entrou no `main` porque a suíte termina com 1 teste vermelho. A regra do projeto proíbe afrouxar teste.

| Commit | Item | Mecanismo |
|---|---|---|
| `cd50d84` | E1 | A política familiar custa ao orçamento público: cerca de 1,6% do PIB na resposta máxima, limitado a 20% do orçamento efetivo. Sem verba, o efeito encolhe na mesma proporção. |
| `33efc20` | E2 | O financiamento de templos custa 5% do orçamento por unidade e dá aos religiosos um ganho de pertencimento. O efeito máximo passou de 5,5% para 15,4%. |
| `07a6fcc` | E2b | O ensino religioso ocupa 15% da verba de escola por unidade. Sem isso, ele virava parâmetro morto depois do E1. |
| `e041dbd`, `31c3529` | E3a | A referência da política familiar parte do pico desde o Ano 0 e decai 0,08% ao ano. |
| `9181be6`, `4fa4fc5` | E3b | Piso de Gini de renda de 0,1625 depois da redistribuição. |
| `73e9913` | E3b | A igualdade de renda deixa de contar duas vezes na nota. |

Resultado com o ramo inteiro:
- Ranking de 5 cenários, 20 sementes e 1000 anos, notas medianas:
  - Tecnocracia: 7,32, agora em primeiro.
  - Comunismo Utópico: 7,16.
  - Comunitarismo: 7,01.
  - Planejamento Central: 6,94.
  - Capitalismo de Estado Tech: 1,50.
- O Capitalismo de Estado Tech ainda se extingue em 20 de 20 sementes aos 1000 anos. Aos 500 anos, em 16 de 20; antes eram 14.
- Bateria da semente 42 em 500 anos: 14 de 16 critérios. O `main` tem 13.
  - O critério do Gini passa.
  - O critério "o primeiro lugar não é o comunismo utópico" passa.
- Suíte: 417 testes passam e 1 falha.
  - Teste: `tests/longHorizonCalibration.test.ts`, "preserves income Gini".
  - Ele pede Gini mediano de pelo menos 0,24 em 5 sementes. Deu 0,2274.
  - A semente 42 termina o Ano 1000 com 1 habitante e Gini 0, o que puxa a mediana.

Também testei o ramo sem os dois commits do E3a. A suíte ficou pior, com 2 testes vermelhos:
- `deadParams`: o `templeFunding` volta a ser parâmetro morto.
- Mini-Pacote 2.1: a nota do totalitarismo fica 7,09, acima do limite de 6,96.

Os testes de 5 sementes viram com o caos da simulação. O subagente provou cerca de 34 combinações de parâmetros, todas em faixa justificada. Nenhuma deixou os cinco testes frágeis verdes ao mesmo tempo.

## Decisões pendentes

1. **Como destravar o ramo do motor.** Há três caminhos:
   - Uma pessoa decide trocar as comparações frágeis para 20 sementes ou para faixas com margem.
   - Seguir calibrando.
   - Publicar só o E1 e o E2 separados, com nova rodada de testes.
2. **Extinção do Capitalismo de Estado Tech.** Ligar `openPopulation` no preset representa a imigração de uma metrópole tecnológica. É mudança de parâmetro do cenário, não regra por `id`. O teste `tests/extinctionCause.test.ts` usa esse cenário como exemplo de extinção e precisaria de outro cenário de colapso.

Os achados do subagente estão em `docs/refinamento/ACHADOS.md`, dentro do ramo do motor.
