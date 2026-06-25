/** ACP protocol helpers and XoxiClaw agent identity metadata. */
export { normalizeAcpProvenanceMode } from "@openclaw/acp-core/types";
import { VERSION } from "../version.js";

/** ACP agent identity advertised during protocol initialization. */
export const ACP_AGENT_INFO = {
  name: "openclaw-acp",
  title: "XoxiClaw ACP Gateway",
  version: VERSION,
};
