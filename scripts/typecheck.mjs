// Run the frontend TypeScript compiler without emitting files.

import { frontendTsc, runSync } from "./setup.mjs";

const result = runSync(process.execPath, [frontendTsc(), "--noEmit", "-p", "frontend"]);
process.exit(result.status ?? 1);
