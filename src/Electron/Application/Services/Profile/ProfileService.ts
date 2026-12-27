import { IProfileProvider } from '#electron/Application/Contracts/Providers/IProfileProvider';
import { IAvatarRepository } from '#electron/Application/Contracts/Repositories/IAvatarRepository';
import { IUserRepository } from '#electron/Application/Contracts/Repositories/IUserRepository';
import { IAccountStoreService } from '#electron/Application/Services/AccountStore/AccountStoreService';
import { User } from '#electron/Domain/Aggregates/User';
import { Avatar } from '#electron/Domain/Entities/Avatar';
import { Profile } from '#electron/Domain/Profile/Profile';
import { ProfileDocument } from '#electron/Domain/Profile/ProfileDocument';
import { decryptAvatar, decryptProfile, deriveProfileVersion, encryptAvatar, encryptProfile } from '#electron/Infrastructure/Crypto/ProfileCodec';
import { Result } from '#shared/Result/Result';

export interface IProfileService {
    refreshProfile(): Promise<Result<User>>;
    readProfile(profileKey: string): Promise<Result<Profile>>;
    saveAvatar(avatar: Buffer): Promise<Result<string>>;
    removeAvatar(): Promise<Result>;
}

export class ProfileService implements IProfileService {
    constructor(
        private readonly accountStoreService: IAccountStoreService,
        private readonly profileProvider: IProfileProvider,
        private readonly userRepository: IUserRepository,
        private readonly avatarRepository: IAvatarRepository,
    ) { }

    public async refreshProfile(): Promise<Result<User>> {
        const store = await this.accountStoreService.syncStore();
        if (!store.success) return Result.fail(store.errorMessage);

        const profile = await this.readProfile(store.data.profileKey);
        if (!profile.success) return Result.fail(profile.errorMessage);

        const user = await this.userRepository.get(false);
        const avatarKey = await this.avatarRepository.save(Avatar.ownTag, profile.data.avatar);
        if (user.username !== profile.data.name || user.avatarKey !== avatarKey) {
            user.username = profile.data.name;
            user.avatarKey = avatarKey;
            await this.userRepository.update(user);
        }

        return Result.success(user);
    }

    public async readProfile(profileKey: string): Promise<Result<Profile>> {
        const key = Buffer.from(profileKey, 'base64');
        const profile = await this.profileProvider.getProfile(deriveProfileVersion(key));
        if (!profile.success) return Result.fail(profile.errorMessage);

        const document = JSON.parse(decryptProfile(key, Buffer.from(profile.data.ciphertext, 'base64')).toString('utf8')) as ProfileDocument;
        const avatar = profile.data.avatar ? decryptAvatar(key, Buffer.from(profile.data.avatar, 'base64')) : null;

        return Result.success(new Profile(document.name, avatar));
    }

    public async saveAvatar(avatar: Buffer): Promise<Result<string>> {
        const written = await this.writeProfile(avatar);
        if (!written.success) return Result.fail(written.errorMessage);

        const user = await this.userRepository.get(false);
        const avatarKey = await this.avatarRepository.save(Avatar.ownTag, avatar);
        user.avatarKey = avatarKey;
        await this.userRepository.update(user);

        return Result.success(avatarKey);
    }

    public async removeAvatar(): Promise<Result> {
        const written = await this.writeProfile(null);
        if (!written.success) return written;

        const user = await this.userRepository.get(false);
        user.avatarKey = await this.avatarRepository.save(Avatar.ownTag, null);
        await this.userRepository.update(user);

        return Result.success();
    }

    private async writeProfile(avatar: Buffer | null): Promise<Result> {
        const store = await this.accountStoreService.syncStore();
        if (!store.success) return Result.fail(store.errorMessage);

        const { username } = await this.userRepository.get(false);
        const key = Buffer.from(store.data.profileKey, 'base64');

        return this.profileProvider.saveProfile({
            version: deriveProfileVersion(key),
            ciphertext: encryptProfile(key, Buffer.from(JSON.stringify(new ProfileDocument(username)))).toString('base64'),
            avatar: avatar ? encryptAvatar(key, avatar).toString('base64') : null,
        });
    }
}
