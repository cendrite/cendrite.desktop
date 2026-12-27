import { describe, expect, test, vi } from 'vitest';
import nacl from 'tweetnacl';

vi.mock('electron', () => ({ app: { getVersion: () => '1.4.2' } }));

import { RecoverAccountCommandHandler } from '#electron/Application/Features/Authentication/Commands/RecoverAccountCommandHandler';
import { NonceSigner } from '#electron/Infrastructure/Services/NonceSigner';
import { deriveAccountKey } from '#electron/Infrastructure/Crypto/AccountKey';
import { RecoverAccountCommand } from '#shared/Authentication/Recover';
import { RecoverRequest } from '#electron/Application/Contracts/Providers/IAuthenticationProvider';
import { Result } from '#shared/Result/Result';
import { ErrorMessage } from '#shared/Result/ErrorMessage';
import { UserContract } from '#shared/Models/UserContract';
import { DevicesChangedPayload } from '#electron/Domain/Protocol/Payload';
import { deriveStoreRecoveryKey, encryptStore, generateDataKey, sealDataKey } from '#electron/Infrastructure/Crypto/AccountStoreCodec';

const phrase = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about'.split(' ');
const challenge = Buffer.from(Uint8Array.from({ length: 32 }, (_, i) => i)).toString('base64');
const userId = '3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b';
const dataKey = generateDataKey();
const storeRecoveryBox = sealDataKey(dataKey, Buffer.from(deriveStoreRecoveryKey(phrase).publicKey)).toString('base64');
const storeCiphertext = encryptStore(dataKey, userId, 1, Buffer.from('{}')).toString('base64');

function setup() {
    const provider = {
        getRecoveryChallenge: vi.fn(async (_key: string) => Result.success({ challengeId: 'challenge-1', challenge, expiresAt: '' })),
        recover: vi.fn(async (_req: RecoverRequest) => Result.success({ userId, deviceId: 'device-2', deviceConnectionId: 'conn-2', storeVersion: 1, storeCiphertext, storeRecoveryBox })),
    };
    const session = {
        start: vi.fn(async () => Result.success(new UserContract(userId, 'alice', 'alice#1', 'device-2', 'conn-2', []))),
    };
    const keyGenerator = { generateIdentity: vi.fn(() => ({ publicKey: Buffer.from([5, ...new Array(32).fill(7)]).toString('base64'), privateKey: 'signal-private' })) };
    const accountStoreService = { syncStore: vi.fn(async () => Result.success({ friends: { bob: { addedAt: 1, profileKey: 'bob-key' } } })) };
    const eventRepository = { appendEvent: vi.fn(async (_event: { recipientTag: string; payload: unknown }) => undefined) };
    const userRepository = { get: async () => ({ userTag: 'alice' }) };
    const friendPayloadPump = { notify: vi.fn() };
    const friendService = { syncFriends: vi.fn(async () => Result.success()) };
    const profileService = { refreshProfile: vi.fn(async () => Result.success({ name: 'Alice' })) };
    const sut = new RecoverAccountCommandHandler(
        provider as never,
        new NonceSigner(null as never),
        session as never,
        keyGenerator as never,
        { save: vi.fn(async () => undefined) } as never,
        accountStoreService as never,
        eventRepository as never,
        userRepository as never,
        friendPayloadPump as never,
        friendService as never,
        profileService as never,
    );
    return { sut, provider, session, eventRepository, friendService, profileService };
}

