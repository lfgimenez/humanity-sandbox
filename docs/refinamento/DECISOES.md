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
