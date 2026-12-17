# Pacote de refinamento do Sandbox da Humanidade

Material para revisar e executar o refinamento no Antigravity. Base: commit `9ef27df` do repositório `humanity-sandbox`.

## O que tem aqui

| Pasta ou arquivo | Para que serve |
|---|---|
| `REFINAMENTO-HUMANITY-SANDBOX.md` | Análise completa, redesign (seção 8.4) e plano de desenvolvimento (seção 10) |
| `AGENTS.md` | Regras do agente. Vai para a raiz do repositório |
| `prompts/` | Um prompt por pacote, de A a J, e o contexto comum |
| `scripts/` | Bateria de 30 cenários sem interface e conferência dos critérios de aceite |
| `tests/` | Testes-alvo: falham hoje de propósito e viram quando o motor é corrigido |
| `design/` | Tokens, paleta de dados e nove telas de referência em HTML |
| `dados/` | Linha de base: 390 execuções do motor atual e a saída dos critérios |
| `checklists/` | Lista de revisão por pacote |

## Passo a passo

1. Copie esta pasta inteira para `docs/refinamento/` no repositório.
2. Copie `AGENTS.md` para a raiz do repositório.
3. Abra `design/prototipo/simular.html` no navegador e navegue pelas telas. Decida se o redesign vale para você antes de começar o Pacote G.
4. Abra uma conversa nova no Antigravity. Cole `prompts/00-CONTEXTO.md` e depois `prompts/A-rede-de-seguranca.md`.
5. Aprove o plano do agente. Revise commit a commit.
6. Ao fim do pacote, passe por `checklists/REVISAO.md`.
7. Repita com o próximo prompt, em conversa nova.

## Ordem

Motor: A, B, C, D, E, F. Interface: G, H, I. Depois J.

As duas trilhas são independentes depois do Pacote A. Se quiser ver resultado visual cedo, faça A, G e H antes de B. O motor fica igual e a interface nova já funciona.

## Comandos

Depois do Pacote A:

```powershell
npm.cmd run battery -- --seeds 42 --years 500
```

```powershell
npm.cmd run battery:check -- battery/bateria.csv
```

A bateria completa (30 cenários, 13 sementes, 500 anos) levou cerca de 20 minutos na máquina desta análise.

## Protótipo

- Arquivos: `design/prototipo/`. São estáticos: abas e controles não respondem.
- Versão navegável, com abas, tema e controles funcionando: https://claude.ai/artifact/1y4XHVA8PpyJREzo8Zu9cB (privada, só você abre).
- Os números são reais: cenário `baseline`, semente 42, Ano 212, e a bateria de 13 sementes.

| Arquivo | Tela |
|---|---|
| `simular.html`, `simular-claro.html` | Simular, temas escuro e claro |
| `simular-aba-nota.html` | Simular com a aba Nota aberta |
| `simular-aba-cronica.html` | Simular com a aba Crônica aberta |
| `comparar.html`, `comparar-claro.html` | Comparar, ranking por sementes |
| `novo-experimento.html`, `novo-experimento-claro.html` | Novo experimento |
| `celular.html` | Simular em 390 × 844 |

## O que foi executado e o que não foi

Executado contra o commit `9ef27df`:
- `scripts/run-battery.ts`: 390 execuções, resultado em `dados/bateria-13-sementes.csv`.
- `scripts/check-acceptance.ts`: saída em `dados/aceite-linha-de-base.txt`.
- `tests/refinementTargets.test.ts`: 8 testes passam, 6 deles como falha esperada.

Não executado:
- Nenhum prompt foi rodado no Antigravity.
- `design/tokens.css` e `design/chartPalette.ts` não foram aplicados ao app.
- O protótipo não passou por teste com usuário nem com leitor de tela.
- `AGENTS.md`: confirme se a sua versão do Antigravity lê esse arquivo. Se não ler, cole o conteúdo como regra do workspace.

## Cuidados

- Os pacotes B a F mudam todos os números da simulação. Guarde o CSV da bateria antes e depois de cada um.
- `tests/longHorizonCalibration.test.ts` vai falhar a partir do Pacote B. Ele fixa os números dos remendos atuais. O prompt manda reescrever como faixas.
- Quatro achados do documento vieram de leitura, sem execução dedicada. Estão na seção 11. Os prompts mandam confirmar com teste antes de corrigir.
- As referências do mundo real citadas no documento vêm de memória. Confira antes de usar como alvo de calibração.
- A seção 10.2 traz tamanho relativo, não prazo.
