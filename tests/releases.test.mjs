import test from 'node:test'
import assert from 'node:assert/strict'
import {
  compareVersions,
  normalizeRelease,
  preferredSource,
  releaseSnapshots,
} from '../src/lib/releases.js'

test('stable and beta snapshots keep their own verified tags', () => {
  const stable = releaseSnapshots('stable')
  const beta = releaseSnapshots('beta')
  assert.equal(stable.cnb.tag, 'v1.8.6')
  assert.equal(stable.github.tag, 'v1.8.6')
  assert.equal(beta.cnb.tag, 'v1.9.1-Beta')
  assert.equal(beta.github.tag, 'v1.9.1-Beta')
  assert.ok(beta.cnb.assets['RolithaxLauncher.apk'].hash)
  assert.ok(beta.github.assets['RolithaxLauncher-Windows-x64-Setup.exe'].hash)
})

test('beta snapshots preserve channel-specific Android hashes', () => {
  const beta = releaseSnapshots('beta')
  assert.equal(
    beta.cnb.assets['RolithaxLauncher.apk'].hash,
    '66737888ce79b9200096e25b6682c424f3ea209afdcf48a69ad5480d43bcfd04',
  )
  assert.equal(
    beta.github.assets['RolithaxLauncher.apk'].hash,
    '37bbc47ad281b2c81561a5938d7ca4e029fd4843992b6f7d83d03c01266e50fc',
  )
})

test('normalizeRelease accepts beta tags and builds provider download links', () => {
  const release = normalizeRelease({
    tag_name: 'v1.9.1-Beta',
    published_at: '2026-12-13T01:38:20Z',
    draft: false,
    prerelease: true,
    assets: [{ name: 'RolithaxLauncher.apk', size: 100, digest: 'sha256:' + 'a'.repeat(64) }],
  }, 'github')

  assert.equal(release.tag, 'v1.9.1-Beta')
  assert.equal(
    release.assets['RolithaxLauncher.apk'].url,
    'https://github.com/WLudy1012/RolithaxLauncher/releases/download/v1.9.1-Beta/RolithaxLauncher.apk',
  )
})

test('preferredSource tolerates a missing provider', () => {
  assert.equal(preferredSource({ cnb: { tag: 'v1.9.1-Beta' } }), 'cnb')
  assert.equal(preferredSource({ github: { tag: 'v1.9.1-Beta' } }), 'github')
  assert.equal(preferredSource({}), 'github')
  assert.equal(
    preferredSource({ cnb: { tag: 'v1.9.1-Beta' }, github: { tag: 'v1.9.0-Beta' } }),
    'cnb',
  )
})

test('beta versions order after older betas', () => {
  assert.ok(compareVersions('v1.9.1-Beta', 'v1.9.0-Beta') > 0)
  assert.ok(compareVersions('v1.9.1-Beta', 'v1.8.6') > 0)
  assert.equal(compareVersions('v1.9.1-Beta', 'v1.9.1-Beta'), 0)
})
