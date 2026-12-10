# Ideas — bettracker

Ideas the owner mentioned that are not planned (maybe later, maybe never). Never built from directly:
"promote I-n" moves one to `FEATURE_BACKLOG.md`. IDs are I-1, I-2, ... (never reused). Rules: CLAUDE.md,
"Feature backlog, built list and ideas".

- I-1 — Screenshot intake (parked: needs a vision API, which costs money). Paste (Ctrl+V) or drag and drop one or many bet-slip screenshots, in any order, mixing placed and settled bets; a vision model fills in the bet and its legs. No per-bet confirmation; only low-confidence reads go to a "Check these" pile, fixed by picking from lists. Add a book bet ID field; ignore duplicates by book + bet ID. A screenshot of a settled bet settles the matching pending bet (by book + bet ID, else book + game + selection + stake + odds). Keep the original image attached to the bet. Later: phone intake via share sheet. To revisit: free options (a provider's free tier, or in-browser OCR). Looked at on 2026-12-05: Google's Gemini API pricing page lists image input as free of charge on its free tier, but the free daily request caps were cut hard in Dec 2025 (reports of about 20 requests a day on one model; the real cap shows only in Google AI Studio) and free-tier data is used to improve Google's products; in-browser OCR (e.g. Tesseract.js) has no cap and no cost but needs a hand-written reader per bookmaker layout. Owner will try the Zort app first before anything is added. (2026-11-22) [why: waiting]
- I-2 — Fixture picker (parked: needs a free schedule data source). Pick the game from a list of today's fixtures instead of typing it. (2026-11-22) [why: waiting]
- I-3 — Labels in filters and Analytics (left for later in BT-27). Filter the Bets page by label; a per-label breakdown in Analytics. (2026-11-23) [why: later]
