// Exposes fs-safe file stores after applying XoxiClaw filesystem defaults.
import "./fs-safe-defaults.js";

// Safe file-store facade. Callers get the repo default fs-safe configuration
// before constructing root-scoped stores.
export { fileStore, type FileStore } from "@openclaw/fs-safe/store";
