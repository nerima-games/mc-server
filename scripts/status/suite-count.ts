import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'

type AssertionResult = { readonly status: string }
type TestFile = { readonly name: string; readonly assertionResults: ReadonlyArray<AssertionResult> }
type VitestReport = { readonly testResults: ReadonlyArray<TestFile> }

const NO_ASSERTIONS = 0
type CountCheck = {
  readonly id: string
  readonly title: string
  readonly group: 'ci'
  readonly owner: 'mc-server'
  readonly verdict: 'pass'
  readonly value: number
  readonly unit: 'tests' | 'files'
  readonly evidence: ReadonlyArray<never>
  readonly testRef: { readonly file: 'test' }
  readonly measuredAt: string
}

export const checksFromReport = (report: VitestReport, measuredAt: string): ReadonlyArray<CountCheck> => {
  const unitFiles = report.testResults.filter((file) => {
    const name = file.name.replaceAll('\\', '/')
    return !/(?:^|\/)test\/e2e(?:\/|$)/.test(name)
  })
  const countsAvailable = unitFiles.length !== NO_ASSERTIONS && unitFiles.every((file) => file.assertionResults.length !== NO_ASSERTIONS)
  const passed = unitFiles.flatMap((file) => file.assertionResults).filter((test) => test.status === 'passed').length
  if (!countsAvailable || passed === NO_ASSERTIONS) {
    return []
  }

  const base = {
    evidence: [],
    group: 'ci',
    measuredAt,
    owner: 'mc-server',
    testRef: { file: 'test' },
    verdict: 'pass',
  } as const
  return [
    { ...base, id: 'ci/count/tests/mc-server', title: 'Unit tests passed', unit: 'tests', value: passed },
    { ...base, id: 'ci/count/files/mc-server', title: 'Unit test files', unit: 'files', value: unitFiles.length },
  ]
}

const [, scriptPath, reportPath] = process.argv
if (scriptPath === fileURLToPath(import.meta.url)) {
  if (!reportPath) {
    throw new Error('Usage: suite-count.ts <vitest-report.json>')
  }
  const report = JSON.parse(readFileSync(reportPath, 'utf8')) as VitestReport
  const checks = checksFromReport(report, new Date().toISOString())
  process.stdout.write(`status_checks=${JSON.stringify(checks)}\n`)
}
