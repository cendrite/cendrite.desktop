import { describe, expect, test } from 'vitest';
import { parsePayload } from '../../../../../src/Electron/Domain/Protocol/PayloadParser.js';
import {
    DeliveryStatusPayload,
    DirectMessagePayload,
    GroupMessagePayload,
    GroupStrapPayload,
    GroupUpdatedPayload,
    MediaPointer,
    PayloadType,
} from '../../../../../src/Electron/Domain/Protocol/Payload.js';
import { GroupMemberRef } from '../../../../../src/Electron/Domain/Protocol/LedgerOperation.js';
import { ChatPrivileges } from '../../../../../src/Shared/Enums/ChatPrivileges.js';
import { DeliveryStatus } from '../../../../../src/Shared/Enums/DeliveryStatus.js';

const GROUP_ID = '0199673a-3c1e-7c2b-9f2e-5d8b1a4c7e10';
const DIRECT_CHAT_ID = '3f2b8c1d9e4a7b6c5d0e1f2a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e';
const media = [new MediaPointer('media-1', 'image/png', 'iv', 'key')];
const member = new GroupMemberRef('alice', 'Alice', ChatPrivileges.Owner, null, ['write'], [], ['alice-laptop']);

const sent = (payload: object) => JSON.stringify(payload);

describe('parsing a received payload', () => {
    test.each([
        ['a direct message', new DirectMessagePayload('msg-1', DIRECT_CHAT_ID, ['alice', 'bob'], 'hi', media, 'token', new Date(1_000))],
        ['a group message', new GroupMessagePayload('msg-1', GROUP_ID, 'hi', media, 'token', new Date(1_000))],
        ['a delivery status', new DeliveryStatusPayload(GROUP_ID, ['msg-1'], DeliveryStatus.Read)],
        ['a group update', new GroupUpdatedPayload(GROUP_ID, 'Group', 2, 1, 'head')],
        ['a strap', new GroupStrapPayload(GROUP_ID, 'Group', 1, 'head', ['epoch'], 'invite', [member])],
    ])('reads back %s as the class it was sent as', (_name, payload) => {
        const parsed = parsePayload(sent(payload));

        expect(parsed).toBeInstanceOf(payload.constructor);
        expect(parsed).toEqual(payload);
    });

    test('refuses a direct message that names a group id as its chat', () => {
        const payload = new DirectMessagePayload('msg-1', GROUP_ID, ['alice', 'bob'], 'hi', [], 'token', new Date(1_000));

        expect(parsePayload(sent(payload))).toBeNull();
    });

    test('refuses a group message whose chat id is not a group id', () => {
        const payload = new GroupMessagePayload('msg-1', DIRECT_CHAT_ID, 'hi', [], 'token', new Date(1_000));

        expect(parsePayload(sent(payload))).toBeNull();
    });

    test.each([
        ['text that is not JSON', 'not json'],
        ['an unused payload type', sent({ type: PayloadType.SettingsUpdate })],
        ['a message without a timestamp', sent({ ...new GroupMessagePayload('msg-1', GROUP_ID, 'hi', [], 'token', new Date(1_000)), timestamp: undefined })],
        ['a delivery status with an unknown status', sent({ ...new DeliveryStatusPayload(GROUP_ID, ['msg-1'], DeliveryStatus.Read), deliveryStatus: 99 })],
        ['a strap with a broken member', sent({ ...new GroupStrapPayload(GROUP_ID, 'Group', 1, 'head', [], 'invite', [member]), members: [{ userTag: 'alice' }] })],
    ])('refuses %s', (_name, json) => {
        expect(parsePayload(json)).toBeNull();
    });
});
