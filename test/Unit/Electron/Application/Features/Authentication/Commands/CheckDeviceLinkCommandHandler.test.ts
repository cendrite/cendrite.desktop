import { describe, expect, test, vi } from 'vitest';
import { CheckDeviceLinkCommandHandler } from '#electron/Application/Features/Authentication/Commands/CheckDeviceLinkCommandHandler';
import { PendingFlowStore } from '#electron/Infrastructure/Services/PendingFlowStore';
import { CheckDeviceLinkCommand } from '#shared/Devices/CheckDeviceLink';
import { Result } from '#shared/Result/Result';
import { ErrorMessage } from '#shared/Result/ErrorMessage';
import { UserContract } from '#shared/Models/UserContract';
import { generateDataKey, generateLinkKey, sealStoreKeysForLink } from '#electron/Infrastructure/Crypto/AccountStoreCodec';

const userId = '3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b';

function setup() {
    const linkKey = generateLinkKey();
    const recoveryKey = generateLinkKey();
    const sealedAccountStoreKey = sealStoreKeysForLink(generateDataKey(), Buffer.from(recoveryKey.publicKey), Buffer.from(linkKey.publicKey)).toString('base64');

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
        start: vi.fn(async () => Result.success(new UserContract(userId, '123456789012', '123456789012', 'device-2', 'conn-2', []))),
    };
    const accountStoreService = { syncStore: vi.fn(async () => Result.success({ friends: {} })) };
    const profileService = { refreshProfile: vi.fn(async () => Result.success({ name: 'Alice' })) };

    const sut = new CheckDeviceLinkCommandHandler(
        deviceProvider as never,
        pendingFlowStore,
        session as never,
        { save: vi.fn(async () => undefined) } as never,
        accountStoreService as never,
        { appendEvent: vi.fn(async () => undefined) } as never,
        { get: async () => ({ userTag: '123456789012' }) } as never,
        { notify: vi.fn() } as never,
        { syncFriends: vi.fn(async () => Result.success()) } as never,
        profileService as never,
    );

    return { sut, profileService, pendingFlowStore };
}

describe('check device link', () => {
    test('an approved link returns the name from the profile', async () => {
        const { sut, profileService } = setup();

        const result = await sut.handle(new CheckDeviceLinkCommand());

        expect(profileService.refreshProfile).toHaveBeenCalledOnce();
        expect(result.success && result.data.user?.username).toBe('Alice');
    });

    test('a failed profile refresh fails the link and keeps it pending', async () => {
        const { sut, profileService, pendingFlowStore } = setup();
        profileService.refreshProfile.mockResolvedValueOnce(Result.fail(new ErrorMessage('ApiError', 'down')) as never);

        const result = await sut.handle(new CheckDeviceLinkCommand());

        expect(result.success).toBe(false);
        expect(pendingFlowStore.get('deviceLink')).not.toBeNull();
    });
});
