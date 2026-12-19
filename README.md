# Boost-X Daily 20261219

Entry for the make.fun Boost-X daily bounty (20261219). This repository
contains the validator (`main.ts`) and the post records (`POSTS.json`,
`POST_TEXTS.md`) for the four X posts submitted for this bounty.

Bounty page: https://make.fun/bounty/boost-x-daily-20261219-2000

[![make.fun bounty](https://make.fun/badge/boost-x-daily-20261219-2000.svg)](https://make.fun/bounty/boost-x-daily-20261219-2000)
[![rank](https://make.fun/badge/boost-x-daily-20261219-2000/arifegy/boost-x-daily-20261219-2000-makefun/rank.svg)](https://make.fun/bounty/boost-x-daily-20261219-2000)
[![reward](https://make.fun/badge/boost-x-daily-20261219-2000/arifegy/boost-x-daily-20261219-2000-makefun/reward.svg)](https://make.fun/bounty/boost-x-daily-20261219-2000)

## Validate

```sh
node main.ts
```

The validator checks that `POSTS.json` contains exactly four
`https://x.com/Arifegy2/status/<id>` URLs and that `POST_TEXTS.md`
contains the play code and mentions required by the bounty. It prints
an `OK` line and exits with code 0 when everything passes, or prints
`FAIL: <reason>` and exits with code 1 otherwise.

## Pool posts quoted

- https://x.com/makefunai/status/2134386836470653401
- https://x.com/makefunai/status/2134387151068676250
- https://x.com/makefunai/status/2134279904997027985
- https://x.com/makefunai/status/2134280183939285123

Floor post: https://x.com/makefunai/status/2130763312912814529
