export interface IAvatarRepository {
    save(tag: string, bytes: Buffer): Promise<string>;
    save(tag: string, bytes: Buffer | null): Promise<string | null>;
    getByKey(key: string): Promise<Buffer | null>;
    deleteExcept(tags: string[]): Promise<void>;
    deleteAll(): Promise<void>;
}
