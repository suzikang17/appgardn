import { importMarket } from './market.mjs';
export function initial(s) {
  return {
    rev: 0,
    hypothesis: s.ladder
      ? 'Shoppers who check ceiling height and available width will open a candidate listing to verify its specifications.'
      : s.finder
        ? 'Shoppers who check their turntable dimensions will open a listing for a stand that fits.'
        : '',
    sample: 100,
    engage: 25,
    convert: 10,
    keywords: [],
    source: '',
    sessions: [],
    reports: [],
    decisions: [],
  };
}
export function readKeywords(raw) {
  const { keywords } = importMarket([JSON.parse(raw)]);
  if (!keywords.length) throw Error('No keywords found.');
  return keywords;
}
export function summary(p) {
  const r = p.reports.at(-1),
    n = p.sessions.length;
  if (r) {
    if (r.visits < p.sample)
      return ['Collect more visits', p.sample - r.visits + ' visits to go for this cohort.'];
    if (r.actions * 100 < r.visits * p.engage)
      return ['Revise the offer', 'Try a clearer promise or a more relevant traffic source.'];
    if (r.clicks * 100 < r.visits * p.convert)
      return ['Review the results', 'Look for missing options or unclear next steps.'];
    return ['Consider expanding', 'Both targets reached. Verify sales or leads before scaling.'];
  }
  if (n < 5) return ['Test the draft', n + ' of 5 local sessions recorded.'];
  if (
    p.sessions.filter((x) => x.engaged).length * 5 >= n * 3 &&
    p.sessions.filter((x) => x.converted).length * 5 >= n * 2
  )
    return ['Try a traffic test', 'Pilot targets reached. Check tracking before sending traffic.'];
  return ['Revisit the draft', 'Find recurring friction in session notes before testing again.'];
}
