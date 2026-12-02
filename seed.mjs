import { stages } from './public/domain.js';

export function seed(db) {
  const people = [
    ['Martina López','Forma Studio'], ['Tomás Vidal','Norte Labs'], ['Valentina Ríos','Bruma'],
    ['Lucas Méndez','Órbita'], ['Camila Torres','Estudio Sur'], ['Mateo Díaz','Prisma'],
    ['Sofía Paz','Raíz'], ['Bruno Acuña','Marea'], ['Lucía Pérez','Cauce'],
    ['Lara Soto','Nodo'], ['Julián Vera','Línea'], ['Paula Gil','Alba']
  ];
  const titles = ['Plataforma de clientes','Automatización comercial','Identidad digital','Portal de operaciones','Estrategia de contenidos','Asistente de atención','Integración de sistemas','Sitio institucional','Consultoría de datos','Catálogo digital','Diseño de producto','Portal de proveedores','Soporte mensual','Propuesta de expansión','Tablero de métricas','Renovación de servicio','Diagnóstico comercial','Integración del CRM'];
  const amounts = [8500,6200,4800,12000,3600,7600,5400,4500,6900,2800,7000,9300,2400,5800,3900,6600,2200,7500];
  const status = [2,1,0,2,3,1,3,0,3,4,1,2,3,0,3,2,4,3];
  const days = [0,1,3,7,13,20,27,35,40,47,60,72,81,94,107,119,138,147];
  const insertPerson = db.prepare('INSERT INTO contacts (name, company, email, notes) VALUES (?, ?, ?, ?)');
  const insertDeal = db.prepare('INSERT INTO deals (title, contactId, stage, amount, created) VALUES (?, ?, ?, ?, ?)');
  db.exec('BEGIN');
  try {
    for (const [i, [name, company]] of people.entries()) {
      insertPerson.run(name, company, 'contacto' + (i + 1) + '@example.com', '');
    }
    titles.forEach((title, i) => {
      const when = new Date();
      when.setUTCDate(when.getUTCDate() - days[i]);
      insertDeal.run(title, i % people.length + 1, stages[status[i]], amounts[i], when.toISOString());
    });
    db.exec('PRAGMA user_version = 1; COMMIT');
  } catch (err) { db.exec('ROLLBACK'); throw err; }
}
