import AxeBuilder from '@axe-core/playwright';
import type { Page, TestInfo } from '@playwright/test';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

export type BlockingViolation = {
  id: string;
  impact: string | null | undefined;
  help: string;
  nodes: Array<{ impact: string | null | undefined; target: unknown }>;
};

export type KnownViolationNode = {
  id: string;
  impact: string | null | undefined;
  target: unknown;
};

export function findNewBlockingViolations(
  violations: BlockingViolation[],
  baseline: readonly KnownViolationNode[],
): KnownViolationNode[] {
  const knownNodes = new Set(
    baseline.map((entry) => JSON.stringify([entry.id, entry.impact, entry.target])),
  );

  return violations.flatMap((violation) =>
    violation.nodes
      .map((node) => ({
        id: violation.id,
        impact: node.impact ?? violation.impact,
        target: node.target,
      }))
      .filter((node) => !knownNodes.has(JSON.stringify([node.id, node.impact, node.target]))),
  );
}

/**
 * Runs axe on the current page, attaches the full result to the test report,
 * and returns serious/critical violations for comparison with the known-issues baseline.
 */
export async function findBlockingViolations(page: Page, testInfo: TestInfo) {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();

  await testInfo.attach('axe-violations.json', {
    body: JSON.stringify(results.violations, null, 2),
    contentType: 'application/json',
  });

  return results.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => ({
      id: v.id,
      impact: v.impact,
      help: v.help,
      nodes: v.nodes.map((node) => ({ impact: node.impact, target: node.target })),
    }));
}
