# Security notes

## Current release scope

NAQLA 0.1 is a browser-only local-play application. It does not provide accounts, multiplayer networking, chat, cloud storage, payment processing, or server APIs.

## Data handling

- Game moves and PGN import are processed in the browser.
- Interface language and theme preferences are stored in local browser storage.
- PGN export is initiated by the user as a local download.
- Do not paste private information into PGN headers.

## Development requirements

- Never commit API keys, tokens, passwords, service-role keys, or private credentials.
- Do not add authentication or multiplayer until server-side authorization, rate limits, abuse controls, and data retention policies are designed and tested.
- Treat imported PGN as untrusted user input and keep parsing on the client unless there is a reviewed reason to move it server-side.
- Do not describe local play as online play or static educational tips as engine analysis.

## Reporting

Please report security concerns privately to the repository owner rather than publishing exploit details in an issue.
