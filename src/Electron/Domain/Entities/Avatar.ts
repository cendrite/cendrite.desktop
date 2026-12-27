export class Avatar {
    static readonly ownTag = 'own';

    tag: string;
    key: string;
    bytes: Buffer;

    constructor(tag: string, key: string, bytes: Buffer) {
        this.tag = tag;
        this.key = key;
        this.bytes = bytes;
    }
}
