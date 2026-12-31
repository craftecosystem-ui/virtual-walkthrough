/**
 * Asks for all files of the rooms at once and in order (utils/order.ts), before the rooms are set up: that takes the page several seconds, in
 * which it could ask for nothing, and the line lay idle.
 */
import { loadArtworkTexture, reducedCopy } from '../exhibits/artworkTexture'
import { preloadModel } from '../models/GLTFModel'
import { loadImage } from '../models/textures'
import { filesOfRooms, nextRank } from '../utils/order'
import { store } from '../utils/store'

export function askInOrder() {
  const files = filesOfRooms(reducedCopy)
  store.rank = nextRank
  for (const { url, kind } of files) {
    if (kind === 'work') void loadArtworkTexture(url, 1, 8)
    else if (kind === 'model') preloadModel(url)
    else void loadImage(url)
  }
}
