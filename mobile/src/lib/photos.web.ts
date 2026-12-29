// Browser copy (testing only): the photo stays in memory as a data address.
export async function keepPhoto(_id: string, takenUri: string): Promise<string> {
  return takenUri;
}
export async function photoBytes(uri: string): Promise<ArrayBuffer> {
  return (await fetch(uri)).arrayBuffer();
}
export function dropPhoto(): void {}
