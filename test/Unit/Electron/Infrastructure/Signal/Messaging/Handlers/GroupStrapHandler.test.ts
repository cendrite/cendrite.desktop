import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';

vi.mock('../../../../../../../src/Electron/Infrastructure/Persistence/Encryption/CryptographyService.js', () => ({
    CryptographyService: {
        getInstance: () => ({
            encrypt: async (value: string) => value,
            decrypt: async (value: string) => value,
        }),
    },
}));

import { initializeDatabase } from '../../../../../../../src/Electron/Infrastructure/Persistence/Context/DatabaseContext.js';
import { ChatStore } from '../../../../../../../src/Electron/Infrastructure/Persistence/Repositories/ChatStore.js';
import { GroupKeyRepository } from '../../../../../../../src/Electron/Infrastructure/Persistence/Repositories/GroupKeyRepository.js';
import { GroupRepository } from '../../../../../../../src/Electron/Infrastructure/Persistence/Repositories/GroupRepository.js';
import { GroupStrapHandler } from '../../../../../../../src/Electron/Infrastructure/Signal/Messaging/Handlers/GroupStrapHandler.js';
import { generateWriteKeyPair } from '../../../../../../../src/Electron/Infrastructure/Crypto/LedgerCodec.js';
import { Chat } from '../../../../../../../src/Electron/Domain/Aggregates/Chat.js';
import { GroupLifecycle } from '../../../../../../../src/Electron/Domain/Enums/GroupLifecycle.js';
import { GroupMemberRef } from '../../../../../../../src/Electron/Domain/Protocol/LedgerOperation.js';
import { GroupStrapPayload } from '../../../../../../../src/Electron/Domain/Protocol/Payload.js';
import { ChatPrivileges } from '../../../../../../../src/Shared/Enums/ChatPrivileges.js';
import { deriveProfileVersion } from '../../../../../../../src/Electron/Infrastructure/Crypto/ProfileCodec.js';

const GROUP_ID = '0199673a-3c1e-7c2b-9f2e-5d8b1a4c7e10';
const inviteKey = generateWriteKeyPair();
const bobKey = Buffer.alloc(32, 7).toString('base64');
const bob = new GroupMemberRef('bob', 'Bob', ChatPrivileges.Owner, bobKey, [], [], ['bob-laptop', 'bob-phone']);
const alice = new GroupMemberRef('alice', 'Alice', ChatPrivileges.Admin, null, [], [], ['alice-laptop']);

beforeAll(async () => {
    await initializeDatabase(':memory:');
});

beforeEach(async () => {
    await new ChatStore().clear();
    await new GroupRepository().deleteAll();
    await new GroupKeyRepository().deleteAll();
});

function createStrap(members: GroupMemberRef[]): GroupStrapPayload {
    const epochKeys = [Buffer.alloc(32, 1), Buffer.alloc(32, 2)].map((key) => key.toString('base64'));
    const headHash = Buffer.alloc(32, 9).toString('base64');

    return new GroupStrapPayload(GROUP_ID, 'Trip', 4, headHash, epochKeys, inviteKey.privateKey.toString('base64'), members);
}

async function receiveStrap(senderId: string, strap: GroupStrapPayload) {
    const writeKeySwapPump = { notify: vi.fn(), start: vi.fn(), stop: vi.fn() };
    const sut = new GroupStrapHandler(
        new ChatStore(),
        { get: async () => ({ userTag: 'alice' }) } as never,
        new GroupRepository(),
        new GroupKeyRepository(),
        writeKeySwapPump,
    );

    await sut.handlePayload(senderId, strap);

    return writeKeySwapPump;
}

describe('receiving a group strap', () => {
    test('joins the group, keeps its chat hidden and stores the profile keys of the members', async () => {
        const writeKeySwapPump = await receiveStrap('bob-laptop', createStrap([bob, alice]));

        const keys = new GroupKeyRepository();
        const writeKey = (await keys.getWriteKey(GROUP_ID))!;
        expect(writeKey.isInvite).toBe(true);
        expect(writeKey.publicKey.equals(inviteKey.publicKey)).toBe(true);
        expect(writeKey.privateKey.equals(inviteKey.privateKey)).toBe(true);
        expect((await keys.getEpochKey(GROUP_ID, 1))!.key.equals(Buffer.alloc(32, 1))).toBe(true);
        expect((await keys.getEpochKey(GROUP_ID, 2))!.key.equals(Buffer.alloc(32, 2))).toBe(true);

        const chat = await new ChatStore().getChatWithMembers(GROUP_ID);
        expect(chat).toMatchObject({ groupName: 'Trip', listed: false });
        expect(chat.members).toHaveLength(1);
        expect(chat.members[0]).toMatchObject({
            userTag: 'bob',
            displayName: 'Bob',
            privilege: ChatPrivileges.Owner,
            connectionIds: ['bob-laptop', 'bob-phone'],
            profileKey: bobKey,
            profileVersion: deriveProfileVersion(Buffer.from(bobKey, 'base64')),
        });

        const group = (await new GroupRepository().get(GROUP_ID))!;
        expect(group).toMatchObject({ lifecycle: GroupLifecycle.Active, version: 4, epoch: 2, privilege: ChatPrivileges.Admin });
        expect(group.headHash.equals(Buffer.alloc(32, 9))).toBe(true);

        expect(writeKeySwapPump.notify).toHaveBeenCalledOnce();
    });

    test.each([
        ['its chat already exists', 'bob-laptop', [bob, alice], true],
        ['it does not list this user', 'bob-laptop', [bob], false],
        ['its sender is not a member', 'mallory-laptop', [bob, alice], false],
    ])('ignores the strap when %s', async (_name, senderId, members, chatExists) => {
        if (chatExists) await new ChatStore().create(new Chat(GROUP_ID, [], []));

        const writeKeySwapPump = await receiveStrap(senderId, createStrap(members));

        expect(await new GroupRepository().get(GROUP_ID)).toBeNull();
        expect(await new GroupKeyRepository().getWriteKey(GROUP_ID)).toBeNull();
        expect(await new GroupKeyRepository().getEpochKeys(GROUP_ID)).toEqual([]);
        expect((await new ChatStore().getChat(GROUP_ID)) !== null).toBe(chatExists);
        expect(writeKeySwapPump.notify).not.toHaveBeenCalled();
    });
});
