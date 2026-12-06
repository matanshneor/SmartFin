/**
 * A file made in the app, handed to the phone's share window: saved to Files,
 * sent by mail, opened in a spreadsheet app.
 *
 * The file is a family's money, so it stays on the phone no longer than the
 * sharing needs: in a folder of its own inside the app's cache, emptied
 * before every new file, when the share window closes (on an iPhone, where
 * the app is told that it did), and whenever somebody signs in or out.
 */
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

const folder = () => new Directory(Paths.cache, 'exports');

/** Removes every file that was made for sharing. Never fails: there may be nothing to remove. */
export function forgetShared() {
  try {
    const held = folder();
    if (held.exists) held.delete();
  } catch {
    // Nothing was there, or the phone is already clearing its cache
  }
}

/**
 * Writes `text` to a file called `name` and opens the share window on it.
 * `false` when this phone cannot share a file. Closing the window without
 * choosing anything is not a failure.
 */
export async function shareFile(name: string, text: string, title: string): Promise<boolean> {
  if (!(await Sharing.isAvailableAsync())) return false;
  forgetShared();
  const held = folder();
  held.create({ intermediates: true, idempotent: true });
  const file = new File(held, name);
  file.create({ overwrite: true });
  await file.write(text);
  try {
    // An iPhone reads what the file is from its name; given a type as well it
    // adds the type's ending to the name a second time
    await Sharing.shareAsync(file.uri, Platform.OS === 'android' ? { mimeType: 'text/csv', dialogTitle: title } : {});
  } finally {
    // On Android the app that was chosen may still be reading the file
    if (Platform.OS === 'ios') forgetShared();
  }
  return true;
}
