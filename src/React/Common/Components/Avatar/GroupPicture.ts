import { GROUP_PICTURE_MAX_BYTES, GROUP_PICTURE_SIZE } from '@/Shared/Groups/SetGroupPicture.ts';

const QUALITIES = [0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2];

export async function renderGroupPicture(source: Blob): Promise<string> {
    const image = await createImageBitmap(source);

    try {
        const canvas = document.createElement('canvas');
        canvas.width = GROUP_PICTURE_SIZE;
        canvas.height = GROUP_PICTURE_SIZE;

        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas is not available');

        const side = Math.min(image.width, image.height);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, GROUP_PICTURE_SIZE, GROUP_PICTURE_SIZE);
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(
            image,
            (image.width - side) / 2,
            (image.height - side) / 2,
            side,
            side,
            0,
            0,
            GROUP_PICTURE_SIZE,
            GROUP_PICTURE_SIZE,
        );

        for (const quality of QUALITIES) {
            const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
            if (blob && blob.size <= GROUP_PICTURE_MAX_BYTES) return toBase64(new Uint8Array(await blob.arrayBuffer()));
        }
    } finally {
        image.close();
    }

    throw new Error('The picture could not be made small enough');
}

export function groupPictureBlob(picture: string): Blob {
    const bytes = Uint8Array.from(atob(picture), (char) => char.charCodeAt(0));
    return new Blob([bytes], { type: 'image/jpeg' });
}

function toBase64(bytes: Uint8Array): string {
    return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''));
}
