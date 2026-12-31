/**
 * Every worker of the page is started by one and the same small file of the build; which worker it is to be stands behind the `#` of its address.
 * Chrome fetches two that are asked for at the same moment only once, and then both get the first one's address: the second became a copy of the
 * first, understood nothing it was told and never answered. So each kind gets an address of its own. To be imported before any worker is made.
 */
export function ownAddress(address: string | URL): string | URL {
  const [file, what] = String(address).split('#params=')
  if (!what) return address
  let sum = 0
  for (let k = 0; k < what.length; k++) sum = (Math.imul(sum, 31) + what.charCodeAt(k)) >>> 0
  return `${file}${file.includes('?') ? '&' : '?'}w=${sum.toString(36)}#params=${what}`
}

if (typeof window !== 'undefined' && typeof Worker !== 'undefined') {
  const Plain = window.Worker
  window.Worker = class extends Plain {
    constructor(address: string | URL, options?: WorkerOptions) {
      super(ownAddress(address), options)
    }
  }
}
