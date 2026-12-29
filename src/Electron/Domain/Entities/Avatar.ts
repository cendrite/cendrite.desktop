export class Avatar {
    profileVersion: string;
    key: string;
    bytes: Buffer;

    constructor(profileVersion: string, key: string, bytes: Buffer) {
        this.profileVersion = profileVersion;
        this.key = key;
        this.bytes = bytes;
    }
}
