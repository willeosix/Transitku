import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { REPORT_PHOTO_MAX_PX, REPORT_PHOTO_QUALITY } from '../config/constants';
import { fitWithin } from '../logic/photo';

export type PhotoSource = 'camera' | 'library';

export type PhotoResult =
  | { kind: 'ready'; uri: string }
  | { kind: 'cancelled' }
  | { kind: 'denied'; canAskAgain: boolean }
  | { kind: 'failed' };

/**
 * Lets the user take or choose one photo, then resizes and re-encodes it as JPEG.
 * The re-encoded file has no EXIF block, so the GPS position the camera wrote is not uploaded.
 * The camera permission is asked here, when the user taps the camera button.
 */
export async function pickReportPhoto(source: PhotoSource): Promise<PhotoResult> {
  try {
    if (source === 'camera') {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) return { kind: 'denied', canAskAgain: permission.canAskAgain };
    }
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1, exif: false };
    const result =
      source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    const asset = result.canceled ? undefined : result.assets[0];
    if (!asset) return { kind: 'cancelled' };

    const context = ImageManipulator.manipulate(asset.uri);
    const size = fitWithin(asset.width, asset.height, REPORT_PHOTO_MAX_PX);
    if (size) context.resize(size);
    const image = await context.renderAsync();
    const saved = await image.saveAsync({ compress: REPORT_PHOTO_QUALITY, format: SaveFormat.JPEG });
    return { kind: 'ready', uri: saved.uri };
  } catch {
    return { kind: 'failed' };
  }
}
