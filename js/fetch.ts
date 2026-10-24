import { run } from '../demo.mjs';
if (process.argv.some(a => !['--live', '--dry'].includes(a) && a.startsWith('--')) ||
    (process.argv.includes('--live') && process.argv.includes('--dry'))) throw new Error('Use --dry or --live');
console.log(JSON.stringify(await run('typescript-fetch', process.argv.includes('--live'), 'take_message')));
