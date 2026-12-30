// The Bloxity (Legion) SDK facade. Every SDK call goes through here. Nothing
// here may throw when the SDK is missing: a blocked sdk.bloxity.io leaves the
// game fully playable on the default avatar and keyboard controls.
// Docs: https://docs.bloxity.io/#html5
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { GAME_SLUG, GAME_TITLE, SETTINGS, DEV_MODE, coerceSetting } from './config.js'
import { boxityEnv } from './boxityEnv.js'
import { FAST_KEYS } from './shared/rules.js'

export function sdk() {
  if (DEV_MODE) return null
  return (typeof window !== 'undefined' && window.Legion && window.Legion.SDK) || null
}

// --- State --------------------------------------------------------------
export const settings = {}
for (const key of Object.keys(SETTINGS)) settings[key] = coerceSetting(key, SETTINGS[key].def)

// `user` is only written from onUserChanged (re-reading getUser()). `ready`
// flips once auth has settled so the signed-in avatar load isn't pre-empted.
export const authState = { ready: false, user: null, guest: null }

let latestEquipped = null
let latestProportions = null
const avatarListeners = new Set()
const proportionListeners = new Set()
const authListeners = new Set()
const settingListeners = new Set()
const respawnListeners = new Set()
const emoteListeners = new Set()
const chatListeners = new Set()
const breakListeners = new Set()
const unsubscribers = []

function emit(listeners, ...args) {
  for (const fn of listeners) {
    try {
      fn(...args)
    } catch (err) {
      console.warn('[bloxity] listener threw', err)
    }
  }
}

// Fires on any customizer change (may fire twice: optimistic, then confirmed;
// keep handlers idempotent). Each returns an unsubscribe.
export function onAvatarChanged(fn) {
  avatarListeners.add(fn)
  return () => avatarListeners.delete(fn)
}
export function onProportionsChanged(fn) {
  proportionListeners.add(fn)
  return () => proportionListeners.delete(fn)
}
export function subscribeAuth(fn) {
  authListeners.add(fn)
  fn(authState)
  return () => authListeners.delete(fn)
}
// fn(key, value) on every change of a SETTINGS key (already coerced).
export function onSetting(fn) {
  settingListeners.add(fn)
  return () => settingListeners.delete(fn)
}
// The portal's own pause-menu "Respawn" button.
export function onRespawnRequest(fn) {
  respawnListeners.add(fn)
  return () => respawnListeners.delete(fn)
}

// fn(emoteId | null) when the player picks an emote in Boxity's own wheel, or stops it.
export const onEmote = (fn) => (emoteListeners.add(fn), () => emoteListeners.delete(fn))
// fn({ userId, text, isLocalPlayer, seconds }) for every (already filtered) message in the room.
export const onChat = (fn) => (chatListeners.add(fn), () => chatListeners.delete(fn))
// fn(true) when an ad starts over the game, fn(false) when it is over.
export const onAdBreak = (fn) => (breakListeners.add(fn), () => breakListeners.delete(fn))

// --- Auth ---------------------------------------------------------------
// The SDK fires onUserChanged immediately with a null user, then again once the
// portal handshake answers; a null user only settles auth after a grace period.
const GUEST_SETTLE_MS = 2500
let settleTimer = null

function settleAuth() {
  settleTimer = null
  if (authState.ready) return
  authState.ready = true
  emit(authListeners, authState)
}

function onUser() {
  const SDK = sdk()
  const user = SDK ? SDK.auth.getUser() : null
  latestEquipped = null // a different account's equip event must not linger
  latestProportions = null

  if (user || authState.ready) {
    if (settleTimer) clearTimeout(settleTimer)
    settleTimer = null
    authState.ready = true
  } else if (!settleTimer) {
    settleTimer = setTimeout(settleAuth, GUEST_SETTLE_MS)
  }
  authState.user = user
  try {
    authState.guest = user || typeof SDK.auth.getGuest !== 'function' ? null : SDK.auth.getGuest()
  } catch {
    authState.guest = null
  }
  emit(authListeners, authState)
}

// Name for the HUD badge.
export function displayName() {
  const u = authState.user
  if (u) return u.displayName || u.username || u.name || 'Player'
  const g = authState.guest
  if (g) return g.displayName || g.username || g.name || 'Guest'
  return sdk() ? 'Guest' : 'Offline'
}

