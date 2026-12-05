/**
 * A photo of a receipt, ready to send: taken with the camera or chosen from
 * the phone's photos, then made small.
 *
 * The site does the same in the browser (`compressImage` in
 * `transactions.js`): at most 1200 on the long side, at 80% quality. Here the
 * result is always a JPEG, which also turns an iPhone's HEIC into something
 * the server accepts (it takes JPEG, PNG and WebP only).
 */
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { shrinkTo } from './tx';

/** `denied`: the camera is not allowed. `null`: nothing was chosen. */
export type PickedReceipt = { uri: string } | 'denied' | null;

export async function pickReceipt(source: 'camera' | 'library'): Promise<PickedReceipt> {
  // The phone's own photo chooser hands over only what is chosen in it, and
  // asks for no permission; the camera does ask
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) return 'denied';
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: 'images', quality: 1, exif: false };
  const result = source === 'camera'
    ? await ImagePicker.launchCameraAsync(options)
    : await ImagePicker.launchImageLibraryAsync(options);
  const asset = result.canceled ? null : result.assets[0];
  if (!asset) return null;

  const work = ImageManipulator.manipulate(asset.uri);
  try {
    const smaller = shrinkTo(asset.width, asset.height);
    if (smaller) work.resize(smaller);
    const image = await work.renderAsync();
    try {
      const saved = await image.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
      return { uri: saved.uri };
    } finally {
      image.release();
    }
  } finally {
    work.release();
    // The chooser's own copy of the photo, in the app's temporary folder
    forgetPhoto(asset.uri);
  }
}

/**
 * The photo as a part of a form. Expo's `fetch` sends a file that is handed
 * to it as a `File`, with the file's name and type; React Native's own
 * `{ uri }` part is not something it understands.
 */
export function receiptForm(uri: string): FormData {
  const form = new FormData();
  form.append('image', new File(uri));
  return form;
}

/** A receipt is not left lying in the app's temporary folder once it was sent. */
export function forgetPhoto(uri: string) {
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // The system clears the folder by itself
  }
}
