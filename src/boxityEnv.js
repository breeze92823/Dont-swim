// The only place Boxity's addresses come from: the platform tells the page which environment it is
// in (prod, stage or local); production is assumed only when nothing was told.
const PROD = {
  env: 'prod',
  apiUrl: 'https://api.bloxity.io',
  playUrl: 'https://play.bloxity.io',
  portalUrl: 'https://bloxity.io',
  staticUrl: 'https://static.bloxity.io',
}
export function boxityEnv() {
  try {
    const told = window.Legion?.SDK?.environment?.() ?? window.BLOXITY_ENV
    return told?.apiUrl ? told : PROD
  } catch {
    return PROD
  }
}
