import { AccountStoreDocument } from './AccountStoreDocument.js';

export abstract class AccountStoreOperation {
    abstract apply(document: AccountStoreDocument): void;
}

export class AddFriendOperation extends AccountStoreOperation {
    constructor(
        public readonly tag: string,
        public readonly profileKey: string,
        public readonly at: number = Date.now(),
    ) {
        super();
    }

    apply(document: AccountStoreDocument): void {
        if (document.blocked[this.tag]) return;

        document.friends[this.tag] = { addedAt: this.at, profileKey: this.profileKey };
        delete document.outgoingRequests[this.tag];
        delete document.incomingRequests[this.tag];
        delete document.ignoredRequests[this.tag];
    }
}

export class RemoveFriendOperation extends AccountStoreOperation {
    constructor(public readonly tag: string) {
        super();
    }

    apply(document: AccountStoreDocument): void {
        delete document.friends[this.tag];
    }
}

export class BlockOperation extends AccountStoreOperation {
    constructor(
        public readonly tag: string,
        public readonly at: number = Date.now(),
    ) {
        super();
    }

    apply(document: AccountStoreDocument): void {
        document.blocked[this.tag] = { blockedAt: this.at };
        delete document.friends[this.tag];
        delete document.outgoingRequests[this.tag];
        delete document.incomingRequests[this.tag];
        delete document.ignoredRequests[this.tag];
    }
}

export class AddOutgoingRequestOperation extends AccountStoreOperation {
    constructor(
        public readonly tag: string,
        public readonly at: number = Date.now(),
    ) {
        super();
    }

    apply(document: AccountStoreDocument): void {
        if (document.friends[this.tag] || document.blocked[this.tag]) return;

        document.outgoingRequests[this.tag] = { sentAt: this.at };
    }
}

export class AddIncomingRequestOperation extends AccountStoreOperation {
    constructor(
        public readonly tag: string,
        public readonly profileKey: string,
        public readonly at: number = Date.now(),
    ) {
        super();
    }

    apply(document: AccountStoreDocument): void {
        if (document.friends[this.tag] || document.blocked[this.tag] || document.ignoredRequests[this.tag]) return;

        document.incomingRequests[this.tag] = { receivedAt: this.at, profileKey: this.profileKey };
    }
}

export class IgnoreRequestOperation extends AccountStoreOperation {
    constructor(
        public readonly tag: string,
        public readonly at: number = Date.now(),
    ) {
        super();
    }

    apply(document: AccountStoreDocument): void {
        delete document.incomingRequests[this.tag];
        document.ignoredRequests[this.tag] = { ignoredAt: this.at };
    }
}

export class CancelOutgoingRequestOperation extends AccountStoreOperation {
    constructor(public readonly tag: string) {
        super();
    }

    apply(document: AccountStoreDocument): void {
        delete document.outgoingRequests[this.tag];
    }
}

export class RemoveIncomingRequestOperation extends AccountStoreOperation {
    constructor(public readonly tag: string) {
        super();
    }

    apply(document: AccountStoreDocument): void {
        delete document.incomingRequests[this.tag];
    }
}

export class UnblockOperation extends AccountStoreOperation {
    constructor(public readonly tag: string) {
        super();
    }

    apply(document: AccountStoreDocument): void {
        delete document.blocked[this.tag];
    }
}
