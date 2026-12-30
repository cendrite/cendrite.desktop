export class ProfileCache {
    version: string;
    name: string;
    avatar: Buffer | null;
    avatarKey: string | null;
    etag: string | null;
    fetchedAt: Date;

    constructor(version: string, name: string, avatar: Buffer | null, avatarKey: string | null, etag: string | null, fetchedAt: Date) {
        this.version = version;
        this.name = name;
        this.avatar = avatar;
        this.avatarKey = avatarKey;
        this.etag = etag;
        this.fetchedAt = fetchedAt;
    }
}
