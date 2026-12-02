import {stages} from './public/domain.js';
const format = n => n.toLocaleString('es-AR',{maximumFractionDigits:2});
function stageTotals(deals) {
  return Object.fromEntries(stages.map(stage=>{
    const list=deals.filter(d=>d.stage===stage);
    return [stage,{cantidad:list.length,usd:list.reduce((c,d)=>c+Math.round(d.amount*100),0)/100}];
  }));
}
function exactReport(question,totals,byStage) {
  const normalized=question.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[¿?¡!.]/g,'').trim();
  if (/^(como (esta distribuido|se distribuye) (mi |el )?pipeline|distribucion del pipeline|pipeline por etapa)$/.test(normalized)) {
    const rows=stages.slice(0,3).map(stage=>`${stage} · ${byStage[stage].cantidad} oportunidades · US$ ${format(byStage[stage].usd)}`);
    return [`Tenés ${totals.open} oportunidades abiertas por US$ ${format(totals.pipeline)}.`,rows.join('\n')].join('\n\n');
  }
  if (/^(cual es (mi |la )?tasa de cierre|tasa de cierre)$/.test(normalized)){
    const closed=totals.wonCount+totals.lostCount;
    if(!closed)return 'Todavía no hay oportunidades cerradas para calcular la tasa de cierre.';
    return `Tu tasa de cierre es ${format(100*totals.wonCount/closed)} %. Ganaste ${totals.wonCount} de ${closed} oportunidades cerradas. Hay ${totals.lostCount} perdidas.`;
  }
  return null;
}
export {stageTotals,exactReport};
