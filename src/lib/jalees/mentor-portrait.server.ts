import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'

// Build-time only. No browser filesystem access; a missing asset keeps the existing symbol.
export function hasJurjaniPortrait():boolean {
  let bytes:Buffer
  try { bytes=readFileSync(join(process.cwd(),'public/images/mentors/al-jurjani.webp')) }
  catch(error) {
    if((error as NodeJS.ErrnoException).code==='ENOENT')return false
    throw error
  }
  const approved='4cf802eda32d58ae1339306b45a759ee5a6769e2c1fef0466c6522eb7e4b294f'
  if(createHash('sha256').update(bytes).digest('hex')!==approved)throw Error('Unexpected Jurjani portrait: use the approved WebP')
  return true
}