// The player's Bloxity profile picture (user, else the guest's derived one) as an absolute
// http(s) URL, '' when there is none. Relative paths resolve against the CDN (staticUrl).
export function getPfp() {
  const raw = authState.user?.pfp || authState.guest?.pfp
  if (typeof raw !== 'string' || !raw) return ''
  try {
    const url = new URL(raw, boxityEnv().staticUrl)
    return /^https?:$/.test(url.protocol) ? url.href : ''
  } catch {
    return ''
  }
}

// --- Init ---------------------------------------------------------------
let initialised = false

// Same ids as the server's BOARDS (Dont-swim-backend/src/boxity.ts). Declared here so Boxity shows its
// trophy button; the scores themselves only ever come from the server.
const BOARDS = [
  { id: 'stage', label: 'Highest Stage' },
  { id: 'wins', label: 'Most Wins' },
  { id: 'coins', label: 'Top Coins', format: 'compact' },
  { id: 'endless', label: 'Endless This Week', reset: 'weekly' },
  ...FAST_KEYS.map((k) => {
    const [mode, d] = k.split('-')
    return { id: `fast-${k.toLowerCase()}`, label: `Fastest ${d[0].toUpperCase()}${d.slice(1)}${mode === 'lightsOut' ? ' Lights Out' : ''}`, format: 'time', order: 'asc' }
  }),
]

function safely(fn) {
  try {
    return fn()
  } catch (err) {
    console.warn('[bloxity]', err?.message ?? err)
    return undefined
  }
}

export function init() {
  if (initialised) return
  initialised = true

  const SDK = sdk()
  if (!SDK) {
    if (DEV_MODE) console.info('[bloxity] VITE_DEV_MODE=true: skipping SDK/CDN, running on the default avatar')
    else console.info('[bloxity] SDK not loaded: running offline on the default avatar')
    authState.ready = true
    emit(authListeners, authState)
    return
  }

  try {
    SDK.init({ gameSlug: GAME_SLUG })
    // Straight after init, before anything is loaded: this is what makes Boxity show its buttons.
    safely(() => SDK.game.registerFeature('emotes'))
    safely(() => SDK.game.registerFeature('walks'))
    safely(() => SDK.ads.declareScreens({ lobby: {}, panel: {}, gameplay: {} }))
    safely(() => SDK.leaderboard.define(BOARDS))
    safely(() => unsubscribers.push(SDK.ads.onBreakStart(() => emit(breakListeners, true)), SDK.ads.onBreakEnd(() => emit(breakListeners, false))))
    safely(() =>
      unsubscribers.push(
        SDK.chat.onMessage((m) => emit(chatListeners, { userId: String(m.userId ?? '').replace(/^legion_/, ''), text: SDK.chat.bubbleText(m), isLocalPlayer: !!m.isLocalPlayer, seconds: SDK.chat.bubbleSeconds || 4 })),
      ),
    )
    SDK.game.loadingStep(`Loading ${GAME_TITLE}`)

    for (const key of Object.keys(SETTINGS)) {
      const off = SDK.settings.listen(key, (raw) => {
        const next = coerceSetting(key, raw)
        if (settings[key] === next) return
        settings[key] = next
        emit(settingListeners, key, next)
      })
      if (typeof off === 'function') unsubscribers.push(off)
    }
    SDK.settings.triggerAll?.()

    unsubscribers.push(SDK.auth.onUserChanged(onUser))

    if (typeof SDK.avatar?.onAvatarChanged === 'function') {
      unsubscribers.push(
        SDK.avatar.onAvatarChanged((equipped) => {
          // The event payload wins over getEquipped(), which can lag the event.
          if (equipped && typeof equipped === 'object') latestEquipped = equipped
          emit(avatarListeners)
        }),
      )
    }
    if (typeof SDK.avatar?.onProportionsChanged === 'function') {
      unsubscribers.push(
        SDK.avatar.onProportionsChanged((proportions) => {
          if (proportions && typeof proportions === 'object') latestProportions = proportions
          emit(proportionListeners)
        }),
      )
    }

    unsubscribers.push(
      SDK.player.onEvent((event, data) => {
        if (event === 'respawn_request') emit(respawnListeners)
        else if (event === 'play_emote' && data) emit(emoteListeners, String(data))
        else if (event === 'stop_emote') emit(emoteListeners, null)
      }),
    )

  } catch (err) {
    console.warn('[bloxity] init failed; running without the SDK', err)
    authState.ready = true
    emit(authListeners, authState)
  }
}

