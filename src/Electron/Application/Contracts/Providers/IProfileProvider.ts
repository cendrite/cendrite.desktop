import { Result } from "#shared/Result/Result";

export interface ProfileResponse {
    ciphertext: string;
    avatar: string | null;
}

export interface IProfileProvider {
    getProfile(version: string): Promise<Result<ProfileResponse>>;
}
