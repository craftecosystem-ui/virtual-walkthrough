/** All the words that are kept apart from en.ts, because only some pages need them. For the tools, the tests and the server; a component takes only the part it shows. */
import { home } from './home'
import { pages } from './pages'

export const PARTS = { home, pages } as const
export type MoreKey = { [P in keyof typeof PARTS]: keyof (typeof PARTS)[P] }[keyof typeof PARTS]
export const more: Record<MoreKey, string> = { ...home, ...pages }