export function loadingStep(text) {
  try {
    sdk()?.game.loadingStep(text)
  } catch {
    // Non-fatal.
  }
}

let announcedFirstFrame = false

// Call once the scene has rendered: tells the portal loading is done.
export function notifyFirstFrame() {
  if (announcedFirstFrame) return
  announcedFirstFrame = true
  const SDK = sdk()
  if (!SDK) return
  try {
    SDK.game.loadingEnd()
  } catch {
    // Non-fatal.
  }
}

export function teardown() {
  for (const off of unsubscribers.splice(0)) safely(off)
}

// --- Avatar accessors (null when the SDK is unavailable or the call throws) ---
export function getEquippedAvatar() {
  if (latestEquipped) return latestEquipped
  try {
    return sdk()?.avatar.getEquipped() ?? null
  } catch {
    return null
  }
}

// { height, shoulderWidth, armLength, legOffsetX, torsoScaleX, neckHeight,
// headScale }, normalised around 1.0; loader.js applyProportions() consumes it.
export function getProportions() {
  try {
    const current = sdk()?.avatar.getProportions()
    return latestProportions ? { ...current, ...latestProportions } : current ?? null
  } catch {
    return latestProportions
  }
}

// Skin texture URL with the worn face, shirt and pants already drawn on.
export function getSkinTextureUrl() {
  try {
    const url = sdk()?.avatar?.getSkinTextureUrl?.()
    return typeof url === 'string' && url ? url : null
  } catch {
    return null
  }
}

// --- Game server ------------------------------------------------------
// Bloxity hosting has no fixed socket URL: the matchmaker picks a pod with room (or wakes one) and
// the SDK returns its endpoint (the dev channel reaches the dev backend, prod the prod one). Each
// endpoint is pinned to one pod, so net.js builds a new Client per resolve.
export function canResolveServer() {
  try {
    return typeof sdk()?.net?.resolveEndpoint === 'function'
  } catch {
    return false
  }
}
// { endpoint, relayRoomId }: relayRoomId is the matchmaker relay pinning the pod (the endpoint is
// {playUrl}/v1/ws/<relayRoomId>). Rejects (net.js retries with backoff) when the matchmaker can't answer.
export async function resolveServerEndpoint(userId) {
  const { endpoint, roomId, cold } = await sdk().net.resolveEndpoint(GAME_SLUG, userId ? { userId } : undefined)
  if (cold) console.info('[net] waking up a server...')
  return { endpoint, relayRoomId: roomId }
}

// The ?roomId= the page was opened with: the game page's Open Rooms Join button (a bare Colyseus
// room id) or a friend invite (what updateRoom() reported: "<relayRoomId>~<colyseusRoomId>").
export function launchRoomId() {
  try {
    return new URLSearchParams(location.search).get('roomId') || ''
  } catch {
    return ''
  }
}

// Where a launch room lives: { endpoint, roomId, relayRoomId }, or null when it is gone, full or
// can't be found. A bare id needs the matchmaker's cross-pod directory (a plain joinById through
// any relay would usually land on another pod); a relay~room id is joined through its relay.
export async function locateRoom(id) {
  const { playUrl } = boxityEnv()
  if (!id) return null
  const base = playUrl.replace(/\/$/, '')
  const [relay, roomId] = id.includes('~') ? id.split('~', 2) : ['', id]
  if (relay) return { endpoint: `${base.replace(/^http/i, 'ws')}/v1/ws/${encodeURIComponent(relay)}`, roomId, relayRoomId: relay }
  const res = await fetch(`${base}/v1/dir/${encodeURIComponent(GAME_SLUG)}/list`)
  const rooms = res.ok ? (await res.json())?.rooms ?? [] : []
  const r = rooms.find((r) => r.colyseusRoomId === roomId && !r.locked && r.players < r.maxPlayers)
  return r ? { endpoint: r.joinUrl, roomId: r.colyseusRoomId, relayRoomId: r.relayRoomId } : null
}

