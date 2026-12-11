import * as DocumentPicker from 'expo-document-picker';

export interface PickedDocument {
  name: string;
  type?: string;
  uri?: string;
  webFile?: File;
}

async function pickWithType(mimeType: string): Promise<PickedDocument | null> {
  try {
    const result = await DocumentPicker.getDocumentAsync({
      type: mimeType,
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (result.canceled || !result.assets || result.assets.length === 0) {
      return null;
    }
    const asset = result.assets[0];
    return {
      name: asset.name,
      type: asset.mimeType || 'application/octet-stream',
      uri: asset.uri,
      webFile: asset.file,
    };
  } catch (err) {
    const msg = String((err as Error)?.message || '');
    if (msg.includes('ExpoDocumentPicker') || msg.includes('native module')) {
      throw new Error(
        'Native module ExpoDocumentPicker is not in the current APK yet. Rebuild the Android app once to enable file picking.',
      );
    }
    throw err;
  }
}

/** Pick a study file (PDF, DOCX, PPTX, TXT, MD, or photo). */
export function pickStudyDocument(): Promise<PickedDocument | null> {
  return pickWithType('*/*');
}

/** Pick a whiteboard, slide, or handwritten notes photo (JPG/PNG/WebP). */
export function pickStudyImage(): Promise<PickedDocument | null> {
  return pickWithType('image/*');
}
