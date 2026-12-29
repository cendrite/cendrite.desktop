export interface IAvatarRepository {
    save(profileVersion: string, bytes: Buffer): Promise<string>;
    save(profileVersion: string, bytes: Buffer | null): Promise<string | null>;
    getByKey(key: string): Promise<Buffer | null>;
    deleteExcept(profileVersions: string[]): Promise<void>;
    deleteAll(): Promise<void>;
}
