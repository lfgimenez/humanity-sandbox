import tseslint from 'typescript-eslint';

/**
 * Regras de interface (G-08): sem cor hexadecimal e sem `.toFixed(` em src/ui/**\/*.tsx.
 * A pasta theme/ é a única que pode declarar cores; use formatNum para números.
 */
const HEX = '^#([0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$';

export default tseslint.config(
  { ignores: ['dist/**', 'node_modules/**', 'battery/**', 'docs/**'] },
  {
    files: ['src/ui/**/*.tsx'],
    ignores: ['src/ui/theme/**'],
    languageOptions: { parser: tseslint.parser },
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: `Literal[value=/${HEX}/]`,
          message: 'Sem cor hexadecimal em componentes. Use token CSS, CHART ou SCENE (src/ui/theme).',
        },
        {
          selector: `TemplateElement[value.raw=/#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\\b/]`,
          message: 'Sem cor hexadecimal em componentes. Use token CSS, CHART ou SCENE (src/ui/theme).',
        },
        {
          selector: "CallExpression[callee.property.name='toFixed']",
          message: 'Sem .toFixed( em componentes. Use formatNum de utils/format.',
        },
      ],
    },
  }
);
