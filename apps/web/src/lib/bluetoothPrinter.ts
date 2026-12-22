const THERMAL_SERVICE_UUIDS = [
    '000018f0-0000-1000-8000-00805f9b34fb',
    'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
];

interface WebBluetoothNavigator extends Navigator {
    bluetooth?: {
        requestDevice: (options: {
            acceptAllDevices: boolean;
            optionalServices: string[];
        }) => Promise<{
            gatt?: {
                connect: () => Promise<{
                    getPrimaryService: (uuid: string) => Promise<{
                        getCharacteristics: () => Promise<
                            Array<{
                                properties: { write?: boolean; writeWithoutResponse?: boolean };
                                writeValue: (data: BufferSource) => Promise<void>;
                            }>
                        >;
                    }>;
                }>;
                disconnect: () => void;
            };
        }>;
    };
}

export function isBluetoothPrintingSupported(): boolean {
    return typeof navigator !== 'undefined' && Boolean((navigator as WebBluetoothNavigator).bluetooth);
}

export async function printEscPosViaBluetooth(bytes: Uint8Array): Promise<void> {
    const bt = (navigator as WebBluetoothNavigator).bluetooth;
    if (!bt) {
        throw new Error('Browser/perangkat ini belum mendukung Web Bluetooth. Gunakan cetak browser.');
    }

    const device = await bt.requestDevice({
        acceptAllDevices: true,
        optionalServices: THERMAL_SERVICE_UUIDS,
    });

    const server = await device.gatt?.connect();
    if (!server) {
        throw new Error('Gagal terhubung ke printer Bluetooth thermal.');
    }

    try {
        let writableChar: { writeValue: (data: BufferSource) => Promise<void> } | null = null;
        for (const uuid of THERMAL_SERVICE_UUIDS) {
            try {
                const service = await server.getPrimaryService(uuid);
                const chars = await service.getCharacteristics();
                const found = chars.find((c) => c.properties.write || c.properties.writeWithoutResponse);
                if (found) {
                    writableChar = found;
                    break;
                }
            } catch {
                // try next known thermal service UUID
            }
        }

        if (!writableChar) {
            throw new Error('Karakteristik tulis ESC/POS tidak ditemukan pada printer yang dipilih.');
        }

        const chunkSize = 128;
        for (let i = 0; i < bytes.length; i += chunkSize) {
            const chunk = bytes.slice(i, i + chunkSize);
            await writableChar.writeValue(chunk);
        }
    } finally {
        device.gatt?.disconnect();
    }
}
