import { Result } from "#shared/Result/Result";

export class ProfileResponse {
    ciphertext: string;
    avatar: string | null;
    etag: string | null;
    notModified: boolean;

    constructor(ciphertext: string, avatar: string | null, etag: string | null, notModified: boolean) {
        this.ciphertext = ciphertext;
        this.avatar = avatar;
        this.etag = etag;
        this.notModified = notModified;
    }
}

export interface SaveProfileRequest {
    version: string;
    ciphertext: string;
    avatar: string | null;
}

export interface IProfileProvider {
    getProfile(version: string, etag: string | null): Promise<Result<ProfileResponse>>;
    saveProfile(req: SaveProfileRequest): Promise<Result>;
}
