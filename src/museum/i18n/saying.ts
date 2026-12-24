/** Run while a page is read, before anything is drawn or spoken: its language and direction on <html>. */
export const saying = (tag: string, dir: string) => `document.documentElement.lang=${JSON.stringify(tag)};document.documentElement.dir=${JSON.stringify(dir)}`
