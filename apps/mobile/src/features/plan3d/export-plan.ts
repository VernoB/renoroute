import { Platform } from 'react-native';

import { loadOptionalModule } from '@/lib/optional-native';

export { planExportHtml } from './plan-export-html';

export type ExportResult = 'saved' | 'shared' | 'unavailable' | 'error';

export async function exportPlanPng(
  dataUrl: string,
  fileName = 'room-plan.png',
): Promise<ExportResult> {
  if (!dataUrl.startsWith('data:image/')) {
    return 'error';
  }
  if (Platform.OS === 'web') {
    return downloadWeb(dataUrl, fileName);
  }
  const sharing = await loadOptionalModule('ExpoSharing', () => import('expo-sharing'));
  const fileSystem = await loadOptionalModule(
    'ExpoFileSystemLegacy',
    () => import('expo-file-system/legacy'),
  );
  if (!sharing?.shareAsync || !fileSystem?.cacheDirectory || !fileSystem.writeAsStringAsync) {
    return 'unavailable';
  }
  try {
    const path = `${fileSystem.cacheDirectory}${fileName}`;
    const base64 = dataUrl.replace(/^data:image\/\w+;base64,/, '');
    await fileSystem.writeAsStringAsync(path, base64, { encoding: fileSystem.EncodingType.Base64 });
    await sharing.shareAsync(path, { mimeType: 'image/png', UTI: 'public.png' });
    return 'shared';
  } catch {
    return 'error';
  }
}

export async function exportPlanPdf(
  html: string,
  fileName = 'room-plan.pdf',
): Promise<ExportResult> {
  const print = await loadOptionalModule('ExpoPrint', () => import('expo-print'));
  if (!print?.printToFileAsync) {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const frame = window.open('', '_blank');
      if (!frame) {
        return 'unavailable';
      }
      frame.document.write(html);
      frame.document.close();
      frame.focus();
      frame.print();
      return 'shared';
    }
    return 'unavailable';
  }
  try {
    const file = await print.printToFileAsync({ html });
    if (Platform.OS === 'web') {
      return downloadWeb(file.uri, fileName);
    }
    const sharing = await loadOptionalModule('ExpoSharing', () => import('expo-sharing'));
    if (!sharing?.shareAsync) {
      return 'saved';
    }
    await sharing.shareAsync(file.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' });
    return 'shared';
  } catch {
    return 'error';
  }
}

function downloadWeb(href: string, fileName: string): ExportResult {
  if (typeof document === 'undefined') {
    return 'unavailable';
  }
  const anchor = document.createElement('a');
  anchor.href = href;
  anchor.download = fileName;
  anchor.click();
  return 'saved';
}
