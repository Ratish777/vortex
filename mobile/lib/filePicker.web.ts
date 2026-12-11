export interface PickedDocument {
  name: string;
  type?: string;
  uri?: string;
  webFile?: File;
}

function pickWebFile(accept: string): Promise<PickedDocument | null> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined') {
      resolve(null);
      return;
    }
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) {
        resolve(null);
        return;
      }
      resolve({
        name: file.name,
        type: file.type || 'application/octet-stream',
        webFile: file,
      });
    };
    input.click();
  });
}

/** Web file picker adapter supporting documents and study photos. */
export function pickStudyDocument(): Promise<PickedDocument | null> {
  return pickWebFile('.pdf,.docx,.pptx,.txt,.md,.jpg,.jpeg,.png,.webp,image/*');
}

/** Web photo picker for whiteboard / handwritten notes OCR upload. */
export function pickStudyImage(): Promise<PickedDocument | null> {
  return pickWebFile('.jpg,.jpeg,.png,.webp,image/*');
}
