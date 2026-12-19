import type { ScenarioConfig } from '../../engine/types';

/**
 * Pergunta-guia de cada modelo pronto (D-03). Fica na interface até o motor expor `questionPt`.
 * TODO(motor): mover para `ScenarioConfig.questionPt` em src/scenarios/presets.ts.
 */
export const PRESET_QUESTIONS: Record<string, string> = {
  baseline: 'A democracia liberal sustenta o bem-estar por muitas gerações?',
  social_democracy: 'Um Estado de bem-estar forte entrega mais igualdade sem frear a renda?',
  free_market_minarchist: 'Mercado livre e Estado pequeno geram prosperidade que chega a todos?',
  constitutional_monarchy: 'Uma monarquia com parlamento dá estabilidade sem perder a liberdade?',
  eco_democracy_arid: 'Uma democracia consegue se adaptar a um clima cada vez mais seco?',
  minarchy_libertarian: 'O que acontece quando o Estado cuida só de segurança e contratos?',
  left_populism: 'Distribuir muito e rápido compensa quando a conta chega?',
  right_populism: 'Nacionalismo e ordem trazem estabilidade ou só adiam a crise?',
  military_dictatorship: 'Ordem e mercado, sem voto: por quanto tempo isso se sustenta?',
  totalitarian_dictatorship: 'Um partido único consegue planejar tudo sem sufocar a sociedade?',
  absolute_monarchy: 'Uma dinastia no poder absoluto governa bem por séculos?',
  autocracy: 'Um governante que extrai riqueza consegue manter o apoio da população?',
  oligarchy_extractivist: 'Quando poucos mandam na economia, o resto da sociedade prospera?',
  theocracy: 'Governar pela fé dá coesão ou fecha a sociedade?',
  utopian_communism: 'A igualdade total se sustenta quando as pessoas respondem a incentivos?',
  central_planning_socialism: 'O plano central alimenta a cidade melhor que o mercado?',
  communitarianism: 'Cooperativas e laços comunitários bastam para uma cidade crescer?',
  state_capitalism_tech: 'Estado e tecnologia juntos puxam o crescimento. Quem fica de fora?',
  technocracy: 'Governar por mérito e dados produz resultados melhores que votar?',
  anarchy: 'Sem Estado, a cidade se organiza sozinha ou se desfaz?',
  post_crisis_reconstruction: 'Dá para reconstruir uma sociedade depois de uma crise grave?',
  agrarian_commune: 'Uma comuna agrária consegue ser sustentável por séculos?',
};

/** Pergunta do cenário atual; cenários próprios recebem uma pergunta genérica com o horizonte. */
export function questionFor(scenario: ScenarioConfig): string {
  const known = PRESET_QUESTIONS[scenario.id];
  if (known) return known;
  return `Como essa sociedade se comporta em ${scenario.durationYears} anos?`;
}
