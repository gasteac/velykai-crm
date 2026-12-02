// Despliega la infraestructura y sube el código del agente. Usa el AWS CLI con la sesión SSO activa.
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';

const region = process.env.AWS_REGION || 'us-east-1';
const run = (cmd, args) => execFileSync(cmd, args, { stdio: 'inherit' });

run('node', ['build.mjs']);
rmSync('build/agente.zip', { force: true });
mkdirSync('build', { recursive: true });
if (process.platform === 'win32') {
  run('powershell', ['-NoProfile', '-Command', 'Compress-Archive -Path build/index.mjs -DestinationPath build/agente.zip -Force']);
} else {
  run('zip', ['-j', 'build/agente.zip', 'build/index.mjs']);
}
run('aws', ['cloudformation', 'deploy', '--region', region, '--stack-name', 'velyk-crm-soporte', '--template-file', 'template.yml',
  '--capabilities', 'CAPABILITY_IAM', '--tags', 'cliente=velyk', '--no-fail-on-empty-changeset']);
run('aws', ['lambda', 'update-function-code', '--region', region, '--function-name', 'velyk-crm-agente', '--zip-file', 'fileb://build/agente.zip', '--query', 'LastUpdateStatus']);
run('aws', ['cloudformation', 'describe-stacks', '--region', region, '--stack-name', 'velyk-crm-soporte', '--query', 'Stacks[0].Outputs', '--output', 'table']);