// Reports the room this player is in ('' = not in a joinable room), so the portal's friend invites
// land in it.
export function updateRoom(roomId, squadId) {
  try {
    sdk()?.game?.updateRoom?.(roomId, squadId)
  } catch {
    // Ignore.
  }
}

// --- Portal -----------------------------------------------------------
export function showMenu() {
  try {
    sdk()?.portal.showMenu(true)
  } catch {
    // Ignore.
  }
}

// Where Boxity draws its own controls over the game: the toolbar in the top-left corner and
// the chat feed under it, as [{ id, left, top, width, height }] in CSS px. fn runs now and on
// every change (resize, toolbar change). Without the SDK (dev mode, blocked CDN) it gets the
// default footprint the SDK itself assumes until the portal reports, so the HUD is laid out
// the same everywhere. Returns an unsubscribe.
export function onReservedAreas(fn) {
  try {
    const off = sdk()?.ui?.onReservedAreasChange?.((areas) => fn(Array.isArray(areas) ? areas : []))
    if (typeof off === 'function') return off
  } catch {
    // Fall back to the estimate below.
  }
  const update = () => fn(estimatedReservedAreas(window.innerWidth, window.innerHeight))
  window.addEventListener('resize', update)
  update()
  return () => window.removeEventListener('resize', update)
}

// The SDK's estimate (legion-sdk ui.estimatedAreas): an 8 px margin round one row of buttons,
// the whole width on narrow phones, and the chat feed under it.
function estimatedReservedAreas(w, h) {
  const compact = w < 640 || h <= 500
  const toolbarHeight = 16 + (w < 640 ? 32 : w < 768 ? 40 : 44)
  const chatWidth = compact ? Math.min(w * 0.7, 260) : Math.min(w * 0.8, 360)
  return [
    { id: 'toolbar', left: 0, top: 0, width: Math.min(w, w < 480 ? w : 330), height: toolbarHeight },
    { id: 'chat', left: 0, top: toolbarHeight, width: Math.round(chatWidth + 8), height: compact ? 140 : 180 },
  ]
}


// Running inside Boxity? Then Boxity draws the menu, settings, invite and sign-in itself, and its
// publishing rules forbid the game from drawing its own copies.
export const embedded = () => !!safely(() => sdk()?.portal.isEmbeddedInLegion())
export const showLogin = () => safely(() => sdk()?.auth.showAuthPopup())
export const canLogin = () => !!sdk() && !embedded() && !authState.user
export const getToken = () => safely(() => sdk()?.auth.getToken()) || ''

// The game's own settings window writes through the SDK, so the portal and every other Boxity game
// agree. Without the SDK the value is just applied.
export function changeSetting(key, value) {
  const next = coerceSetting(key, String(value))
  if (settings[key] !== next) {
    settings[key] = next
    emit(settingListeners, key, next)
  }
  safely(() => sdk()?.settings.set?.({ [key]: next }))
}

// A link that brings a friend into this hub.
export function inviteLink(roomId) {
  const link = safely(() => sdk()?.social.getInviteFriendsLink({ roomId }))
  if (link) return link
  const url = new URL(location.href)
  url.search = roomId ? `?roomId=${encodeURIComponent(roomId)}` : ''
  return url.href
}
// "Alex joined you": Boxity only shows it for the player's friends.
export const playerJoined = (name) => safely(() => sdk()?.game.playerJoined(name))
export const playerInRoom = (name) => safely(() => sdk()?.game.playerInRoom(name))
export const gameplay = (on) => safely(() => (on ? sdk()?.game.gameplayStart() : sdk()?.game.gameplayEnd()))

// Which of our screens is open, for Boxity's banners: 'gameplay' walking about, 'lobby' in a party,
// 'panel' with a window open.
let screenNow = ''
export function screen(type) {
  if (type === screenNow) return
  screenNow = type
  // No banners while playing: take down the last screen's before reporting this one.
  if (type === 'gameplay') safely(() => sdk()?.ads.hideScreen())
  safely(() => sdk()?.ads.screen(type))
}

// --- Boxity party (friends who launched the game together) ---
// Hosted games are seated together by the matchmaker; this only confirms where the player landed.
export async function reportParty(roomId) {
  try {
    const party = await sdk()?.party?.getLaunch()
    if (party) sdk().party.joined(roomId)
  } catch {
    // Playing alone.
  }
}

