import { host } from "./host-shim.js";
export const email = (m) => host().api.email(m);
