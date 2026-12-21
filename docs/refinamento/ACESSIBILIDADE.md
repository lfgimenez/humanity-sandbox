# Acessibilidade: o que foi conferido sem pessoa e o que falta

Data da conferência: 19/12/2026, pacote K (item 5). Navegador embutido do app (Chromium) em 1440 px, tema escuro e claro, servidor de desenvolvimento. Método: árvore de acessibilidade (`read_page`), auditoria por script do DOM visível, teclado real (`Tab`, setas) e cálculo de contraste com a fórmula de luminância relativa do WCAG 2.1.

## O que foi conferido

### Nomes, papéis e estrutura

| Tela | O que se viu | Resultado |
| --- | --- | --- |
| Simular | Cabeçalho com `banner`, `navigation "Modo"`, região "Indicadores da sociedade" com grupos que leem valor, unidade e variação, `main`, `tablist "Visões do palco"`, rodapé "Controle do tempo". Linha do tempo é `slider` com `aria-valuetext` ("Ano N de 100") e descrição das faixas de regime. | Sem controle sem nome. |
| Comparar | Quatro abas (`tablist "Tipo de comparação"`) com `aria-selected`, tabulação em roda (só a aba ativa entra no `Tab`), `tabpanel` focável. Perfis de peso são botões com `aria-pressed`. Campos numéricos com rótulo. | Faltavam o marco `main` e o nome da coluna de configuração. Corrigido. |
| Novo experimento | Seis perguntas como botões com `aria-pressed`, 22 modelos atrás de um botão, controles deslizantes com `aria-valuetext` em porcentagem, selects rotulados. | Faltava o marco `main`. O título de cada passo era lido como "1Escolha a pergunta". Corrigido: o número fica `aria-hidden` e a seção é nomeada só pelo título. |
| Novas telas (Economia, Sensibilidade, Validação, modo livre de pesos, caixa "Manter o regime fixo", botão "Ver fé privada") | Todos os campos e botões têm nome. Sem tabulação positiva (`tabindex > 0`) em nenhuma tela. | Sem pendência. |

Auditoria por script nas três telas: zero botão, campo, aba ou controle deslizante visível sem nome acessível, zero `tabindex` positivo, um `h1` por tela, passos como `h2`.

### Teclado

- Abas de Comparar: seta para a direita muda a aba e o painel junto; `Tab` seguinte cai no painel. Conferido com teclas reais.
- Atalhos globais de Simular (Espaço, setas, Escape) foram movidos para `useGlobalShortcuts` na divisão do `App`. Conferido no navegador que o atalho de avançar o ano segue valendo e que Escape fecha o relatório. A regra de ignorar campos de texto, `select` e botões focados está no código e não foi exercitada de novo.
- Os modais passam por `useAccessibleModal` (foco preso, Escape e devolução do foco). Isso está no código, mas não foi reexercitado nesta conferência e não tem teste automático além do contador de modais.

### Contraste

Valores calculados sobre os tokens de `src/ui/styles.css`. Meta: 4,5:1 para texto e 3:1 para contorno de controle (WCAG 1.4.3 e 1.4.11).

| Par | Claro | Escuro |
| --- | --- | --- |
| Texto principal sobre superfície | 16,4 | 14,3 |
| Texto suave sobre superfície | 6,6 | 7,6 |
| Texto suave sobre o fundo mais escuro da faixa de regime (`border`, segundo tom) | 4,7 | 5,2 |
| Texto suave sobre o tom claro da faixa de regime (`raised`, primeiro tom) | 5,9 | 6,7 |
| Destaque sobre superfície | 5,9 | 7,1 |
| Texto sobre o destaque | 5,9 | 7,6 |
| Bom, aviso e ruim sobre superfície | 5,3 / 4,7 / 6,1 | 7,7 / 7,5 / 5,7 |

Os dois tons da faixa de regime passam nos dois temas.

**Defeitos achados e corrigidos neste pacote:**

1. Selos com fundo translúcido ficavam abaixo de 4,5:1 no tema claro: bom sobre bom/15 em 4,3, aviso sobre aviso/10 em 4,1 e ruim sobre ruim/20 em 4,4. No escuro, ruim sobre ruim/20 estava em 4,3. Os tokens `--color-good`, `--color-warn` e `--color-bad` do tema claro e `--color-bad` do escuro foram ajustados e agora ficam entre 4,7 e 5,3 nesses fundos.
2. O contorno de campos e botões secundários usava `--color-border` (1,4:1 sobre a superfície), abaixo dos 3:1 que o WCAG exige para identificar um controle. Foi criado `--color-control-border` (3,2 a 3,6 no claro; 3,4 a 4,2 no escuro) e aplicado a `Button` secundário, `Select` e aos campos de texto e seleção das telas Simular, Comparar e Novo experimento. Divisórias e contornos de cartão continuam no `--color-border`, porque não identificam controle.

**Fora do que foi medido:** o texto dentro das imagens do canvas (mapa, diorama) e as cores das séries dos gráficos. As lentes de cor do mapa já têm legenda textual e a leitura por tabela alternativa existe nas estatísticas; o contraste das cores de série entre si não foi medido.

## O que só leitor de tela real e teste com pessoa cobrem

1. **Ordem e verbosidade de leitura.** A árvore de acessibilidade está correta, mas só um leitor de tela (NVDA, JAWS, VoiceOver, TalkBack) diz se a ordem soa natural e se as mensagens `aria-live` (progresso do ranking, "Valor 2 de 5", fim da simulação) falam na hora certa sem repetir.
2. **Os mapas em canvas** (Mapa, Vista 3D, Rio, Séculos). Têm texto alternativo e um resumo por distrito, mas não são navegáveis ponto a ponto. Uma pessoa que não enxerga só tem o resumo. Se o produto precisar de paridade, a saída é uma tabela navegável de habitantes (a aba Pessoas já ajuda), e isso é decisão de produto.
3. **Gráficos Recharts.** Cada gráfico tem título e valores no resumo da aba, mas o SVG interno não é navegável por teclado. Medir com leitor de tela.
4. **Toque.** Alvos de 44 px no celular foram desenhados e vistos em 375 px, mas o uso real com dedo (arrastar a linha do tempo, pinça no mapa) pede teste em aparelho.
5. **Zoom de texto e preferências do sistema.** Zoom do navegador a 200 % e fonte maior do sistema operacional não foram exercitados. `prefers-reduced-motion` é respeitado no mapa; o resto das animações não foi auditado.
6. **Daltonismo.** As lentes e os selos nunca dependem só de cor (há rótulo ou valor), mas a rampa de 5 passos das lentes de renda não foi simulada para deuteranopia.
7. **Cognitivo e linguagem.** O vocabulário (D-12) foi uniformizado, mas só teste com pessoas diz se "nota", "semente" e "faixa p10–p90" são compreendidas.
