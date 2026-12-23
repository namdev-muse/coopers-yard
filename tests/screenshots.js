// The Cooper's Yard v0.3.0 — capture the evidence set.
// The render check already refreshes the same captures; this entry
// exists so a milestone can re-shoot without the assertions.
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
execFileSync(process.execPath, [path.join(here, 'render-check.js')], { stdio: 'inherit' });