// --- Rewarded videos: resolve to a single-use token for the server, or say why not ---
export const adsAvailable = () => !!safely(() => sdk()?.ads.isAvailable())
export async function rewardedAd(placement) {
  const r = (await safely(() => sdk()?.ads.showRewarded(placement))) ?? { status: 'disabled' }
  return r.status === 'completed' && r.rewardToken ? { token: r.rewardToken } : { reason: r.status }
}
export async function videoItems() {
  const config = await safely(() => sdk()?.videoRewards.getConfig())
  return config?.enabled ? config.items.filter((i) => i.enabled) : []
}
export async function watchItem(id) {
  const r = (await safely(() => sdk()?.videoRewards.watchItem(id))) ?? { status: 'disabled' }
  return r.status === 'completed' && r.rewardToken ? { token: r.rewardToken } : { reason: r.status, wait: r.retryAfterMs }
}

// Why a video did not count, in words.
export const videoTrouble = (r) => (r.wait ? `Next video in ${Math.ceil(r.wait / 1000)} s` : 'No video right now. Try again later.')
// How many times a video may bring the player back in one run, as Boxity's admins set it.
export async function revivesPerRun() {
  if (!adsAvailable()) return 0
  const config = await safely(() => sdk()?.videoRewards.getConfig())
  if (!config) return 1
  return config.revive?.enabled === false ? 0 : config.revive?.perRun ?? 1
}
export async function watchRevive() {
  const r = (await safely(() => sdk()?.videoRewards.watchRevive())) ?? { status: 'disabled' }
  return r.status === 'completed' && r.rewardToken ? { token: r.rewardToken } : { reason: r.status, wait: r.retryAfterMs }
}
// The small offer now and then. Boxity decides when: call at a calm moment, at most every 10 s.
export async function popupTurn() {
  if (!adsAvailable()) return null
  if (!(await safely(() => sdk()?.videoRewards.takePopupTurn()))) return null
  const config = await safely(() => sdk()?.videoRewards.getConfig())
  return { seconds: config?.popup?.showSec ?? 8, items: (config?.items ?? []).filter((i) => i.enabled) }
}
export const popupDismissed = () => safely(() => sdk()?.videoRewards.popupDismissed())

// --- Looks ---
// What the other players need to draw this one: the outfit key and the equipped ids.
export function myLook() {
  const equipped = getEquippedAvatar()
  return {
    outfitKey: safely(() => sdk()?.avatar.getOutfitKey?.()) || '',
    equipped,
    proportions: getProportions(),
    skinUrl: getSkinTextureUrl(),
  }
}
export function skinUrlFor(equipped) {
  return safely(() => sdk()?.avatar.getSkinTextureUrlFor?.(equipped)) || null
}
// Boxity's character kit dresses the rig itself. Null = switched off or can't: use avatar/loader.js.
export async function dressWithKit(root, outfitKey) {
  try {
    const kit = sdk()?.character
    if (!kit?.canDress?.(outfitKey)) return null
    return await kit.dress({ THREE, GLTFLoader, root, outfitKey })
  } catch {
    return null
  }
}
export async function customCharacter(equipped) {
  if (!equipped?.characterId || equipped.characterId === '-1') return null
  try {
    return (await sdk()?.avatar.getCharacterFor?.(equipped)) ?? null
  } catch {
    return null
  }
}

// --- Emotes and walks: clips from Boxity's catalogue ---
let catalogue = null
export async function emoteClip(id) {
  if (!sdk()) return null
  catalogue ||= fetch(`${boxityEnv().apiUrl}/v1/avatar/emotes`)
    .then((r) => r.json())
    .then(({ emotes }) => new Map(emotes.map((e) => [String(e.id), e.clip])))
    .catch(() => ((catalogue = null), new Map()))
  return (await catalogue)?.get(String(id)) ?? null
}
export async function walkClip(walkId) {
  if (!walkId || walkId === '-1') return null
  try {
    return (await sdk()?.avatar.getWalkById?.(walkId))?.clip ?? null
  } catch {
    return null
  }
}

// Live Boxity events, for a small "2x Coins" note in the HUD. Rewards are the server's business.
export function onEvents(fn) {
  const off = safely(() => sdk()?.events?.onChange(fn))
  return typeof off === 'function' ? off : () => {}
}
