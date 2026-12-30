import { ProfileCache } from '#electron/Domain/Entities/ProfileCache';

export interface IProfileCacheRepository {
    save(version: string, name: string, avatar: Buffer | null, etag: string | null): Promise<ProfileCache>;
    get(version: string): Promise<ProfileCache | null>;
    getMany(versions: string[]): Promise<ProfileCache[]>;
    getByKey(avatarKey: string): Promise<Buffer | null>;
    touch(version: string): Promise<void>;
    deleteExcept(versions: string[]): Promise<void>;
    deleteAll(): Promise<void>;
}
