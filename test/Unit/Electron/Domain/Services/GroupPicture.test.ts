import { describe, expect, test } from 'vitest';
import { isGroupPicture } from '#electron/Domain/Services/GroupPicture';
import { GROUP_PICTURE_MAX_BYTES } from '#shared/Groups/SetGroupPicture';
import { jpeg, picture } from '../../Fixtures/GroupPictureFixture.js';

describe('a group picture', () => {
    test('accepts a JPEG of the right size, up to the limit', () => {
        expect(isGroupPicture(picture())).toBe(true);
        expect(isGroupPicture(picture(GROUP_PICTURE_MAX_BYTES))).toBe(true);
    });

    test.each([
        ['one byte over the limit', picture(GROUP_PICTURE_MAX_BYTES + 1)],
        ['a JPEG that claims huge dimensions', jpeg(65535, 65535).toString('base64')],
        ['a wrong width', jpeg(255, 256).toString('base64')],
        ['a wrong height', jpeg(256, 255).toString('base64')],
        ['a PNG', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).toString('base64')],
        ['an SVG', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>').toString('base64')],
        ['text that is not base64', '<script>'],
        ['base64 with extra characters', `${picture()}\n`],
        ['a JPEG cut off before its size', jpeg().subarray(0, 12).toString('base64')],
        ['a JPEG whose frame header is cut off', jpeg().subarray(0, 15).toString('base64')],
        ['a JPEG with a zero-length segment', Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]).toString('base64')],
        ['nothing', ''],
    ])('rejects %s', (_, value) => {
        expect(isGroupPicture(value)).toBe(false);
    });
});
