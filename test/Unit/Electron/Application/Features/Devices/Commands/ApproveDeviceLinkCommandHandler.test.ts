import { describe, expect, test, vi } from 'vitest';
import nacl from 'tweetnacl';
import { ApproveDeviceLinkCommandHandler } from '#electron/Application/Features/Devices/Commands/ApproveDeviceLinkCommandHandler';
import { fingerprintOf } from '#electron/Infrastructure/Crypto/Fingerprint';
import { ApproveDeviceLinkCommand } from '#shared/Devices/ApproveDeviceLink';
import { Result } from '#shared/Result/Result';
import { generateLinkKey, signLinkPublicKey } from '#electron/Infrastructure/Crypto/AccountStoreCodec';
import { AccountStoreState } from '#electron/Domain/Entities/AccountStoreState';

const newDeviceKeys = nacl.sign.keyPair();
const newDeviceKey = Buffer.from(newDeviceKeys.publicKey).toString('base64');
const linkPublicKey = Buffer.from(generateLinkKey().publicKey);
const linkPublicKeySignature = signLinkPublicKey(Buffer.from(newDeviceKeys.secretKey), linkPublicKey).toString('base64');
const newSignalKey = Buffer.from([5, ...nacl.randomBytes(32)]).toString('base64');

function setup() {
    const provider = {
        getPendingLink: vi.fn(async () =>
            Result.success({ pendingLinkId: 'p1', devicePublicKey: newDeviceKey, signalIdentityKey: newSignalKey, devicePlatform: 'Linux', accountPublicKey: 'acc', linkPublicKey: linkPublicKey.toString('base64'), linkPublicKeySignature, expiresAt: '' }),
        ),
        approveLink: vi.fn(async () => Result.success()),
        rejectLink: vi.fn(async () => Result.success()),
    };
    const signer = { signDeviceApproval: vi.fn(async () => 'signature') };
    const accountStoreStateRepository = {
        get: vi.fn(async () => new AccountStoreState('u1', Buffer.alloc(32, 1).toString('base64'), Buffer.from(generateLinkKey().publicKey).toString('base64'), 1, null)),
    };
    return { provider, signer, sut: new ApproveDeviceLinkCommandHandler(provider as never, signer as never, accountStoreStateRepository as never) };
}

describe('approving a device link', () => {
    test('a picked code that does not match the new device is never signed and cancels the request', async () => {
        const { sut, provider, signer } = setup();

        const result = await sut.handle(new ApproveDeviceLinkCommand('p1', '00000 00000 00000 00000'));

        expect(result.success).toBe(false);
        expect(signer.signDeviceApproval).not.toHaveBeenCalled();
        expect(provider.approveLink).not.toHaveBeenCalled();
        expect(provider.rejectLink).toHaveBeenCalledWith('p1');
    });

    test('a code computed from the device key alone does not match, so a swapped Signal key is caught', async () => {
        const { sut, signer } = setup();

        const result = await sut.handle(new ApproveDeviceLinkCommand('p1', fingerprintOf(newDeviceKey, Buffer.from([5, ...nacl.randomBytes(32)]).toString('base64'))));

        expect(result.success).toBe(false);
        expect(signer.signDeviceApproval).not.toHaveBeenCalled();
    });

    test('the matching code signs the account key, the new device key and its Signal key, then approves', async () => {
        const { sut, provider, signer } = setup();

        const result = await sut.handle(new ApproveDeviceLinkCommand('p1', fingerprintOf(newDeviceKey, newSignalKey)));

        expect(result.success).toBe(true);
        expect(signer.signDeviceApproval).toHaveBeenCalledWith('acc', newDeviceKey, newSignalKey);
        expect(provider.approveLink).toHaveBeenCalledWith('p1', 'signature', expect.any(String));
    });
});
