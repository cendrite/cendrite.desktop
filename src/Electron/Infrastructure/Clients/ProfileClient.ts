import { Result } from '#shared/Result/Result';
import { IProfileProvider, ProfileResponse } from '#electron/Application/Contracts/Providers/IProfileProvider';
import { ApiClient } from './Base/ApiClient.js';

export class ProfileClient implements IProfileProvider {
    private readonly client: ApiClient;

    constructor(profileApiClient: ApiClient) {
        this.client = profileApiClient;
    }

    public async getProfile(version: string): Promise<Result<ProfileResponse>> {
        return this.client.handleConduit<ProfileResponse>({
            method: 'GET',
            url: version,
        });
    }
}
