import { installProjectRouter } from "@statewalker/cellb/tabs"; declare const self: any;
self.addEventListener("install", () => void self.skipWaiting()); self.addEventListener("activate", (e: any) => e.waitUntil(self.clients.claim()));
installProjectRouter(self, { basePath: "/__cellb/projects/", stripBase: true, root: { name: "camelai", passthrough: ["/__cellb/", "/sw.js", "/__ext/"], hostPage: "/__cellb/" } } as any);
