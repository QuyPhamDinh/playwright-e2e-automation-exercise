import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { FullResult, Reporter, TestCase, TestResult } from '@playwright/test/reporter';
import type { ApiTiming } from '../api/BaseApiClient';

type MarkdownReporterOptions = {
  outputFile?: string;
  writeStepSummary?: boolean;
};

type FailureEntry = {
  title: string;
  location: string;
  project: string;
  retries: number;
  message: string;
};

type AxeAttachmentItem = {
  id: string;
  impact?: string | null;
  help: string;
  nodes: unknown[];
};

type AxeSummaryRow = {
  id: string;
  impact: string;
  help: string;
  tests: Set<string>;
  nodeCount: number;
};

type ReporterWarning = {
  attachmentName: string;
  error: string;
};

const ANSI_PATTERN = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g');

function stripAnsi(value: string): string {
  return value.replace(ANSI_PATTERN, '').trim();
}

function escapeCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

function readJsonAttachment<T>(
  attachment: TestResult['attachments'][number],
  onWarning: (warning: ReporterWarning) => void,
): T | undefined {
  try {
    const raw = attachment.body ?? (attachment.path ? readFileSync(attachment.path) : undefined);
    if (!raw) {
      return undefined;
    }
    return JSON.parse(raw.toString('utf8')) as T;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    onWarning({ attachmentName: attachment.name, error: message });
    return undefined;
  }
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const index = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[index];
}

export default class MarkdownReporter implements Reporter {
  private readonly outputFile: string;
  private readonly writeStepSummary: boolean;
  private counts = { passed: 0, flaky: 0, failed: 0, skipped: 0 };
  private readonly failures: FailureEntry[] = [];
  private readonly timingsByOperation = new Map<string, ApiTiming[]>();
  private readonly axeByRule = new Map<string, AxeSummaryRow>();
  private readonly warnings: ReporterWarning[] = [];

  constructor(options: MarkdownReporterOptions = {}) {
    this.outputFile = options.outputFile ?? 'playwright-report/summary.md';
    this.writeStepSummary = options.writeStepSummary ?? true;
  }

  printsToStdio(): boolean {
    return false;
  }

  onBegin(): void {
    this.counts = { passed: 0, flaky: 0, failed: 0, skipped: 0 };
    this.failures.length = 0;
    this.timingsByOperation.clear();
    this.axeByRule.clear();
    this.warnings.length = 0;
  }

  onTestEnd(test: TestCase, result: TestResult): void {
    const isFinalAttempt = result.status === 'passed' || result.retry === test.retries;
    if (isFinalAttempt) {
      const outcome = test.outcome();
      if (outcome === 'expected') {
        this.counts.passed += 1;
      } else if (outcome === 'flaky') {
        this.counts.flaky += 1;
      } else if (outcome === 'skipped') {
        this.counts.skipped += 1;
      } else {
        this.counts.failed += 1;
        this.failures.push({
          title: test.titlePath().slice(2).join(' > '),
          location: `${test.location.file}:${test.location.line}`,
          project: test.parent.project()?.name ?? 'default',
          retries: result.retry,
          message: stripAnsi(result.error?.message ?? 'Unknown failure').split('\n')[0],
        });
      }
    }

    for (const attachment of result.attachments) {
      if (attachment.name === 'api-timings.json') {
        const items =
          readJsonAttachment<ApiTiming[]>(attachment, (warning) => this.warnings.push(warning)) ??
          [];
        for (const item of items) {
          const timings = this.timingsByOperation.get(item.operation) ?? [];
          timings.push(item);
          this.timingsByOperation.set(item.operation, timings);
        }
      } else if (attachment.name === 'axe-violations.json' && isFinalAttempt) {
        const items =
          readJsonAttachment<AxeAttachmentItem[]>(attachment, (warning) =>
            this.warnings.push(warning),
          ) ?? [];
        for (const violation of items) {
          const key = `${violation.impact ?? 'unknown'}:${violation.id}`;
          const existing = this.axeByRule.get(key) ?? {
            id: violation.id,
            impact: violation.impact ?? 'unknown',
            help: violation.help,
            tests: new Set<string>(),
            nodeCount: 0,
          };
          existing.tests.add(test.title);
          existing.nodeCount += violation.nodes.length;
          this.axeByRule.set(key, existing);
        }
      }
    }
  }

  onEnd(result: FullResult): void {
    const lines = [
      `## Playwright Test Summary (${result.status.toUpperCase()})`,
      '',
      `- **Passed:** ${this.counts.passed} | **Flaky:** ${this.counts.flaky} | **Failed:** ${this.counts.failed} | **Skipped:** ${this.counts.skipped}`,
      `- **Duration:** ${(result.duration / 1000).toFixed(1)}s`,
      '',
    ];

    if (this.failures.length > 0) {
      lines.push(
        '### Failures',
        '',
        '| Project | Test | Retries | Error |',
        '| --- | --- | ---: | --- |',
        ...this.failures.map(
          (failure) =>
            `| ${escapeCell(failure.project)} | ${escapeCell(failure.title)} | ${failure.retries} | ${escapeCell(failure.message)} |`,
        ),
        '',
      );
    }

    if (this.warnings.length > 0) {
      lines.push(
        '### Report Warnings',
        '',
        ...this.warnings.map(
          (warning) =>
            `- Could not read \`${escapeCell(warning.attachmentName)}\`: ${escapeCell(warning.error)}`,
        ),
        '',
      );
    }

    if (this.timingsByOperation.size > 0) {
      lines.push(
        '### API Response Times',
        '',
        '| Operation | Calls | Non-2xx / Errors | Avg (ms) | p95 (ms) | Max (ms) |',
        '| --- | ---: | ---: | ---: | ---: | ---: |',
      );
      for (const [operation, timings] of [...this.timingsByOperation.entries()].sort()) {
        const sorted = timings.map((timing) => timing.durationMs).sort((a, b) => a - b);
        const average = Math.round(
          sorted.reduce((sum, duration) => sum + duration, 0) / sorted.length,
        );
        const p95 = percentile(sorted, 95);
        const max = sorted[sorted.length - 1];
        const errors = timings.filter(
          (timing) => timing.status === 'network-error' || timing.status >= 400,
        ).length;
        lines.push(
          `| ${escapeCell(operation)} | ${timings.length} | ${errors} | ${average} | ${p95} | ${max} |`,
        );
      }
      lines.push('');
    }

    if (this.axeByRule.size > 0) {
      lines.push(
        '### Accessibility Findings (axe)',
        '',
        '| Impact | Rule | Affected Tests | Total Nodes | Description |',
        '| --- | --- | ---: | ---: | --- |',
        ...[...this.axeByRule.values()].map(
          (violation) =>
            `| ${escapeCell(violation.impact)} | \`${escapeCell(violation.id)}\` | ${violation.tests.size} | ${violation.nodeCount} | ${escapeCell(violation.help)} |`,
        ),
        '',
      );
    }

    const markdown = `${lines.join('\n')}\n`;
    mkdirSync(dirname(this.outputFile), { recursive: true });
    writeFileSync(this.outputFile, markdown, 'utf8');

    const stepSummary = process.env.GITHUB_STEP_SUMMARY;
    if (this.writeStepSummary && stepSummary) {
      appendFileSync(stepSummary, markdown, 'utf8');
    }
  }
}
