import { readdir, readFile, writeFile, rename } from 'node:fs/promises'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { build } from './retrieval.ts'

export async function compile(directory: string, destination: string) {
  const chunks = []
  for (const name of (await readdir(directory)).filter(n => n.endsWith('.md')).sort()) {
    const raw = await readFile(join(directory, name), 'utf8')
    const match = /^---\r?\n([^\r\n]+)\r?\n---\r?\n([\s\S]+)$/.exec(raw)
    if (!match) throw Error('Invalid Markdown header: ' + name)
    const metadata = JSON.parse(match[1])
    if (Object.hasOwn(metadata, 'text')) throw Error('Unexpected text field')
    chunks.push({ ...metadata, text: match[2].trimEnd() })
  }
  if (!chunks.length) throw Error('Empty reviewed corpus')
  const encoded = JSON.stringify(build(chunks))
  const temporary = destination + '.' + randomUUID()
  await writeFile(temporary, encoded)
  await rename(temporary, destination)
}
