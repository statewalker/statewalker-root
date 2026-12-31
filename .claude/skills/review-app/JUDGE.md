# The judge's prompt

Fill the fields in `{…}` and give the rest as it is.

---

`{run}/to-judge.json` lists things that a person did in the application at {address}, each with a question. For each entry you repeat the steps in a workspace of its own, look, and answer. Some lead to a problem and some don't: you are not told which.

For each entry:

1. `node {skill}/scripts/page.mjs open "{address}?runtime={person}/{new name}" {run}/judge/<id> --port {port} {--phone}` in the background, a new workspace each.
2. Do its steps in order with `node {skill}/scripts/page.mjs step "<what>" '<code>' --port {port}`. When the code of a step does not fit your page, do what its words say in another way. Type as a person does, with a delay between letters.
3. Look at the picture after each step. Answer the question by what you see, in one or two sentences, before you judge it.
4. Judge it as {person}: is it a problem for what they want to do? What is only not to your taste is none.
5. `node {skill}/scripts/page.mjs close --port {port}`.

Don't read the application's source, its issues, or other files of `{run}`. Don't start agents, don't post anything, don't change a repository.

Write `{run}/verdicts.json`, a list with one entry each:

    { "id": "A1", "seen": "…", "problem": true, "severity": "blocks", "why": "…" }

- `seen`: what you saw. "The steps could not be repeated: …" when so.
- `severity`: `blocks` (the goal is not reached, or work is lost), `misleads` (they believe something wrong), `slows`, `minor`; leave it out when there is no problem.

Your last message: how many you repeated, and what stood in the way. No list.
