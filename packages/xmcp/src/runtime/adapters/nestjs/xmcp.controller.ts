import { Post, Get, Options, Req, Res, Injectable } from "@nestjs/common";
import { Request, Response } from "express";
import { applyMcpCors } from "@/runtime/transports/http/cors";
import { XmcpService } from "./xmcp.service";

@Injectable()
export class XmcpController {
  constructor(private readonly xmcpService: XmcpService) {}

  @Post()
  async handleMcp(@Req() req: Request, @Res() res: Response): Promise<void> {
    return this.xmcpService.handleRequest(req, res);
  }

  @Get()
  handleGet(@Req() req: Request, @Res() res: Response): void {
    if (!applyMcpCors(res, HTTP_CORS_CONFIG, req.headers.origin)) return;
    res.status(200).json({
      jsonrpc: "2.0",
      error: {
        code: -32000,
        message: "Method not allowed. MCP requires POST requests.",
      },
      id: null,
    });
  }

  @Options()
  handleOptions(@Req() req: Request, @Res() res: Response): void {
    if (!applyMcpCors(res, HTTP_CORS_CONFIG, req.headers.origin)) return;
    res.status(204).send();
  }
}
