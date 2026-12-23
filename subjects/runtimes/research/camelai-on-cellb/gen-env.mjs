import { randomBytes as r, generateKeyPairSync } from "node:crypto"; import { writeFileSync } from "node:fs";
const jwk = {...generateKeyPairSync("ed25519").privateKey.export({format:"jwk"}),kid:"lab-1"};
const h=()=>r(32).toString("hex");
writeFileSync("env.json", JSON.stringify({ camelrun:{ADMIN_SECRET:h(),VAULT_SECRET:h(),TOOL_IDENTITY_PRIVATE_JWK:JSON.stringify(jwk)},
 camelai:{TOKEN_SIGNING_SECRET:h(),INTEGRATION_SECRET_KEY:h(),ADMIN_API_KEY:h(),DO_RPC_CAPABILITY_KEY:h(),LOCAL_ARTIFACTS_SECRET:h()}},null,1),{mode:0o600});
