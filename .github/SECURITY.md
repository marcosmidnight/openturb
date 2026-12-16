# Security policy

Please **do not open public issues for vulnerabilities**. Use GitHub's [private vulnerability reporting](https://github.com/marcos-midnight/openturb/security/advisories/new) or email [marsantosandr@icloud.com](mailto:marsantosandr@icloud.com) instead. You will get an answer within a week.

In scope: script injection through configuration or attributes, bypasses of config validation, collector authentication, token forgery, denial of service against the collector with small requests, and leaks of data between sessions.

Out of scope: forged analytics events sent through the public endpoints with valid tokens (analytics are directional by design, see `docs/analytics.md`) and issues requiring a compromised page that embeds the player.

Only the latest minor release receives fixes.
