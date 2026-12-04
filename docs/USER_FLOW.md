# User flows — draft
Host signs into admin → uploads photos/music → creates questions → opens display URL on TV → starts activity → monitors submissions → advances activity → ends event.
Participant scans persistent QR (proposed) → enters optional display name → sees active activity → writes response or selects quiz answer → submits → receives success/error → follows next activity automatically. Preserve unsent draft when activity changes and warn before discarding.
Display opens homepage → receives activity state → renders matching screen → receives approved live updates → reconnects and fetches current snapshot if disconnected.
Memories: admin uploads/reorders → display cycles photos; fallback when none.
Sharing/tree/prayer: host selects prompt → participants submit → server validates → moderation/consent rules → display renders eligible messages.
Quiz: lobby → question open → answer lock → reveal → leaderboard → next round → final results. Timing authoritative on server; no answer key delivered early.
Admin: preview before publishing changes; confirm delete/reset. Reconnect should not replay actions twice.