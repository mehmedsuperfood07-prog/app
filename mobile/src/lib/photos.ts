import { Directory, File, Paths } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";

// Attendance photos waiting to be sent, in the app's own folder (not the gallery).
const folder = () => {
  const dir = new Directory(Paths.document, "check-ins");
  if (!dir.exists) dir.create({ intermediates: true });
  return dir;
};

// A small photo: enough to see who and where, and little to store. Returns its address.
export async function keepPhoto(id: string, takenUri: string): Promise<string> {
  const image = await ImageManipulator.manipulate(takenUri).resize({ width: 480 }).renderAsync();
  const small = await image.saveAsync({ compress: 0.6, format: SaveFormat.JPEG });
  const kept = new File(folder(), `${id}.jpg`);
  if (kept.exists) kept.delete();
  await new File(small.uri).move(kept);
  return kept.uri;
}

export async function photoBytes(uri: string): Promise<ArrayBuffer> {
  const bytes = await new File(uri).bytes();
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

export function dropPhoto(uri: string): void {
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // A photo left behind does no harm.
  }
}
