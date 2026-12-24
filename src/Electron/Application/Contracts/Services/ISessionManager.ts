import { Payload } from "#electron/Domain/Protocol/Payload";

export interface ISessionManager {
    encrypt(payload: Payload, connectionId: string): Promise<string>;
    decrypt(ciphertext: string, connectionId: string): Promise<string>;
    encryptBlob(bytes: Uint8Array): Promise<{ cipher: Uint8Array; key: string; iv: string }>;
    decryptBlob(cipherBytes: Uint8Array, key: string, iv: string): Promise<Uint8Array>;
    getUntrustedDevices(): Promise<string[]>;
    getIdentityKey(connectionId: string): Promise<string>;
}
