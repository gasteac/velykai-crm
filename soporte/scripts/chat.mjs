// Cliente de prueba: simula el widget del sitio de un tenant desde la terminal.
// Uso: node scripts/chat.mjs <endpoint> <tenantId> <origin>
import { createInterface } from 'node:readline/promises';

const [endpoint, tenantId = 'arandu-pinturas', origin = 'https://main.d174upz5869t4p.amplifyapp.com'] = process.argv.slice(2);
if (!endpoint) throw new Error('Indicá el ChatEndpoint del stack.');
const url = endpoint.replace('{tenantId}', tenantId);
const scripted = process.env.CHAT_SCRIPT ? JSON.parse(process.env.CHAT_SCRIPT) : null;
const rl = scripted ? null : createInterface({ input: process.stdin, output: process.stdout });
let conversationId;

for (let turn = 0; ; turn++) {
  const message = scripted ? scripted[turn] : await rl.question('vos> ');
  if (!message || message === 'salir') break;
  if (scripted) console.log('vos> ' + message);
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', origin }, body: JSON.stringify({ message, conversationId }) });
  const body = await res.json();
  conversationId = body.conversationId ?? conversationId;
  console.log((res.ok ? 'agente> ' + body.reply : 'error ' + res.status + '> ' + body.error) + '\n');
}
rl?.close();
