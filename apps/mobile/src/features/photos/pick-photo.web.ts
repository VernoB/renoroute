import { pickWebLibraryFile, pickWebPhotoFile, webPhotoObjectUrl } from './web-photo-picker';

export type PickedPhoto = {
  uri: string;
  width: number;
  height: number;
  bytes: number;
};

export type PickPhotoResult = PickedPhoto | 'cancelled' | 'denied';

export async function pickFromLibrary(): Promise<PickPhotoResult> {
  const file = await pickWebLibraryFile();
  if (!file) {
    return 'cancelled';
  }
  const uri = webPhotoObjectUrl(file);
  if (!uri) {
    return 'cancelled';
  }
  return { uri, width: 1, height: 1, bytes: file.size };
}

export async function takePhoto(): Promise<PickPhotoResult> {
  const file = await pickWebPhotoFile();
  if (!file) {
    return 'cancelled';
  }
  const uri = webPhotoObjectUrl(file);
  if (!uri) {
    return 'cancelled';
  }
  return { uri, width: 1, height: 1, bytes: file.size };
}
