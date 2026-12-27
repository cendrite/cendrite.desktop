import { describe, expect, test, vi } from 'vitest';
import { CheckDeviceLinkCommandHandler } from '#electron/Application/Features/Authentication/Commands/CheckDeviceLinkCommandHandler';
import { PendingFlowStore } from '#electron/Infrastructure/Services/PendingFlowStore';
import { CheckDeviceLinkCommand } from '#shared/Devices/CheckDeviceLink';
import { Result } from '#shared/Result/Result';
import { UserContract } from '#shared/Models/UserContract';
import { generateDataKey, generateLinkKey, sealStoreKeysForLink } from '#electron/Infrastructure/Crypto/AccountStoreCodec';

const userId = '3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b';

function setup() {
    const linkKey = generateLinkKey();
    const recoveryKey = generateLinkKey();
    const dataKey = generateDataKey();
    const sealedAccountStoreKey = sealStoreKeysForLink(dataKey, Buffer.from(recoveryKey.publicKey), Buffer.from(linkKey.publicKey)).toString('base64');

    const pendingFlowStore = new PendingFlowStore();
    pendingFlowStore.set('deviceLink', {
        pendingLinkId: 'link-1',
        pollSecret: 'secret',
        devicePublicKey: 'public',
        devicePrivateKey: 'private',
        signalIdentity: { publicKey: 'signal-public', privateKey: 'signal-private' },
        linkSecretKey: Buffer.from(linkKey.secretKey).toString('base64'),
    });

    const deviceProvider = {
        getLinkStatus: vi.fn(async () => Result.success({ status: 'Approved', userId, deviceId: 'device-2', deviceConnectionId: 'conn-2', sealedAccountStoreKey })),
    };
    const session = {
        start: vi.fn(async () => Result.success(new UserContract(userId, 'Alice', '123456789012', 'device-2', 'conn-2', []))),
    };

    const sut = new CheckDeviceLinkCommandHandler(
        deviceProvider as never,
        pendingFlowStore,
        session as never,
        { syncStore: vi.fn(async () => Result.success({ friends: {} })) } as never,
        { appendEvent: vi.fn(async () => undefined) } as never,
        { get: async () => ({ userTag: '123456789012' }) } as never,
        { notify: vi.fn() } as never,
        { syncFriends: vi.fn(async () => Result.success()) } as never,
    );

    return { sut, session, pendingFlowStore, dataKey, recoveryKey };
}

describe('check device link', () => {
    test('an approved link starts the session with the store keys from the link', async () => {
        const { sut, session, pendingFlowStore, dataKey, recoveryKey } = setup();

        const result = await sut.handle(new CheckDeviceLinkCommand());

        expect(result.success && result.data.status).toBe('approved');
        expect((session.start.mock.calls[0] as unknown[])[3]).toMatchObject({
            id: userId,
            dataKey: dataKey.toString('base64'),
            recoveryPublicKey: Buffer.from(recoveryKey.publicKey).toString('base64'),
            version: 0,
        });
        expect(pendingFlowStore.get('deviceLink')).toBeNull();
    });
});
