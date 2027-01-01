# A person's key outlives a browser, and a passkey lets a new one in

**Status**: accepted, 2027-01-01. The human chose "Safer keys, then passkeys" after a
[comparison of the platform's login](https://claude.ai/artifact/HH3qZrrL5oEJsJsRisWZvf) with
EmDash and Cloudflare OS. Tickets
[statewalker-platform#1073](https://github.com/statewalker/statewalker-platform/issues/1073) (keep
the key safe) and [#1074](https://github.com/statewalker/statewalker-platform/issues/1074) (passkeys).

## Context

A person is a public key; each of their browsers has a key of its own, which signs it in. A browser
may clear its data, and with one browser the key is then lost. A recovery link gave the name a new
person, so everything others had shared with them had to be shared again. A new browser needed an
invite or another device at hand.

## Decision

1. **The browser's key stays the daily sign-in, and the person stays the first key.** Anything else
   that proves who somebody is (another device, a passkey, a company's login later) only lets a new
   browser add its key. Access lists and tokens never name that proof.
2. **A recovery keeps the person** (`invite --recover`): a new key opens the name, every device and
   passkey before is dropped, and what others shared stays. Giving a name to somebody else is a
   different act with its own word (`--reassign`): what others shared with the person before ends,
   but the runtimes, files and settings under the name go to the new holder.
3. **A passkey vouches for one key, once.** It signs a digest of the host, the new browser's key and
   the host's one-use challenge. The host checks the page's exact address, that the person was
   verified, and the signature. The name is not in the digest, since the browser learns it from the
   passkey; the host looks the passkey up under that name.
4. **No attestation.** A device of the person vouches for the passkey it adds.
5. **The page says when one browser is the only way in**, once, and asks the browser to keep its
   data. The last device may leave only while a passkey is left.

## Considered

- **A passkey at every sign-in**, in place of the browser's key: a question each hour, or a session
  cookie, which the platform has none of.
- **Recovery that ends what was shared**, as before: it protects against a keeper who recovers a name
  for somebody else. A keeper can read the server's data anyway, and every lost browser paid for it.
- **Passwords or email as identity**: one more secret to leak, and an address is not a person.

## Consequences

- Whoever keeps the host can take over a name, with what was shared with it. So they could before,
  with more steps.
- A passkey belongs to one host name: moving to another domain needs an invite or a linked device.
- A proof that can be withdrawn elsewhere (a company's login) has to be asked at each sign-in, not
  only when a key is added. Nothing here does that yet.
