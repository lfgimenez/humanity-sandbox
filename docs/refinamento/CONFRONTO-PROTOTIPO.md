# Confronto visual com o protótipo

Data: 19/12/2026, pacote K (item 1). Comparação das telas do app com os protótipos de `docs/refinamento/design/prototipo/*.html`, em 1440, 1024, 768 e 375 px, nos temas claro e escuro. Capturas do protótipo: `capturas/prototipo/proto-*.png`. Capturas do app: `capturas/k-<tela>-<largura>-<tema>.png` (telas `k-simular`, `k-nota`, `k-cronica`, `k-comparar`, `k-novo`), regravadas depois de todas as correções abaixo.

Telas cobertas: Simular, aba Nota, aba Crônica, Comparar com o ranking rodado, Novo experimento e o celular (menu e palco).

## Diferenças que eram defeito e foram corrigidas (commit `f2c6b1b`)

| Tela | Diferença encontrada | Correção |
| --- | --- | --- |
| Simular, mapa de distritos | Pontos de habitantes quase colados, mapa cortado na altura do palco e rótulos minúsculos no celular. | O espaçamento do ponto passa a depender da área real de cada distrito (`districtLayout`, máximo de 30 px por célula). O mapa se ajusta à largura e à altura do palco (`ResizeObserver`). No celular, os seis distritos viram uma grade de seis cartões legíveis. |
| Simular, dica do palco | A frase de ajuda da legenda empurrava a legenda em 1024 px. | A dica só aparece de 1280 px em diante. |
| Cabeçalho | Tema só estava dentro do menu. O protótipo tem o botão de tema direto. | Botão direto, com rótulo que diz a ação ("Usar tema claro"). |
| Comparar, perfis de peso | O perfil escolhido não se distinguia dos outros. | O botão secundário agora tem estilo de `aria-pressed` (borda e fundo de destaque). |
| Comparar, tabela do ranking | Em 375 px a tabela estourava a largura. | Em telas estreitas cada cenário vira um cartão com nota, faixa p10–p90 e a leitura. |
| Comparar, pilares | A barra do pilar mais fraco não aparecia em âmbar como no protótipo. | Pilar abaixo de 6 recebe a barra âmbar. |
| Novo experimento, campos | Em 768 px os selects ficavam em duas colunas apertadas. | Uma coluna entre 768 e 1279 px, duas acima e abaixo. |

## Diferenças que foram mantidas de propósito

| Diferença | Por que ficou |
| --- | --- |
| Botão "Relatório" é secundário (contorno) no app e primário no protótipo. | Regra do app: um botão preenchido por tela, e esse papel é de "Rodar" ou do play. Alternativa: dois preenchidos, que dilui a ação principal. |
| O app tem o alternador Vista 3D e Mapa que o protótipo não tem. | São duas visões reais do motor. O protótipo só desenhou a vista de pontos. |
| Lente "Renda anual" no app, "Renda" no protótipo. | O rótulo longo diz a unidade (um termo por conceito, D-12). |
| Legenda em lista de faixas, não em gradiente. | A lista traz o limite de cada faixa em texto, o que o gradiente não dá. Importa para quem não distingue as cores. |
| Abas de Comparar sublinhadas e em largura total, não segmentadas. | O app tem quatro abas (Ranking, Dois cenários, Sensibilidade, Validação) que não cabem em controle segmentado de 375 px. |
| Falta o cartão "Nestas N execuções" acima do ranking. | O mesmo resumo já aparece na legenda "Como ler" e na linha de cada cenário. Fica como melhoria pequena se o dono quiser. |
| Novo experimento usa controles em cartões de duas colunas, o protótipo usa barras largas empilhadas. | As barras largas ocupam o triplo da altura com 20 controles. Os cartões mostram mais por tela sem perder o valor legível. |
| Crônica mostra mais eventos e textos mais longos que o protótipo. | O protótipo tem dados de exemplo. O app mostra o que o motor gerou, inclusive eleições. |
| Nomes dos pilares na aba Nota vêm do motor. | Evita um segundo vocabulário. |
| No celular o app usa as abas do palco e rolagem da página. O protótipo desenha uma folha inferior com chips. | A folha inferior duplicaria a navegação por abas já feita e testada. A linha do tempo do rodapé continua apertada em 375 px, mas é usável (alvo de 44 px). |

## O que ainda difere e não foi tocado

- A linha do tempo do rodapé a 375 px comprime os nomes dos regimes. Em períodos longos com muitas trocas o texto some e só o título (tooltip) diz o regime.

## Como foi feito

Capturas em Chrome sem janela (protocolo de depuração), com a simulação avançada para o ano 10 (ranking de 10 sementes por 100 anos em Comparar). Mesmas páginas e mesmas larguras do protótipo, para comparar lado a lado.