describe('recover account', () => {
    test('rejects a phrase with a bad checksum without calling the server', async () => {
        const { sut, provider } = setup();

        const result = await sut.handle(new RecoverAccountCommand([...phrase.slice(0, 11), 'abandon']));

        expect(result.success).toBe(false);
        expect(provider.getRecoveryChallenge).not.toHaveBeenCalled();
    });

    test('rejects a phrase with the wrong number of words', async () => {
        const { sut, provider } = setup();

        const result = await sut.handle(new RecoverAccountCommand(phrase.slice(0, 11)));

        expect(result.success).toBe(false);
        expect(provider.getRecoveryChallenge).not.toHaveBeenCalled();
    });

    test('signs the challenge and approves the new device with the phrase key, then starts the session', async () => {
        const { sut, provider, session } = setup();

        const result = await sut.handle(new RecoverAccountCommand(phrase.map((w) => ` ${w.toUpperCase()} `)));

        expect(result.success).toBe(true);
        const key = deriveAccountKey(phrase);
        const accountPublicKey = Buffer.from(key.publicKey).toString('base64');
        expect(provider.getRecoveryChallenge).toHaveBeenCalledWith(accountPublicKey);

        const request = provider.recover.mock.calls[0][0];
        expect(request.accountPublicKey).toBe(accountPublicKey);
        expect(nacl.sign.detached.verify(
            Buffer.concat([Buffer.from('cendrite-recovery-v1'), Buffer.from(challenge, 'base64')]),
            Buffer.from(request.challengeSignature, 'base64'),
            key.publicKey,
        )).toBe(true);
        expect(nacl.sign.detached.verify(
            Buffer.concat([
                Buffer.from('device-approval-v1'),
                key.publicKey,
                Buffer.from(request.devicePublicKey, 'base64'),
                Buffer.from(request.signalIdentityKey, 'base64'),
            ]),
            Buffer.from(request.deviceApproval, 'base64'),
            key.publicKey,
        )).toBe(true);
        expect(request).toMatchObject({ challengeId: 'challenge-1', deviceAppVersion: '1.4', deviceType: 2 });

        const startedDevice = (session.start.mock.calls[0] as unknown[])[1] as { id: string; publicKey: string };
        expect(startedDevice.id).toBe('device-2');
        expect(startedDevice.publicKey).toBe(request.devicePublicKey);
        expect((session.start.mock.calls[0] as unknown[])[2]).toEqual({ publicKey: request.signalIdentityKey, privateKey: 'signal-private' });
    });

    test('turns a server rejection into a friendly message without starting a session', async () => {
        const { sut, provider, session } = setup();
        provider.recover.mockResolvedValueOnce(Result.fail(new ErrorMessage('Bad Request', 'Recovery failed')) as never);

        const result = await sut.handle(new RecoverAccountCommand(phrase));

        expect(result.success).toBe(false);
        if (!result.success) expect(result.errorMessage.code).toBe('RecoveryFailed');
        expect(session.start).not.toHaveBeenCalled();
    });

    test('reports rate limiting on the challenge separately', async () => {
        const { sut, provider } = setup();
        provider.getRecoveryChallenge.mockResolvedValueOnce(Result.fail(new ErrorMessage('Too Many Requests', 'slow down')) as never);

        const result = await sut.handle(new RecoverAccountCommand(phrase));

        expect(result.success).toBe(false);
        if (!result.success) expect(result.errorMessage.code).toBe('TooManyRequests');
        expect(provider.recover).not.toHaveBeenCalled();
    });

    test('returns the name from the profile', async () => {
        const { sut, profileService } = setup();

        const result = await sut.handle(new RecoverAccountCommand(phrase));

        expect(profileService.refreshProfile).toHaveBeenCalledOnce();
        expect(result.success && result.data.username).toBe('Alice');
    });

    test('fills in the friends on the new device, then tells them and the other devices about it', async () => {
        const { sut, eventRepository, friendService } = setup();

        const result = await sut.handle(new RecoverAccountCommand(phrase));

        expect(result.success).toBe(true);
        expect(friendService.syncFriends).toHaveBeenCalledOnce();
        expect(eventRepository.appendEvent.mock.calls.map(([event]) => event.recipientTag)).toEqual(['bob', 'alice']);
        expect(eventRepository.appendEvent.mock.calls[0][0].payload).toBeInstanceOf(DevicesChangedPayload);
    });
});
