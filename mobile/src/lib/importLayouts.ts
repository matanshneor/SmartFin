/**
 * The layouts of card files read before (which column is the date, which the
 * business, which the amount), kept on this phone in a file of the app's own,
 * as the site keeps them in `localStorage` (`sf_import_layouts`). Only the
 * shape of a file: its column names and their roles, never a transaction.
 * Sent with every file, so one of a known shape is read at once, with no AI
 * and no questions. When the phone cannot keep them, the next file asks again.
 */
import { File, Paths } from 'expo-file-system';

import { mergeLayouts, readLayouts, type Layout } from './importing';

const held = () => new File(Paths.document, 'import-layouts.json');

export async function loadLayouts(): Promise<Layout[]> {
  try {
    const file = held();
    return file.exists ? readLayouts(await file.text()) : [];
  } catch {
    return [];
  }
}

/** The layouts a file was just read by, first among the kept ones. */
export async function keepLayouts(used: Layout[] | undefined) {
  if (!used?.length) return;
  try {
    const all = mergeLayouts(await loadLayouts(), used);
    const file = held();
    if (!file.exists) file.create();
    await file.write(JSON.stringify(all));
  } catch {
    // Nothing kept: the same file asks again next time
  }
}

/** The picker's copy of a card file, removed once it was read: the file is not kept. */
export function forgetPicked(uri: string) {
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // The system clears its temporary folder by itself
  }
}
