// On Windows, Next 16.4.6 exports nested segment files while its router
// requests dot-separated names. Supply those URLs on plain static hosts.
import { copyFile, readdir } from 'node:fs/promises'
import path from 'node:path'

async function visit(directory, segmentRoot) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const filename = path.join(directory, entry.name)
    if (entry.isDirectory() && entry.name !== '_next') {
      await visit(filename, segmentRoot ?? (entry.name.startsWith('__next.') ? directory : undefined))
    } else if (segmentRoot && entry.isFile() && entry.name.endsWith('.txt')) {
      const flatName = path.relative(segmentRoot, filename).split(path.sep).join('.')
      await copyFile(filename, path.join(segmentRoot, flatName))
    }
  }
}

await visit('out')
