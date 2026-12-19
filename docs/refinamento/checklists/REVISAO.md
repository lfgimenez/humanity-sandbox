# Lista de revisão por pacote

Use ao fim de cada pacote, antes de aceitar o branch.

## Todo pacote

- [ ] O agente mostrou o plano antes de editar.
- [ ] Um item por commit, com o código na mensagem.
- [ ] `npm.cmd run typecheck` passa.
- [ ] `npm.cmd test` passa. Nenhum teste foi apagado, pulado ou afrouxado.
- [ ] Nenhum arquivo fora do escopo foi alterado.
- [ ] `docs/refinamento/ACHADOS.md` foi lido e os achados viraram tarefa ou foram descartados.

## Pacotes de motor (B, C, D, E, F)

- [ ] Cada item tem um teste que falhava antes.
- [ ] Sem `Math.random` e sem `Date` em `src/engine`.
- [ ] Sem regra nova por `id` (`grep -rn "\.id ===" src/engine`).
- [ ] O teste de determinismo passa: mesma semente, mesmo resultado.
- [ ] A bateria rodou antes e depois, e os dois CSV estão guardados.
- [ ] As dez maiores mudanças de nota foram lidas e fazem sentido.
- [ ] Os testes-alvo do pacote passaram de `it.fails` para `it`, sem mudança na asserção.
- [ ] `npm.cmd run battery:check` não perdeu nenhum critério que já passava.
- [ ] O Ano 0 do `baseline` continua plausível: expectativa de vida perto de 72, 2,3 filhos por mulher, Gini entre 0,45 e 0,55.

## Pacotes de interface (G, H, I)

- [ ] Capturas em 1440 px, 1024 px e 375 px, nos temas claro e escuro.
- [ ] A tela bate com o HTML de referência em `design/prototipo/`.
- [ ] Nada cortado nem sobreposto em 1024 px.
- [ ] O botão Reproduzir aparece em 375 px, sem rolagem horizontal da página.
- [ ] Um só botão preenchido por tela.
- [ ] Texto de leitura com 13 px ou mais. Rótulo em caixa alta com 11 px ou mais.
- [ ] Todo número com unidade, em Plex Mono.
- [ ] Sem cor hexadecimal em `src/ui/components`.
- [ ] Tudo alcançável por teclado, com foco visível. Popovers e modais fecham com Esc.
- [ ] Trocar de cenário ou reiniciar com anos simulados pede confirmação.
- [ ] O resultado da simulação não mudou: a bateria é igual à do pacote anterior.

## Aceite final (depois do Pacote J)

- [ ] `npm.cmd run battery -- --seeds 1-20 --years 500 --out battery/final.csv`
- [ ] `npm.cmd run battery:check -- battery/final.csv` passa em todos os critérios.
- [ ] Não resta `it.fails` em `tests/refinementTargets.test.ts`.
- [ ] `tests/ledger.test.ts` e `tests/deadParams.test.ts` passam.
- [ ] `npm.cmd run build` passa.
- [ ] A política de segurança de conteúdo foi testada em pré-visualização, com a narração ligada.
