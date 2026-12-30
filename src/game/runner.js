// Plugs the game into the hub's doors. The game itself is a separate download, fetched early enough
// not to be waited for: when a party forms, or at the latest when it leaves.
import { setMatchRunner } from '../match.js'
import { net } from '../net/net.js'

const load = () => import('./play.js')
let fetched = false
net.on('state', () => {
  const me = net.state?.players?.get(net.sessionId)
  if (fetched || !me || me.door < 0) return
  fetched = true
  load().catch(() => (fetched = false))
})
setMatchRunner(async (match, finish, tools) => {
  const { play } = await load()
  return play(match, finish, tools)
})
