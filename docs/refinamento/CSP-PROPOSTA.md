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

## Pendências conhecidas

- Os identificadores de modelo de `src/ui/narrative/geminiNarrator.ts` não foram conferidos na documentação da API. Listar os modelos pela API quando a chave for válida ficou para depois.
- Sem `og:image`: não há imagem de divulgação no repositório.
