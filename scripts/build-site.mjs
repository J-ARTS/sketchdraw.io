// Assembles the GitHub Page into dist-site/: the files of site/ plus the screenshots and the film
// from docs/, which stay the only copy in the repository.
import { cp, readFile, rm, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const root = new URL('../', import.meta.url)
const path = (relative) => fileURLToPath(new URL(relative, root))

// The workflow passes the latest published release; package.json can be ahead of it.
const version = (process.env.SITE_VERSION || JSON.parse(await readFile(path('package.json'), 'utf8')).version).replace(/^v/, '')
if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version)) throw new Error(`Unexpected release version: ${version}`)

await rm(path('dist-site'), { recursive: true, force: true })
await cp(path('site'), path('dist-site'), { recursive: true })
await cp(path('docs/images/readme'), path('dist-site/media/images'), { recursive: true })
await cp(path('docs/video/sketchdraw-film.mp4'), path('dist-site/media/sketchdraw-film.mp4'))

const html = await readFile(path('dist-site/index.html'), 'utf8')
await writeFile(path('dist-site/index.html'), html.replaceAll('{{VERSION}}', version))

console.log(`Built dist-site/ for version ${version}`)
