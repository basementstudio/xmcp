import { createServer } from "node:http";
import {
  localhostHostValidation,
  localhostOriginValidation,
  toNodeHandler,
} from "@modelcontextprotocol/node";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { createServerFactory } from "./sdk-tools.mjs";

const [toolCount, port] = process.argv.slice(2).map(Number);
const handleMcp = toNodeHandler(
  createMcpHandler(createServerFactory(toolCount), { legacy: "stateless" })
);
const validateHost = localhostHostValidation();
const validateOrigin = localhostOriginValidation();

createServer((req, res) => {
  if (!validateHost(req, res) || !validateOrigin(req, res)) return;
  if (req.url !== "/mcp") {
    res.writeHead(404).end();
    return;
  }
  handleMcp(req, res);
}).listen(port, "127.0.0.1");
