import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { createServerFactory } from "./sdk-tools.mjs";

serveStdio(createServerFactory(Number(process.argv[2])));
