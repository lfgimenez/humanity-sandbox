# Rodada Q: relatório do ranking

Esta rodada corrige o relatório do ranking. As regras da simulação e a nota não mudaram.

## O que motivou

O lote de 22 cenários, sementes 1 a 50, 1000 anos e perfil Equilibrado saiu com "empate técnico do 1º ao 22º". A Democracia Social (7,62) aparecia empatada com a Oligarquia (5,10).

## Q1: empate técnico

- A regra anterior comparava a diferença das medianas com a variação de uma semente isolada. Rodar mais sementes não separava os cenários.
- O empate também passava de vizinho em vizinho, até ligar o 1º ao último.
- A regra nova usa a incerteza de 95% da diferença entre as medianas. A dispersão vem da faixa p10–p90, para que poucas extinções não a aumentem.
- Cada membro do grupo empata com o primeiro do grupo. Vizinhos de grupos diferentes ainda podem estar próximos.
- No mesmo lote, os grupos passam a ser: 1º ao 3º, 4º e 5º, 6º ao 11º, 12º ao 16º, 17º e 18º, 19º ao 21º. O 22º fica sozinho.

## Q2: sobrevivência e permanência do regime

O relatório, o Markdown e o CSV ganharam uma tabela com:

- sementes extintas;
- mediana só das sobreviventes;
- parte do tempo no regime inicial;
- sobreviventes que terminam no regime inicial.

No lote analisado, 49 das 1.100 sementes se extinguiram, em 8 cenários. Em 10 dos 22 cenários, nenhuma semente termina no regime inicial. A nota mede a trajetória que parte do cenário, não o regime em si.

## Em aberto

- O ranking com o regime travado e a mesma opção de população para todos ainda não foi rodado. Só ele compara os regimes entre si.
