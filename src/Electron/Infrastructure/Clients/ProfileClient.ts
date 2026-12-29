import { Result } from '#shared/Result/Result';
import { IProfileProvider, ProfileResponse, SaveProfileRequest } from '#electron/Application/Contracts/Providers/IProfileProvider';
import { ApiClient } from './Base/ApiClient.js';

export class ProfileClient implements IProfileProvider {
    private readonly client: ApiClient;
    private readonly saveClient: ApiClient;

    constructor(profileApiClient: ApiClient, profileSaveApiClient: ApiClient) {
        this.client = profileApiClient;
        this.saveClient = profileSaveApiClient;
    }

    public async getProfile(version: string): Promise<Result<ProfileResponse>> {
        return this.client.handleConduit<ProfileResponse>({
            method: 'GET',
            url: version,
        });
    }

    public async saveProfile(req: SaveProfileRequest): Promise<Result> {
        return this.saveClient.handleConduit<void>({
            method: 'POST',
            data: req,
        }, true);
    }
}
