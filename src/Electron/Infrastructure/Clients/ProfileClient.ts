import { Result } from '#shared/Result/Result';
import { IProfileProvider, ProfileResponse, SaveProfileRequest } from '#electron/Application/Contracts/Providers/IProfileProvider';
import { ApiClient } from './Base/ApiClient.js';

interface ProfileBody {
    ciphertext: string;
    avatar: string | null;
}

export class ProfileClient implements IProfileProvider {
    private readonly client: ApiClient;
    private readonly saveClient: ApiClient;

    constructor(profileApiClient: ApiClient, profileSaveApiClient: ApiClient) {
        this.client = profileApiClient;
        this.saveClient = profileSaveApiClient;
    }

    public async getProfile(version: string, etag: string | null): Promise<Result<ProfileResponse>> {
        const response = await this.client.requestConduit<ProfileBody>({
            method: 'GET',
            url: version,
            headers: etag ? { 'If-None-Match': `"${etag}"` } : {},
            validateStatus: (status) => (status >= 200 && status < 300) || status === 304,
        });
        if (!response.success) return Result.fail(response.errorMessage);
        if (response.data.status === 304) return Result.success(new ProfileResponse('', null, etag, true));

        const header = response.data.headers['etag'] as string | undefined;
        return Result.success(new ProfileResponse(response.data.data.ciphertext, response.data.data.avatar, header?.replaceAll('"', '') ?? null, false));
    }

    public async saveProfile(req: SaveProfileRequest): Promise<Result> {
        return this.saveClient.handleConduit<void>({
            method: 'POST',
            data: req,
        }, true);
    }
}
