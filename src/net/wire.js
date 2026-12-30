import { FAST_KEYS } from '../shared/rules.js'

// Offline boards: just this player, in the shape the server sends.
export function BOARD_LOCAL(name, p) {
  const values = { runs: p.runs, coins: p.coinsEarned, ...Object.fromEntries(FAST_KEYS.map((k) => [k, p.best[k] ?? 0])) }
  const boards = {}
  for (const k in values) boards[k] = values[k] ? [[name, values[k], true]] : []
  return { boards, mine: values }
}
