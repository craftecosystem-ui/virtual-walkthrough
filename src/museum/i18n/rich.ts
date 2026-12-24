import { createElement, Fragment, type ReactNode } from 'react'

/**
 * Translate with React nodes as placeholders:
 *   rich(t('prompt.press'), { key: <kbd>E</kbd> })
 */
export function rich(template: string, nodes: Record<string, ReactNode>): ReactNode {
  const parts = template.split(/\{(\w+)\}/g)
  return parts.map((p, i) => (i % 2 === 1 ? createElement(Fragment, { key: i }, p in nodes ? nodes[p] : `{${p}}`) : p))
}
