import { installProjectRouter } from "@statewalker/cellb/tabs";
declare const self: any;
self.addEventListener("install", () => void self.skipWaiting()); self.addEventListener("activate", (e: any) => e.waitUntil(self.clients.claim()));
installProjectRouter(self, { basePath: "/__cellb/projects/", root: { name: "cfos", passthrough: ["/__cellb/", "/cellb-sw.js"], hostPage: "/__cellb/", pageScript: "/__cellb/page-websocket.global.js" } });
