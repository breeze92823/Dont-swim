// Copies the rules shared with the server (../Dont-swim-backend/src/shared, the only place to edit
// them) into src/shared. Runs before every dev/build; does nothing where the backend is not checked out.
import { cpSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const from = fileURLToPath(new URL('../../Dont-swim-backend/src/shared', import.meta.url))
const to = fileURLToPath(new URL('../src/shared', import.meta.url))
if (existsSync(from)) cpSync(from, to, { recursive: true })
