import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';

// A selected image must outlive the picker cache and app restarts.
export async function persistMedia(uri) {
  if (!uri || typeof uri !== 'string') throw new Error('Không đọc được ảnh đã chọn.');
  if (Platform.OS === 'web') {
    if (uri.startsWith('data:')) return uri;
    if (uri.startsWith('blob:')) {
      const blob = await (await fetch(uri)).blob();
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error('Không lưu được ảnh. Hãy thử ảnh khác.'));
        reader.readAsDataURL(blob);
      });
    }
    return uri;
  }
  const directory = `${FileSystem.documentDirectory}greensteps-media/`;
  if (uri.startsWith(directory)) return uri;
  await FileSystem.makeDirectoryAsync(directory, { intermediates: true });
  const ext = uri.split('?')[0].match(/\.(jpe?g|png|webp|heic|m4a|mp3|wav|ogg|webm|aac|mp4|caf)$/i)?.[1] ?? 'jpg';
  const destination = `${directory}${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${ext}`;
  await FileSystem.copyAsync({ from: uri, to: destination });
  return destination;
}
