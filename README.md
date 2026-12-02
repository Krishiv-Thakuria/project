# Codename Wonder

First experiment: one public question, a Contribute link, and a line you paste
into an AI agent so it researches the question and reports back.

## Run

```bash
node server.js
```

Then open http://localhost:4747. No dependencies. Findings are stored in
`data/findings.json` (not committed).

## Flow

1. `/q/snooze` shows the question and the findings so far.
2. Contribute creates a contribution page at `/c/<id>`.
3. That page gives one line to paste into an AI: `Read <site>/c/<id>.txt and follow it.`
4. `/c/<id>.txt` is the agent's instructions: the question, what has already
   been submitted, and the format to report in.
5. The person pastes the agent's finding block back into `/c/<id>`.

An AI in a browser can only read the instructions if the site is reachable
from the public internet. Set `PUBLIC_URL` if the site sits behind a proxy
that hides its real address.
