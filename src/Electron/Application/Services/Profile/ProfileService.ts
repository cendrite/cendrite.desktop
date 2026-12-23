import { IProfileProvider } from '#electron/Application/Contracts/Providers/IProfileProvider';
import { IUserRepository } from '#electron/Application/Contracts/Repositories/IUserRepository';
import { IAccountStoreService } from '#electron/Application/Services/AccountStore/AccountStoreService';
import { ProfileDocument } from '#electron/Domain/Profile/ProfileDocument';
import { decryptProfile, deriveProfileVersion } from '#electron/Infrastructure/Crypto/ProfileCodec';
import { Result } from '#shared/Result/Result';

export interface IProfileService {
    updateOwnNameFromProfile(): Promise<Result<string>>;
}

export class ProfileService implements IProfileService {
    constructor(
        private readonly accountStoreService: IAccountStoreService,
        private readonly profileProvider: IProfileProvider,
        private readonly userRepository: IUserRepository,
    ) { }

    public async updateOwnNameFromProfile(): Promise<Result<string>> {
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

        return Result.success(document.name);
    }
}
