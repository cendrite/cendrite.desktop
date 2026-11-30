import { GROUP_PICTURE_MAX_BYTES, GROUP_PICTURE_SIZE } from '#shared/Groups/SetGroupPicture';

const MAX_BASE64_LENGTH = Math.ceil(GROUP_PICTURE_MAX_BYTES / 3) * 4;
const START_OF_SCAN = 0xda;
const FRAME_HEADERS = [0xc0, 0xc1, 0xc2];

export function isGroupPicture(picture: string): boolean {
    if (picture.length > MAX_BASE64_LENGTH) return false;

    const bytes = Buffer.from(picture, 'base64');
    if (bytes.length > GROUP_PICTURE_MAX_BYTES || bytes.toString('base64') !== picture) return false;

    const size = jpegSize(bytes);
    return size?.width === GROUP_PICTURE_SIZE && size.height === GROUP_PICTURE_SIZE;
}

function jpegSize(bytes: Buffer): { width: number; height: number } | null {
    if (bytes.length < 4 || bytes.readUInt16BE(0) !== 0xffd8) return null;

    let offset = 2;

    while (offset + 4 <= bytes.length) {
        if (bytes[offset] !== 0xff) return null;

        const marker = bytes[offset + 1];
        const length = bytes.readUInt16BE(offset + 2);
        if (marker === START_OF_SCAN || length < 2) return null;

        if (FRAME_HEADERS.includes(marker)) {
            if (offset + 9 > bytes.length) return null;
            return { height: bytes.readUInt16BE(offset + 5), width: bytes.readUInt16BE(offset + 7) };
        }

        offset += 2 + length;
    }

    return null;
}
