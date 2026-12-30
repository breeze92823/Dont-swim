---
canDie: true
hasScore: true
rewards: true
videoItems: true
badges: true
store: false
notApplicable:
  gems: "The game sells nothing for Gems. Everything is bought with Coins earned by playing."
  store: "Same reason: no products for Gems."
---

# Don't Swim

3D co-op platformer about crossing flooded halls without meeting what lives in the water. This repository is the client (Vite; build `npm run build`, output `dist/`). The game server (Colyseus) is a separate repository.

- **Dying:** every catch by the worm. Bloxity's death screen is shown each time (`src/game/ui/death.js`); respawn only when `death.respawn()` returns true. A video revive is the one exception, checked by the server.
- **Boards (10):** highest stage, wins, coins, Endless (weekly), and the fastest Stage 1 from each of the six doors. Sent by the server.
- **Videos:** revive, double the last stage's Coins, open a chest again, a shorter wait for the free gift, and three items (Medic Pack, Extra Flare, Toxic Worm).
- **Screens declared:** lobby, panel, gameplay. No banners are asked for during play: the last screen's banners are hidden when play starts, and nothing inside a match (cleared card, shop, bag, gift) is a banner screen. 'panel' is for the hub's windows only.
- **Rooms:** the room reported to Bloxity is always the hub (up to 20 players). Friends land in the same hub and go through the same door to share a game of up to 10.
