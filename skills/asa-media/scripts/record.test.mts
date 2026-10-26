// End-to-end: ascii-motion's loop is exact, so its recording must close with a pixel-identical seam,
// run exactly frames / fps seconds and be reproducible byte for byte. Needs ffmpeg and ffprobe.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const media = join(import.meta.dirname, 'media.sh')
const run = (...args: string[]) => {
  try { return JSON.parse(execFileSync('bash', [media, ...args], { encoding: 'utf8' })) }
  catch (error: any) { return JSON.parse(error.stdout) }
}
const check = (name: string, actual: unknown, expected: unknown) => { assert.deepEqual(actual, expected, name); console.log(`Passed: ${name}`) }
const dir = mkdtempSync(join(tmpdir(), 'asa-record-'))
try {
  assert.equal(run('ascii-motion', join(dir, 'ascii'), '--identity', 'cyberpunk-hud', '--text', 'LOOP TEST').ok, true)
  const first = run('record', join(dir, 'ascii'), '--also', '9:16')
  check('an exact loop closes with an identical seam', [first.ok, first.seam.method, first.seam.psnr], [true, 'exact', 'inf'])
  const probe = (file: string) => execFileSync('ffprobe', ['-v', 'error', '-count_frames', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,r_frame_rate,nb_read_frames', '-of', 'csv=p=0', file], { encoding: 'utf8' }).trim()
  check('the MP4 holds exactly one loop', probe(first.mp4), '1280,720,12/1,36')
  check('extra aspects fit the 1920px long side', probe(first.also[0].mp4), '1078,1920,12/1,36')
  const hash = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex')
  const before = hash(first.contactSheet)
  const second = run('record', join(dir, 'ascii'))
  check('re-recording replaces its own output and reproduces the same frames', hash(second.contactSheet), before)
  check('a directory without media.json is refused', run('record', join(dir, 'missing')).ok, false)
} finally { rmSync(dir, { recursive: true, force: true }) }
