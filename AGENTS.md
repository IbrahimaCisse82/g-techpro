# Architecture rules

- Issued document PDFs use create-only storage writes and SHA-256 verification before signed URL delivery; this prevents silent replacement and detects missing or altered copies.
- Keep document PDF integrity helpers beside the Edge Function so deployment includes their dependencies and Deno tests cover the same code.