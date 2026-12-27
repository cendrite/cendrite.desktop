import { describe, expect, test, vi } from 'vitest';
import { DeviceSessionService } from '#electron/Application/Services/Device/DeviceSessionService';
import { Device } from '#electron/Domain/Entities/Device';
import { Result } from '#shared/Result/Result';
import { ErrorMessage } from '#shared/Result/ErrorMessage';
import { AccountStoreState } from '#electron/Domain/Entities/AccountStoreState';
import { Avatar } from '#electron/Domain/Entities/Avatar';

const chainDevice = (connectionId: string, removed: boolean) => ({
    id: `device-${connectionId}`,
    connectionId,
    publicKey: 'public',
    signalIdentityKey: 'signal',
    approvedBy: null,
    approvalSignature: null,
    removed,
});

const chain = {
    userTag: '123456789012',
    accountPublicKey: 'account-public',
    devices: [chainDevice('conn-1', false), chainDevice('conn-2', false), chainDevice('conn-3', true)],
    rotations: [],
};

function setup(overrides: { tokenInit?: () => Promise<void> } = {}) {
    const calls: string[] = [];
    const track = (name: string, value?: unknown) => vi.fn(async () => { calls.push(name); return value; });

    const deps = {
        deviceRepository: { delete: track('device.delete'), create: track('device.create') },
        userRepository: {
            delete: track('user.delete'),
            create: vi.fn(async (user: unknown) => { calls.push('user.create'); return user; }),
        },
        deviceProvider: { getDeviceChain: track('chain', Result.success(chain)) },
        tokenManager: { init: vi.fn(overrides.tokenInit ?? (async () => { calls.push('token.init'); })), disableAndClear: vi.fn() },
        keyGenerator: { generateKeyBundle: track('keys') },
        signalManager: { connect: track('signal.connect'), disconnect: track('signal.disconnect') },
        messagePump: { start: vi.fn() },
        deliveryStatusUpdatePump: { start: vi.fn() },
        friendPayloadPump: { start: vi.fn() },
        preKeyPump: { start: vi.fn() },
        writeKeySwapPump: { start: vi.fn() },
        inboxPump: { start: vi.fn() },
        purgeLocalDataService: { purgeLocalData: track('purge') },
        accountStoreStateRepository: { save: track('state.save') },
        accountStoreService: { syncStore: track('store', Result.success({ profileKey: 'profile-key' })) },
        profileService: { readProfile: track('profile', Result.success({ name: 'Alice', avatar: Buffer.from('alice-picture') })) },
        avatarRepository: { save: vi.fn(async () => 'alice-avatar-key') },
    };

    const sut = new DeviceSessionService(
        deps.deviceRepository as never,
        deps.userRepository as never,
        deps.deviceProvider as never,
        deps.tokenManager as never,
        deps.keyGenerator as never,
        deps.signalManager as never,
        deps.messagePump as never,
        deps.deliveryStatusUpdatePump as never,
        deps.friendPayloadPump as never,
        deps.preKeyPump as never,
        deps.writeKeySwapPump as never,
        deps.inboxPump as never,
        deps.purgeLocalDataService as never,
        deps.accountStoreStateRepository as never,
        deps.accountStoreService as never,
        deps.profileService as never,
        deps.avatarRepository as never,
    );

    return { sut, deps, calls };
}

const device = () => new Device('device-1', 'conn-1', 'private', 'public');
const identity = { publicKey: 'signal-public', privateKey: 'signal-private' };
const state = new AccountStoreState('user-1', 'data-key', 'recovery-public', 1, null);

describe('device session', () => {
    test('clears stale local state before saving the new device, then signs in', async () => {
        const { sut, deps, calls } = setup();

        const result = await sut.start('user-1', device(), identity, state);

        expect(result.success).toBe(true);
        expect(calls.slice(0, 3)).toEqual(['user.delete', 'device.delete', 'device.create']);
        expect(calls).toContain('token.init');
        expect(deps.tokenManager.init).toHaveBeenCalledWith('user-1', 'device-1');
        expect(deps.messagePump.start).toHaveBeenCalledOnce();
        expect(deps.purgeLocalDataService.purgeLocalData).not.toHaveBeenCalled();
        if (result.success) {
            expect(result.data.deviceId).toBe('device-1');
            expect(result.data.username).toBe('Alice');
            expect(result.data.tag).toBe('123456789012');
            expect(result.data.avatarKey).toBe('alice-avatar-key');
            expect(result.data.externalConnectionIds).toEqual(['conn-2']);
        }
    });

    test('rolls back and leaves no device behind when a step after saving fails', async () => {
        const { sut, deps } = setup({ tokenInit: async () => { throw new Error('verify-nonce failed'); } });

        const result = await sut.start('user-1', device(), identity, state);

        expect(result.success).toBe(false);
        expect(deps.signalManager.disconnect).toHaveBeenCalledOnce();
        expect(deps.tokenManager.disableAndClear).toHaveBeenCalledOnce();
        expect(deps.purgeLocalDataService.purgeLocalData).toHaveBeenCalledOnce();
        expect(deps.messagePump.start).not.toHaveBeenCalled();
    });

    test('rolls back when the device chain cannot be fetched', async () => {
        const { sut, deps } = setup();
        deps.deviceProvider.getDeviceChain = vi.fn(async () => Result.fail(new ErrorMessage('ApiError', 'down'))) as never;

        const result = await sut.start('user-1', device(), identity, state);

        expect(result.success).toBe(false);
        expect(deps.purgeLocalDataService.purgeLocalData).toHaveBeenCalledOnce();
    });

    test('saves the account store state and reads the profile with its key', async () => {
        const { sut, deps } = setup();

        await sut.start('user-1', device(), identity, state);

        expect(deps.accountStoreStateRepository.save).toHaveBeenCalledWith(state);
        expect(deps.profileService.readProfile).toHaveBeenCalledWith('profile-key');
        expect(deps.avatarRepository.save).toHaveBeenCalledWith(Avatar.ownTag, Buffer.from('alice-picture'));
    });

    test('rolls back when the profile cannot be read', async () => {
        const { sut, deps } = setup();
        deps.profileService.readProfile = vi.fn(async () => Result.fail(new ErrorMessage('ApiError', 'down'))) as never;

        const result = await sut.start('user-1', device(), identity, state);

        expect(result.success).toBe(false);
        expect(deps.userRepository.create).not.toHaveBeenCalled();
        expect(deps.purgeLocalDataService.purgeLocalData).toHaveBeenCalledOnce();
    });

    test('publishes the key bundle only after every remote step succeeded', async () => {
        const { sut, calls, deps } = setup();

        await sut.start('user-1', device(), identity, state);

        expect(calls.indexOf('keys')).toBeGreaterThan(calls.indexOf('signal.connect'));
        expect(calls.indexOf('keys')).toBeGreaterThan(calls.indexOf('chain'));
        expect(calls.indexOf('keys')).toBeGreaterThan(calls.indexOf('user.create'));
        expect(deps.keyGenerator.generateKeyBundle).toHaveBeenCalledWith('conn-1', identity);
    });

    test('a failed setup publishes no key bundle, so a retry is the first key for the device', async () => {
        const { sut, deps } = setup();
        deps.deviceProvider.getDeviceChain = vi.fn(async () => Result.fail(new ErrorMessage('ApiError', 'down'))) as never;

        await sut.start('user-1', device(), identity, state);

        expect(deps.keyGenerator.generateKeyBundle).not.toHaveBeenCalled();
    });
});
