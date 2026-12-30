import { IProfileProvider } from '#electron/Application/Contracts/Providers/IProfileProvider';
import { IProfileCacheRepository } from '#electron/Application/Contracts/Repositories/IProfileCacheRepository';
import { IUserRepository } from '#electron/Application/Contracts/Repositories/IUserRepository';
import { IAccountStoreService } from '#electron/Application/Services/AccountStore/AccountStoreService';
import { User } from '#electron/Domain/Aggregates/User';
import { ProfileCache } from '#electron/Domain/Entities/ProfileCache';
import { ProfileDocument } from '#electron/Domain/Profile/ProfileDocument';
import { decryptAvatar, decryptProfile, deriveProfileVersion, encryptAvatar, encryptProfile } from '#electron/Infrastructure/Crypto/ProfileCodec';
import { Result } from '#shared/Result/Result';

export interface IProfileService {
    refreshProfile(): Promise<Result<User>>;
    readProfile(profileKey: string): Promise<Result<ProfileCache>>;
    saveAvatar(avatar: Buffer): Promise<Result<string>>;
    removeAvatar(): Promise<Result>;
}

export class ProfileService implements IProfileService {
    constructor(
        private readonly accountStoreService: IAccountStoreService,
        private readonly profileProvider: IProfileProvider,
        private readonly userRepository: IUserRepository,
        private readonly profileCacheRepository: IProfileCacheRepository,
    ) { }

    public async refreshProfile(): Promise<Result<User>> {
        const store = await this.accountStoreService.syncStore();
        if (!store.success) return Result.fail(store.errorMessage);

        const profile = await this.readProfile(store.data.profileKey);
        if (!profile.success) return Result.fail(profile.errorMessage);

        const user = await this.userRepository.get(false);
        if (user.username !== profile.data.name || user.avatarKey !== profile.data.avatarKey || user.profileKey !== store.data.profileKey) {
            user.username = profile.data.name;
            user.avatarKey = profile.data.avatarKey;
            user.profileKey = store.data.profileKey;
            await this.userRepository.update(user);
        }

        return Result.success(user);
    }

    public async readProfile(profileKey: string): Promise<Result<ProfileCache>> {
        const key = Buffer.from(profileKey, 'base64');
        const version = deriveProfileVersion(key);
        const cached = await this.profileCacheRepository.get(version);
        const profile = await this.profileProvider.getProfile(version, cached?.etag ?? null);
        if (!profile.success) return Result.fail(profile.errorMessage);

        if (cached && profile.data.notModified) {
            await this.profileCacheRepository.touch(version);
            return Result.success(cached);
        }

        const document = JSON.parse(decryptProfile(key, Buffer.from(profile.data.ciphertext, 'base64')).toString('utf8')) as ProfileDocument;
        const avatar = profile.data.avatar ? decryptAvatar(key, Buffer.from(profile.data.avatar, 'base64')) : null;

        return Result.success(await this.profileCacheRepository.save(version, document.name, avatar, profile.data.etag));
    }

    public async saveAvatar(avatar: Buffer): Promise<Result<string>> {
        const written = await this.writeProfile(avatar);
        if (!written.success) return Result.fail(written.errorMessage);

        const user = await this.userRepository.get(false);
        const profile = await this.profileCacheRepository.save(written.data, user.username, avatar, null);
        user.avatarKey = profile.avatarKey;
        await this.userRepository.update(user);

        return Result.success(profile.avatarKey!);
    }

    public async removeAvatar(): Promise<Result> {
        const written = await this.writeProfile(null);
        if (!written.success) return Result.fail(written.errorMessage);

        const user = await this.userRepository.get(false);
        await this.profileCacheRepository.save(written.data, user.username, null, null);
        user.avatarKey = null;
        await this.userRepository.update(user);

        return Result.success();
    }

    private async writeProfile(avatar: Buffer | null): Promise<Result<string>> {
        const store = await this.accountStoreService.syncStore();
        if (!store.success) return Result.fail(store.errorMessage);

        const { username } = await this.userRepository.get(false);
        const key = Buffer.from(store.data.profileKey, 'base64');
        const version = deriveProfileVersion(key);

        const saved = await this.profileProvider.saveProfile({
            version,
            ciphertext: encryptProfile(key, Buffer.from(JSON.stringify(new ProfileDocument(username)))).toString('base64'),
            avatar: avatar ? encryptAvatar(key, avatar).toString('base64') : null,
        });
        if (!saved.success) return Result.fail(saved.errorMessage);

        return Result.success(version);
    }
}
