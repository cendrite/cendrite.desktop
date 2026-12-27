import { v4 as uuid } from 'uuid';
import { IEventRepository } from '#electron/Application/Contracts/Providers/IEventRepository';
import { IUserRepository } from '#electron/Application/Contracts/Repositories/IUserRepository';
import { IPump } from '#electron/Application/Contracts/Services/IPump';
import { IAccountStoreService } from '#electron/Application/Services/AccountStore/AccountStoreService';
import { FriendPayloadEvent } from '#electron/Domain/Events/FriendPayloadEvent';
import { DevicesChangedPayload } from '#electron/Domain/Protocol/Payload';
import { IFriendService } from '#electron/Application/Services/Friend/FriendService';
import { IProfileService } from '#electron/Application/Services/Profile/ProfileService';
import { Result } from '#shared/Result/Result';
import { ErrorMessage } from '#shared/Result/ErrorMessage';
import { UserContract } from '#shared/Models/UserContract';
import { Handler } from '#electron/Application/Mediator/Handler';
import { RecoverAccountCommand } from '#shared/Authentication/Recover';
import { Device } from '#electron/Domain/Entities/Device';
import { IAuthenticationProvider } from '#electron/Application/Contracts/Providers/IAuthenticationProvider';
import { INonceSigner } from '#electron/Application/Contracts/Services/INonceSigner';
import { IKeyGenerator } from '#electron/Application/Contracts/Services/IKeyGenerator';
import { IDeviceSessionService } from '#electron/Application/Services/Device/DeviceSessionService';
import { currentDeviceInfo } from '#electron/Application/Services/Device/DeviceInfo';
import { IAccountStoreStateRepository } from '#electron/Application/Contracts/Repositories/IAccountStoreStateRepository';
import { AccountStoreState } from '#electron/Domain/Entities/AccountStoreState';
import { decryptStore, deriveStoreRecoveryKey, hashStoreDocument, openDataKey } from '#electron/Infrastructure/Crypto/AccountStoreCodec';
import {
    deriveAccountKey,
    isValidRecoveryPhrase,
    signDeviceApproval,
    signRecoveryChallenge,
} from '#electron/Infrastructure/Crypto/AccountKey';

const TOO_MANY_REQUESTS = 'Too Many Requests';

export class RecoverAccountCommandHandler implements Handler<RecoverAccountCommand, UserContract> {
    constructor(
        private readonly authenticationProvider: IAuthenticationProvider,
        private readonly nonceSigner: INonceSigner,
        private readonly deviceSessionService: IDeviceSessionService,
        private readonly keyGenerator: IKeyGenerator,
        private readonly accountStoreStateRepository: IAccountStoreStateRepository,
        private readonly accountStoreService: IAccountStoreService,
        private readonly eventRepository: IEventRepository,
        private readonly userRepository: IUserRepository,
        private readonly friendPayloadPump: IPump,
        private readonly friendService: IFriendService,
        private readonly profileService: IProfileService,
    ) { }

    public async handle(cmd: RecoverAccountCommand): Promise<Result<UserContract>> {
        const words = cmd.words.map((word) => word.trim().toLowerCase());

        if (words.length !== 12 || !isValidRecoveryPhrase(words)) {
            return Result.fail<UserContract>(
                new ErrorMessage('Validation', "That isn't a valid recovery phrase. Check each word for typos."),
            );
        }

        const accountKey = deriveAccountKey(words);
        const storeRecoveryKey = deriveStoreRecoveryKey(words);
        words.fill('');

        try {
            const accountPublicKey = Buffer.from(accountKey.publicKey).toString('base64');

            const challengeResult = await this.authenticationProvider.getRecoveryChallenge(accountPublicKey);
            if (!challengeResult.success) return failure(challengeResult.errorMessage);

            const challenge = challengeResult.data;
            const deviceKeys = this.nonceSigner.generateDeviceKeys();
            const signalIdentity = this.keyGenerator.generateIdentity();
            const device = currentDeviceInfo();

            const recoverResult = await this.authenticationProvider.recover({
                accountPublicKey,
                challengeId: challenge.challengeId,
                challengeSignature: signRecoveryChallenge(accountKey, Buffer.from(challenge.challenge, 'base64')),
                devicePublicKey: deviceKeys.publicKey,
                signalIdentityKey: signalIdentity.publicKey,
                deviceApproval: signDeviceApproval(
                    accountKey,
                    Buffer.from(deviceKeys.publicKey, 'base64'),
                    Buffer.from(signalIdentity.publicKey, 'base64'),
                ),
                deviceAppVersion: device.appVersion,
                deviceType: device.type,
                devicePlatform: device.platform,
            });
            if (!recoverResult.success) return failure(recoverResult.errorMessage);

            const { userId, deviceId, deviceConnectionId, storeVersion, storeCiphertext, storeRecoveryBox } = recoverResult.data;
            const dataKey = openDataKey(Buffer.from(storeRecoveryBox, 'base64'), storeRecoveryKey);
            const document = decryptStore(dataKey, userId, storeVersion, Buffer.from(storeCiphertext, 'base64'));

            const session = await this.deviceSessionService.start(
                userId,
                new Device(deviceId, deviceConnectionId, deviceKeys.privateKey, deviceKeys.publicKey),
                signalIdentity,
            );
            if (!session.success) return session;

            await this.accountStoreStateRepository.save(
                new AccountStoreState(userId, dataKey.toString('base64'), Buffer.from(storeRecoveryKey.publicKey).toString('base64'), storeVersion, hashStoreDocument(document)),
            );

            const profile = await this.profileService.refreshProfile();
            if (!profile.success) return Result.fail<UserContract>(profile.errorMessage);
            session.data.username = profile.data.name;

            const store = await this.accountStoreService.syncStore();
            if (!store.success) return Result.fail<UserContract>(store.errorMessage);

            const shown = await this.friendService.syncFriends(store.data);
            if (!shown.success) return Result.fail<UserContract>(shown.errorMessage);

            const { userTag } = await this.userRepository.get(true);
            for (const tag of [...Object.keys(store.data.friends), userTag]) {
                await this.eventRepository.appendEvent(new FriendPayloadEvent(uuid().toString(), tag, new DevicesChangedPayload(), new Date()));
            }
            this.friendPayloadPump.notify();

            return session;
        } finally {
            accountKey.secretKey.fill(0);
            storeRecoveryKey.secretKey.fill(0);
        }
    }
}

function failure(error: ErrorMessage): Result<UserContract> {
    if (error.code === TOO_MANY_REQUESTS) {
        return Result.fail<UserContract>(new ErrorMessage('TooManyRequests', 'Too many attempts. Please wait a while and try again.'));
    }
    return Result.fail<UserContract>(
        new ErrorMessage('RecoveryFailed', "We couldn't recover an account with this phrase. Check the words and try again."),
    );
}
