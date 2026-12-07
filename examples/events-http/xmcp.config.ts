import { XmcpConfig } from "xmcp";

const config: XmcpConfig = {
  http: true,
  paths: {
    tools: false,
    prompts: false,
    resources: false,
    skills: false,
  },
};

export default config;
