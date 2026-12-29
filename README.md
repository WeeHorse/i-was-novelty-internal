# I Was Novelty — Listening Room

A band listening board using SoundCloud's official widget. Playback remains on SoundCloud; reactions, comments and Blue/Orange moves are stored in D1. The board is manually curated by Ben (case-insensitive name), independent of stars. Every track occupies one section, can be moved to any other section, and can be reordered within its section. Shortlist is limited to 10. All members see the same layout; the server authorizes layout changes only for the name Ben. Existing shortlist and placements become the initial board; new tracks append to default sections. Initially, album tracks use playlist order and remaining tracks are split between Blue and Orange. Each track can receive one star per (case-insensitive) member name. Shared-password access is intentionally lightweight, not individual identity verification.

## Configuration

Set `BAND_PASSWORD` and `DEMOS_PLAYLIST` as server-only secrets. Never commit private playlist tokens or passwords. The latter is the full SoundCloud demos playlist URL. The two public playlist URLs are in the API route. The site must be publicly reachable at the hosting layer so the application's password check can allow members without ChatGPT accounts.

Built with Vinext, Cloudflare Workers, and D1. Generate migrations with `npm run db:generate` and apply them before deployment. The GitHub repository contains source, not live feedback data. Do not put D1 exports in this public repository.
