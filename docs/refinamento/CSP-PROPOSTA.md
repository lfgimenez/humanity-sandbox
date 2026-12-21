# Proposta de Content-Security-Policy

Esta política é só uma proposta. Ela **não** está em `firebase.json` e não vale em produção. Motivo: ela pode quebrar a narração do Gemini, e só um teste num canal de pré-visualização do Firebase mostra isso. Os outros cabeçalhos de segurança (`X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`) já estão em `firebase.json`.

## Política proposta

```
Content-Security-Policy:
  default-src 'self';
  script-src 'self';
  style-src 'self';
  style-src-attr 'unsafe-inline';
  font-src 'self';
  img-src 'self' data: blob:;
  connect-src 'self' https://generativelanguage.googleapis.com;
  worker-src 'self' blob:;
  object-src 'none';
  base-uri 'self';
  form-action 'self';
  frame-ancestors 'none'
```

Em uma linha, para colar no `firebase.json`:

```
default-src 'self'; script-src 'self'; style-src 'self'; style-src-attr 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob:; connect-src 'self' https://generativelanguage.googleapis.com; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'
```

## Por que cada linha

| Diretiva | Motivo |
|---|---|
| `script-src 'self'` | Todo o JavaScript sai do `dist/assets`. O Vite não gera script inline no build. |
| `style-src 'self'` e `style-src-attr 'unsafe-inline'` | O CSS do Tailwind e das fontes vai em arquivo. Os atributos `style="…"` do React e do Recharts (larguras, cores, posições) precisam de `unsafe-inline` só nos atributos. |
| `font-src 'self'` | As fontes IBM Plex vêm do pacote `@fontsource` e saem do próprio domínio. Não há Google Fonts. |
| `img-src 'self' data: blob:` | O favicon é um `data:` SVG em `index.html`. `blob:` cobre exportações de imagem do canvas. |
| `connect-src … generativelanguage.googleapis.com` | A única chamada externa é a narração do Gemini, feita pelo SDK `@google/genai` a partir do navegador. |
| `worker-src 'self' blob:` | O motor roda num Web Worker. O Vite emite o worker como arquivo do próprio domínio. `blob:` fica como folga para o empacotador. |
| `frame-ancestors 'none'` | Ninguém embute o app em outro site. |

## O que testar antes de ligar

1. Publicar num canal de pré-visualização: `firebase hosting:channel:deploy preview-csp`. Quem testa é o dono, não o agente.
2. Abrir o app com o console aberto. Nenhuma linha "Refused to …" pode aparecer em Simular, Comparar e Novo experimento.
3. **Narração do Gemini ligada:** colar a chave, abrir o Relatório e gerar o texto. É o teste que mais pode falhar, porque o SDK pode chamar outro host além de `generativelanguage.googleapis.com`. Se aparecer um bloqueio em `connect-src`, acrescentar o host citado na mensagem.
4. Rodar a simulação até o fim (o Web Worker precisa carregar).
5. Exportar JSON e CSV (`blob:`).
6. Trocar o tema e abrir os gráficos (estilos inline do Recharts).

Se tudo passar, copiar a linha única para `firebase.json`, no mesmo bloco `source: "**"` dos outros cabeçalhos. Para testar sem risco, dá para começar com `Content-Security-Policy-Report-Only`, que só registra no console.

## Teste local com a política no HTML (pacote K, 19/12/2026)

A política também pode entrar como `<meta http-equiv>` no `index.html` do build, atrás de uma variável. Sem a variável, o HTML sai igual ao de sempre. O `firebase.json` continua sem a política.

```powershell
$env:VITE_CSP = '1'; npm.cmd run build; npm.cmd run preview
```

A transformação está em `vite.config.ts` (plugin `humanity-csp-meta`). Duas escolhas:

- Só vale em `vite build`. O servidor de desenvolvimento injeta um script inline (React Refresh) e quebraria com `script-src 'self'`. Alternativa descartada: liberar `'unsafe-inline'` no desenvolvimento, que testaria uma política diferente da proposta.
- A `<meta>` omite `frame-ancestors`, porque o navegador ignora essa diretiva em `<meta>` e escreve um erro no console. Ela só vale como cabeçalho HTTP, que é onde ficaria no `firebase.json`.

### Resultado do teste de hoje

Build com `VITE_CSP=1` e `npm run preview` na porta 4199, navegador embutido do app, console lido do início ao fim. **Zero violações.**

| O que se exercitou | Resultado |
| --- | --- |
| Carga do app, fontes, ícone, estilos | Carregou, sem violação |
| Simular: avançar 10 anos (Web Worker do motor) | Ano 10 simulado |
| Gráficos (Recharts, estilos inline em atributo) e aba Economia (livro-razão lido do worker) | Renderizaram |
| Comparar, ranking com 8 cenários e 5 sementes (pool de workers) | Terminou, 8 linhas |
| Comparar, Validação (worker próprio) e Sensibilidade (5 valores × 10 sementes) | Terminaram, gráficos desenhados |
| Relatório do cenário, troca de tema | Abriram, sem violação |

Controle positivo: um `<script>` inline e um `fetch` para `https://example.com` injetados à mão geraram exatamente as duas violações esperadas no console. Então o leitor de console enxerga violações, e a ausência delas acima é real.

**Não testado:** a narração do Gemini e a exportação de arquivos (`blob:`). A narração exige a chave do usuário, e o agente não pede nem digita chave. Leitura do pacote: com chave e sem a opção `vertexai`, o SDK `@google/genai` usa só `generativelanguage.googleapis.com`, que já está em `connect-src`. Os hosts `aiplatform.googleapis.com` que aparecem no pacote são do caminho Vertex, que o app não usa.

### Passo a passo para testar a narração do Gemini (feito por você)

1. Rode o bloco `powershell` acima. O `preview` mostra o endereço (por padrão `http://localhost:4173`).
2. Abra o app com o console do navegador aberto (F12, aba Console).
3. Simule uns 10 anos, abra o Relatório e, no painel do Gemini dentro dele, cole a sua chave. O app não grava a chave em disco: ela vale enquanto a aba estiver aberta.
4. Clique em gerar o texto com o Gemini. Faça o mesmo no diário de uma pessoa acompanhada (aba Pessoas, botão "Acompanhar", com a simulação pausada).
5. Resultado esperado: o texto chega e o console não mostra "Refused to connect" nem "violates the following Content Security Policy".
6. Se aparecer uma violação em `connect-src`, anote o host que a mensagem cita e acrescente em `connect-src` aqui e em `vite.config.ts`. Não ligue em produção antes disso.
7. Exporte JSON e CSV pelo menu do cabeçalho e confira que o arquivo baixa sem violação.
8. Só depois do passo 5 passar, copie a linha única da seção "Política proposta" (com `frame-ancestors 'none'`) para o `firebase.json`.

## Pendências conhecidas

- Os identificadores de modelo de `src/ui/narrative/geminiNarrator.ts` não foram conferidos na documentação da API. Listar os modelos pela API quando a chave for válida ficou para depois.
- Sem `og:image`: não há imagem de divulgação no repositório.
