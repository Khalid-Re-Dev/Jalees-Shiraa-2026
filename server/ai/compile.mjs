import { pathToFileURL } from 'node:url'
import { compile } from './compile.ts'
export { compile }
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await compile(process.argv[2], process.argv[3])
}
