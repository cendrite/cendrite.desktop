export class AccountStoreState {
    id: string;
    dataKey: string;
    recoveryPublicKey: string;
    version: number;
    documentHash: string | null;

    constructor(id: string, dataKey: string, recoveryPublicKey: string, version: number, documentHash: string | null) {
        this.id = id;
        this.dataKey = dataKey;
        this.recoveryPublicKey = recoveryPublicKey;
        this.version = version;
        this.documentHash = documentHash;
    }
}
