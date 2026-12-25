import { IProfileProvider } from '#electron/Application/Contracts/Providers/IProfileProvider';
import { IUserRepository } from '#electron/Application/Contracts/Repositories/IUserRepository';
import { IAccountStoreService } from '#electron/Application/Services/AccountStore/AccountStoreService';
import { ProfileDocument } from '#electron/Domain/Profile/ProfileDocument';
import { decryptProfile, deriveProfileVersion } from '#electron/Infrastructure/Crypto/ProfileCodec';
import { Result } from '#shared/Result/Result';

export interface IProfileService {
    refreshProfile(): Promise<Result<ProfileDocument>>;
    readProfile(profileKey: string): Promise<Result<ProfileDocument>>;
}

export class ProfileService implements IProfileService {
    constructor(
        private readonly accountStoreService: IAccountStoreService,
        private readonly profileProvider: IProfileProvider,
        private readonly userRepository: IUserRepository,
    ) { }

    public async refreshProfile(): Promise<Result<ProfileDocument>> {
        const store = await this.accountStoreService.syncStore();
        if (!store.success) return Result.fail(store.errorMessage);

        const profile = await this.readProfile(store.data.profileKey);
        if (!profile.success) return profile;

        const document = profile.data;

        const user = await this.userRepository.get(false);
        if (user.username !== document.name) {
            user.username = document.name;
            await this.userRepository.update(user);
        }

        return Result.success(document);
    }

    public async readProfile(profileKey: string): Promise<Result<ProfileDocument>> {
        const key = Buffer.from(profileKey, 'base64');
        const profile = await this.profileProvider.getProfile(deriveProfileVersion(key));
        if (!profile.success) return Result.fail(profile.errorMessage);

        return Result.success(JSON.parse(decryptProfile(key, Buffer.from(profile.data.ciphertext, 'base64')).toString('utf8')) as ProfileDocument);
    }
}
