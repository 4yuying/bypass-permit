#!/usr/bin/env node
import { main } from "../src/cli.mjs";

main(process.argv.slice(2)).catch((err) => {
  console.error(`bypass-permit error: ${err?.message ?? err}`);
  if (process.env.BYPASS_PERMIT_DEBUG) console.error(err?.stack);
  process.exit(1);
});
