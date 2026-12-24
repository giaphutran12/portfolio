import {
  copyPicture,
  makePictureTexture,
} from '@/components/effects/koi/page-parts/picture-textures'
import type { Box } from '@/components/effects/koi/shared/box'
import { rise } from '@/components/effects/koi/shared/numbers'

/** Seconds a picture takes to give way, once the card has it. */
const PICTURE_YIELDS = 0.5
/** A photo is copied a little larger than it stands on the screen. */
const PHOTO_ROOM = 1.3

export interface Float extends Box {
  corner: number
}

/** A film or a photo the surface bends, and where it is cut off. */
export interface Film extends Float {
  media: HTMLVideoElement | HTMLImageElement
  /** Which part of the picture shows, 0 to 1 each way. */
  lean: readonly [number, number]
  /** They lie on the film. It is not drawn over them, but the body is. */
  buttons: readonly Float[]
}

interface FilmPicture {
  texture: WebGLTexture
  /** Second of the film that is on the card, or null while nothing is. */
  copiedSecond: number | null
  /** When it was first there to be bent, on the clock of the pond. */
  since: number | null
}

const isPhoto = (media: Film['media']): media is HTMLImageElement =>
  media instanceof HTMLImageElement

/** Width of the whole picture for one of its height. */
export const shapeOf = (media: Film['media']) =>
  isPhoto(media)
    ? media.naturalWidth / media.naturalHeight
    : media.videoWidth / media.videoHeight

/** From the file, not from the element: that would unpack it on the page. */
async function unpackPhoto(image: HTMLImageElement, widthPx: number) {
  const { naturalWidth, naturalHeight, currentSrc } = image
  const share = Math.min(1, widthPx / naturalWidth)
  const file = await (await fetch(currentSrc)).blob()
  return createImageBitmap(file, {
    resizeWidth: Math.max(1, Math.round(naturalWidth * share)),
    resizeHeight: Math.max(1, Math.round(naturalHeight * share)),
    resizeQuality: 'high',
  })
}

/** The films and photos the card has a copy of, so none is copied twice. */
export class FilmPictures {
  private readonly gl: WebGL2RenderingContext
  private readonly pictures = new Map<Film['media'], FilmPicture>()

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl
  }

  /** The picture as it is now, or null while there is nothing to bend. */
  read(film: Film, { clock, ratio }: { clock: number; ratio: number }) {
    const { media } = film
    const picture = this.pictures.get(media) ?? this.add(film, ratio)
    if (!isPhoto(media)) this.copyFrame(media, picture)
    if (picture.copiedSecond === null) return null
    picture.since ??= clock
    const yields = rise(0, PICTURE_YIELDS, clock - picture.since)
    return { texture: picture.texture, yields }
  }

  /** Lets go of pictures of films and photos that are no longer bent. */
  keepOnly(films: readonly Film[]) {
    const kept = new Set(films.map(({ media }) => media))
    for (const [media, { texture }] of this.pictures) {
      if (kept.has(media)) continue
      this.gl.deleteTexture(texture)
      this.pictures.delete(media)
    }
  }

  private add({ media, width }: Film, ratio: number): FilmPicture {
    const texture = makePictureTexture(this.gl)
    const picture = { texture, copiedSecond: null, since: null }
    this.pictures.set(media, picture)
    if (isPhoto(media)) {
      this.copyPhoto(media, picture, width * ratio * PHOTO_ROOM).catch(
        (error: unknown) => {
          const reason = error instanceof Error ? error.message : 'unknown'
          console.warn(`[koi] a photo cannot bend: ${reason}`)
        }
      )
    }
    return picture
  }

  private async copyPhoto(
    image: HTMLImageElement,
    picture: FilmPicture,
    widthPx: number
  ) {
    const { gl } = this
    const bitmap = await unpackPhoto(image, widthPx)
    const isWanted = this.pictures.get(image) === picture
    if (isWanted && !gl.isContextLost()) {
      copyPicture(gl, picture.texture, bitmap)
      picture.copiedSecond = 0
    }
    bitmap.close()
  }

  private copyFrame(video: HTMLVideoElement, picture: FilmPicture) {
    const hasFrame = video.readyState >= 2 && video.videoWidth > 0
    if (!hasFrame || picture.copiedSecond === video.currentTime) return
    picture.copiedSecond = video.currentTime
    copyPicture(this.gl, picture.texture, video)
  }
}
