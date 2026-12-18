import { Alert } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

// Download an image from the server into the cache and open the phone's share sheet.
export async function shareImage(url: string, fileName: string, dialogTitle: string): Promise<boolean> {
  try {
    const target = new File(Paths.cache, fileName);
    if (target.exists) target.delete();
    const file = await File.downloadFileAsync(url, target);
    if (!(await Sharing.isAvailableAsync())) { Alert.alert('Sharing is not available on this device'); return false; }
    await Sharing.shareAsync(file.uri, { mimeType: 'image/png', dialogTitle });
    return true;
  } catch {
    Alert.alert('Could not download the image', 'Check your internet and try again.');
    return false;
  }
}
