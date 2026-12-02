// Empaqueta el agente para Lambda. El SDK de AWS ya viene en el runtime nodejs22.x.
import { build } from 'esbuild';

await build({
  entryPoints: ['src/agent.mjs'],
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  external: ['@aws-sdk/*'],
  minify: true,
  outfile: 'build/index.mjs',
});
console.log('build/index.mjs listo');
