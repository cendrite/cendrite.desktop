import { GROUP_PICTURE_SIZE } from '#shared/Groups/SetGroupPicture';

export function jpeg(width = GROUP_PICTURE_SIZE, height = GROUP_PICTURE_SIZE, totalBytes = 64): Buffer {
    const header = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0, 0, 0, 0, 0x01, 0x01, 0x11, 0x00]);
    header.writeUInt16BE(height, 13);
    header.writeUInt16BE(width, 15);
    return Buffer.concat([header, Buffer.alloc(totalBytes - header.length, 0x55)]);
}

export function picture(fill = 64): string {
    return jpeg(GROUP_PICTURE_SIZE, GROUP_PICTURE_SIZE, fill).toString('base64');
}
