export const stages = ['Prospección', 'Propuesta', 'Negociación', 'Ganada', 'Perdida'];
export const agents = {
  atlas: { name: 'Atlas', role: 'Estratega de ventas', topic: 'Prioriza oportunidades y sugiere el próximo paso comercial.', questions: ['¿Qué oportunidad debería priorizar?', '¿Cómo preparo mi próxima negociación?'] },
  luma: { name: 'Luma', role: 'Asistente de comunicación', topic: 'Redacta correos, seguimientos y propuestas para tus contactos.', questions: ['Redactá un correo de seguimiento para la mayor oportunidad abierta.', 'Prepará un mensaje de presentación.'] },
  nexo: { name: 'Nexo', role: 'Analista de datos', topic: 'Interpreta el pipeline y explica los indicadores del CRM.', questions: ['¿Cómo está distribuido mi pipeline?', '¿Cuál es mi tasa de cierre?'] }
};
export function metrics(contacts, deals) {
  const open = deals.filter(d => stages.indexOf(d.stage) < 3);
  const won = deals.filter(d => d.stage === 'Ganada');
  const lost = deals.filter(d => d.stage === 'Perdida');
  const sum = list => Math.round(list.reduce((n, d) => n + Math.round(d.amount * 100), 0)) / 100;
  return { pipeline: sum(open), open: open.length, contacts: contacts.length, won: sum(won), wonCount: won.length, lostCount: lost.length };
}
