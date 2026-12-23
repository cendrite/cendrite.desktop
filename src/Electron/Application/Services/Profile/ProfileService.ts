import { v4 as uuid } from 'uuid';
import { IProfileProvider } from '#electron/Application/Contracts/Providers/IProfileProvider';
import { IDeviceRepository } from '#electron/Application/Contracts/Repositories/IDeviceRepository';
import { IFriendRepository } from '#electron/Application/Contracts/Repositories/IFriendRepository';
import { IMessageHubHandler, ServerMessage } from '#electron/Application/Contracts/Services/IMessageHubHandler';
import { ISessionManager } from '#electron/Application/Contracts/Services/ISessionManager';
import { UnreachableDeviceError } from '#electron/Application/Errors';
import { Friend } from '#electron/Domain/Aggregates/Friend';
import { ProfileKeyPayload } from '#electron/Domain/Protocol/Payload';
import { FriendContract } from '#shared/Models/FriendContract';
import { ErrorMessage } from '#shared/Result/ErrorMessage';
import { IUserRepository } from '#electron/Application/Contracts/Repositories/IUserRepository';
import { IAccountStoreService } from '#electron/Application/Services/AccountStore/AccountStoreService';
import { ProfileDocument } from '#electron/Domain/Profile/ProfileDocument';
import { decryptProfile, deriveProfileVersion } from '#electron/Infrastructure/Crypto/ProfileCodec';
import { Result } from '#shared/Result/Result';

export interface IProfileService {
    refreshProfile(): Promise<Result<ProfileDocument>>;
    shareProfileKeyWithFriend(friend: Friend): Promise<Result<void>>;
    applyProfileKeyFromFriend(senderConnectionId: string, profileKey: string): Promise<Result<void>>;
}

export class ProfileService implements IProfileService {
    constructor(
        private readonly accountStoreService: IAccountStoreService,
        private readonly profileProvider: IProfileProvider,
        private readonly userRepository: IUserRepository,
        private readonly friendRepository: IFriendRepository,
        private readonly deviceRepository: IDeviceRepository,
        private readonly sessionManager: ISessionManager,
        private readonly messageHubHandler: IMessageHubHandler,
        private readonly mainWindow: Electron.BrowserWindow,
    ) { }

    public async refreshProfile(): Promise<Result<ProfileDocument>> {
        const store = await this.accountStoreService.readStore();
        if (!store.success) return Result.fail(store.errorMessage);

        const profileKey = Buffer.from(store.data.profileKey, 'base64');
        const profile = await this.profileProvider.getProfile(deriveProfileVersion(profileKey));
        if (!profile.success) return Result.fail(profile.errorMessage);

        const document = JSON.parse(decryptProfile(profileKey, Buffer.from(profile.data.ciphertext, 'base64')).toString('utf8')) as ProfileDocument;

        const user = await this.userRepository.get(false);
        if (user.username !== document.name) {
            user.username = document.name;
            await this.userRepository.update(user);
        }

        return Result.success(document);
    }

    public async shareProfileKeyWithFriend(friend: Friend): Promise<Result<void>> {
        const store = await this.accountStoreService.readStore();
        if (!store.success) return Result.fail(store.errorMessage);

        const device = await this.deviceRepository.get();
        if (!device) return Result.fail(new ErrorMessage(null, 'This device is not set up'));

        const payload = new ProfileKeyPayload(store.data.profileKey);
        const messages: ServerMessage[] = [];

        for (const { connectionId } of friend.connectionIds) {
            const cipher = await this.encryptOrSkip(payload, connectionId);
            if (cipher !== null) messages.push(new ServerMessage(uuid().toString(), device.connectionId, connectionId, cipher));
        }

        if (messages.length > 0) await this.messageHubHandler.sendMessage(messages);

        return Result.success();
    }

    public async applyProfileKeyFromFriend(senderConnectionId: string, profileKey: string): Promise<Result<void>> {
        const friends = await this.friendRepository.getAll();
        const friend = friends.find((f) => f.connectionIds.some((c) => c.connectionId === senderConnectionId));
        if (!friend) return Result.fail(new ErrorMessage(null, 'The profile key came from someone who is not a friend'));

        const key = Buffer.from(profileKey, 'base64');
        const profile = await this.profileProvider.getProfile(deriveProfileVersion(key));
        if (!profile.success) return Result.fail(profile.errorMessage);

        const document = JSON.parse(decryptProfile(key, Buffer.from(profile.data.ciphertext, 'base64')).toString('utf8')) as ProfileDocument;

        friend.profileKey = profileKey;
        friend.username = document.name;
        await this.friendRepository.update(friend);

        this.mainWindow.webContents.send('eventMessage', {
            kind: 'friendUpdated',
            friend: new FriendContract(friend.id, friend.username, friend.avatarKey, friend.connectionIds.map((c) => c.connectionId)),
        });

        return Result.success();
    }

    private async encryptOrSkip(payload: ProfileKeyPayload, connectionId: string): Promise<string | null> {
        try {
            return await this.sessionManager.encrypt(payload, connectionId);
        } catch (error) {
            if (error instanceof UnreachableDeviceError) return null;
            throw error;
        }
    }
}
