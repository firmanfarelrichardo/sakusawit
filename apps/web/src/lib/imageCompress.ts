export interface CompressedReceiptImage {
    mimeType: 'image/jpeg' | 'image/webp';
    base64Data: string;
    sizeBytes: number;
}

const MAX_BYTES = 300 * 1024; // 300 KB

export async function compressReceiptPhoto(file: File): Promise<CompressedReceiptImage> {
    const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Gagal membaca berkas gambar.'));
        reader.readAsDataURL(file);
    });

    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Berkas bukan gambar yang valid.'));
        el.src = dataUrl;
    });

    const maxDim = 1280;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas tidak tersedia untuk kompresi gambar.');
    ctx.drawImage(img, 0, 0, width, height);

    const mimeType: 'image/jpeg' = 'image/jpeg';
    let quality = 0.82;
    let output = canvas.toDataURL(mimeType, quality);
    let base64Data = output.split(',')[1] ?? '';
    let sizeBytes = Math.ceil((base64Data.length * 3) / 4);

    while (sizeBytes > MAX_BYTES && quality > 0.25) {
        quality -= 0.12;
        output = canvas.toDataURL(mimeType, quality);
        base64Data = output.split(',')[1] ?? '';
        sizeBytes = Math.ceil((base64Data.length * 3) / 4);
    }

    if (sizeBytes > MAX_BYTES) {
        throw new Error('Ukuran foto tetap melebihi 300 KB setelah kompresi. Ambil foto lebih dekat/jelas.');
    }

    return { mimeType, base64Data, sizeBytes };
}
