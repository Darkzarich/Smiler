import Sharp, { type Metadata } from 'sharp';
import { ALLOWED_PICTURE_EXTENSIONS } from '@constants/index';

/** A picture that decodes to more pixels than this is refused rather than
 * resized: a few hundred kilobytes of well crafted png can otherwise expand
 * into gigabytes of bitmap, and the encoded size limit says nothing about it.
 */
export const MAX_INPUT_PIXELS = 50 * 1000 * 1000;

/** Creates a Sharp instance with the decoding limits every upload path shares. */
export function createSharp(input: Buffer) {
  return Sharp(input, {
    failOn: 'error',
    limitInputPixels: MAX_INPUT_PIXELS,
  });
}

/** Whether an image's declared dimensions fit inside the decoder's pixel
 * budget. Missing dimensions are not a valid size. */
export function isWithinPixelLimit({
  width,
  height,
}: Pick<Metadata, 'width' | 'height'>) {
  return Boolean(width && height && width * height <= MAX_INPUT_PIXELS);
}

/** Whether an image's metadata describes a supported picture whose decoded
 * bitmap stays inside the pixel budget. */
export function isAllowedImageMetadata({ format, width, height }: Metadata) {
  if (!format || !ALLOWED_PICTURE_EXTENSIONS.includes(format)) {
    return false;
  }

  return isWithinPixelLimit({ width, height });
}
