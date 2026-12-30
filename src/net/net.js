// The connection to the hub server. One small interface whatever is behind it:
//   net.on(type, fn)   'state' | 'profile' | 'boards' | 'result' | 'startMatch' | 'status' | 'hello'
//   net.send(type, message)
//   net.state          { players: Map(id -> player), doors, limitedLeft, limitedEnds, knobs } or null
//   net.status         'connecting' | 'online' | 'reconnecting' | 'offline' (local rules, development)
import { boxityEnv } from '../boxityEnv.js'
import { DEV_MODE, NET } from '../config.js'
import * as bloxity from '../bloxity.js'

const listeners = new Map()
let room = null // Colyseus room
let client = null // and the client that joined it: the same server
let local = null
let relay = ''
let wanted = false // false once we leave on purpose
let attempt = 0

export const net = {
  status: 'connecting',
  sessionId: '',
  clockOffset: 0, // server time - ours, ms
  get state() {
    return local?.state ?? (room?.state?.players ? room.state : null)
  },
  on(type, fn) {
    if (!listeners.has(type)) listeners.set(type, new Set())
    listeners.get(type).add(fn)
    return () => listeners.get(type).delete(fn)
  },
  send(type, message) {
    if (local) local.send(type, message)
    else if (room && net.status === 'online') room.send(type, message)
  },
  // What an invite must carry to land in this very room.
  get inviteRoom() {
    return room ? (relay ? `${relay}~${room.roomId}` : room.roomId) : ''
  },
  get roomId() {
    return room?.roomId ?? ''
  },
  // A place in another room on the hub's own server (a game, see src/game/play.js).
  joinSeat: (seat) => client.consumeSeatReservation(seat),
  connect,
  leave() {
    wanted = false
    room?.leave()
    local?.leave()
  },
}

function emit(type, payload) {
  for (const fn of listeners.get(type) ?? []) fn(payload)
}
function setStatus(s) {
  if (net.status === s) return
  net.status = s
  emit('status', s)
}

const DEV = import.meta.env.DEV || DEV_MODE
// Development joins the server on this machine directly; there is no local matchmaker. A page inside
// Boxity (or told to be prod or stage) always goes through Boxity's.
const direct = () => DEV && (DEV_MODE || (boxityEnv().env === 'local' && !bloxity.embedded()))
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const params = new URLSearchParams(location.search)

// Development keeps a save per browser profile (per tab with ?guest=1, to test two players at once).
function devId() {
  if (!DEV) return undefined
  try {
    const store = params.has('guest') ? sessionStorage : localStorage
    let id = store.getItem('dont-swim-dev')
    if (!id) store.setItem('dont-swim-dev', (id = Math.random().toString(36).slice(2, 12)))
    return id
  } catch {
    return undefined
  }
}

// Development: cut the line without saying goodbye, as a tunnel would.
export const dropForTest = () => room?.connection.close(4010)

export const playerName = () => params.get('name') || (bloxity.authState.user || bloxity.authState.guest ? bloxity.displayName() : `Guest${(devId() ?? 'x').slice(0, 4)}`)

function joinOptions() {
  const look = bloxity.myLook()
  return { token: bloxity.getToken(), name: playerName(), devId: devId(), outfitKey: look.outfitKey, equipped: lookJson(look) }
}
export const lookJson = (look) => (look.equipped ? JSON.stringify({ ...look.equipped, avatar: undefined, proportions: look.proportions ?? undefined }) : '')

async function connect() {
  wanted = true
  if (DEV && params.has('offline')) return goLocal()
  const { Client } = await import('@colyseus/sdk')
  const started = Date.now()
  for (let delay = 500; wanted; delay = Math.min(8000, delay * 1.8)) {
    const mine = ++attempt
    try {
      const joined = await join(Client)
      if (!wanted || mine !== attempt) return void joined.leave()
      return attach(joined)
    } catch (err) {
      console.info('[net] could not join:', err?.message ?? err)
      if (direct()) return goLocal()
      if (Date.now() - started > NET.giveUpMs) setStatus('reconnecting') // say so, and keep trying
      await wait(delay)
    }
  }
}

async function join(Client) {
  const options = joinOptions()
  // (location.hostname: a phone opening the page from this PC needs the PC's address too.)
  if (direct()) {
    client = new Client(`ws://${location.hostname}:2567`)
    const id = params.get('roomId')
    if (id) {
      try {
        return await client.joinById(id, options)
      } catch {
        // Gone or full.
      }
    }
    return client.joinOrCreate(NET.room, options)
  }
  // A friend's invite or the game page's Join button: that room first.
  const wantedRoom = lastRoom ?? bloxity.launchRoomId()
  lastRoom = null
  if (wantedRoom) {
    try {
      const at = await bloxity.locateRoom(wantedRoom)
      if (at) {
        client = new Client(at.endpoint)
        const r = await client.joinById(at.roomId, options)
        relay = at.relayRoomId || ''
        return r
      }
    } catch (err) {
      console.info('[net] that room is gone or full:', err?.message ?? err)
    }
  }
  const { endpoint, relayRoomId } = await bloxity.resolveServerEndpoint(bloxity.authState.user?._id)
  client = new Client(endpoint) // a new one per endpoint
  const r = await client.joinOrCreate(NET.room, options)
  relay = relayRoomId || ''
  return r
}
let lastRoom = null

function attach(r) {
  room = r
  local = null
  net.sessionId = r.sessionId
  r.onStateChange(() => emit('state'))
  for (const type of ['profile', 'boards', 'result', 'startMatch']) r.onMessage(type, (m) => emit(type, m))
  r.onMessage('hello', (m) => {
    net.clockOffset = m.now - Date.now()
    emit('hello', m)
  })
  r.onMessage('serverError', () => emit('result', { action: 'load', ok: false, error: 'saving' }))
  // The same account opened the game somewhere else: stop, or the two would keep evicting each other.
  r.onMessage('replaced', () => {
    wanted = false
    setStatus('replaced')
    emit('result', { action: 'load', ok: false, error: 'replaced' })
  })
  // This server is being replaced: hop to a fresh one.
  r.onMessage('drain', () => {
    if (room === r) r.leave()
  })
  r.onDrop?.(() => room === r && setStatus('reconnecting'))
  r.onReconnect?.(() => {
    if (room !== r) return
    net.sessionId = r.sessionId
    setStatus('online')
  })
  r.onLeave(() => {
    if (room !== r) return
    room = null
    emit('state')
    if (!wanted) return
    setStatus('reconnecting')
    void connect()
  })
  r.onError((code, message) => console.info('[net] room error', code, message))
  setStatus('online')
  bloxity.updateRoom(net.inviteRoom)
  void bloxity.reportParty(r.roomId)
  emit('joined')
  emit('state')
}

async function goLocal() {
  const { localHub } = await import('./local.js')
  console.info('[net] no server: running the hub offline with local rules')
  local = localHub(emit, playerName())
  net.sessionId = local.sessionId
  setStatus('offline')
  emit('joined')
  emit('state')
}

