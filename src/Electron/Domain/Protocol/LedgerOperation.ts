import { ChatPrivileges } from '#shared/Enums/ChatPrivileges';
import { LedgerOperationType } from '../Enums/LedgerOperationType.js';

export class GroupMemberRef {
    constructor(
        public readonly userTag: string,
        public readonly displayName: string,
        public readonly privilege: ChatPrivileges,
        public readonly avatarKey: string | null,
        public readonly writeKeys: string[],
        public readonly inviteKeys: string[],
        public readonly connectionIds: string[],
    ) { }
}

export abstract class LedgerOperationBase {
    abstract readonly type: LedgerOperationType;

    constructor(
        public readonly authorTag: string,
        public readonly at: number = Date.now(),
    ) { }
}

export class GroupCreatedOperation extends LedgerOperationBase {
    readonly type = LedgerOperationType.GroupCreated;

    constructor(
        authorTag: string,
        public readonly name: string | null,
        public readonly members: GroupMemberRef[],
        at?: number,
    ) {
        super(authorTag, at);
    }
}

export class MemberAddedOperation extends LedgerOperationBase {
    readonly type = LedgerOperationType.MemberAdded;

    constructor(
        authorTag: string,
        public readonly member: GroupMemberRef,
        at?: number,
    ) {
        super(authorTag, at);
    }
}

export class MemberRemovedOperation extends LedgerOperationBase {
    readonly type = LedgerOperationType.MemberRemoved;

    constructor(
        authorTag: string,
        public readonly userTag: string,
        at?: number,
    ) {
        super(authorTag, at);
    }
}

export class PrivilegeChangedOperation extends LedgerOperationBase {
    readonly type = LedgerOperationType.PrivilegeChanged;

    constructor(
        authorTag: string,
        public readonly userTag: string,
        public readonly privilege: ChatPrivileges,
        at?: number,
    ) {
        super(authorTag, at);
    }
}

export class SettingsChangedOperation extends LedgerOperationBase {
    readonly type = LedgerOperationType.SettingsChanged;

    constructor(
        authorTag: string,
        public readonly name: string | null,
        public readonly messageTtl: number | null,
        at?: number,
    ) {
        super(authorTag, at);
    }
}

export class DeviceListPublishedOperation extends LedgerOperationBase {
    readonly type = LedgerOperationType.DeviceListPublished;

    constructor(
        authorTag: string,
        public readonly userTag: string,
        public readonly connectionIds: string[],
        at?: number,
    ) {
        super(authorTag, at);
    }
}

export class WriteKeyRegisteredOperation extends LedgerOperationBase {
    readonly type = LedgerOperationType.WriteKeyRegistered;

    constructor(
        authorTag: string,
        public readonly inviteKeyPublic: string,
        public readonly writeKeyPublic: string,
        at?: number,
    ) {
        super(authorTag, at);
    }
}

export class DeviceLeftOperation extends LedgerOperationBase {
    readonly type = LedgerOperationType.DeviceLeft;

    constructor(
        authorTag: string,
        public readonly writeKeyPublic: string,
        public readonly connectionId: string,
        at?: number,
    ) {
        super(authorTag, at);
    }
}

export class MemberLeftOperation extends LedgerOperationBase {
    readonly type = LedgerOperationType.MemberLeft;

    constructor(
        authorTag: string,
        public readonly writeKeyPublic: string,
        at?: number,
    ) {
        super(authorTag, at);
    }
}

export class GroupClosedOperation extends LedgerOperationBase {
    readonly type = LedgerOperationType.GroupClosed;

    constructor(authorTag: string, at?: number) {
        super(authorTag, at);
    }
}

export class GroupPictureChangedOperation extends LedgerOperationBase {
    readonly type = LedgerOperationType.GroupPictureChanged;

    constructor(
        authorTag: string,
        public readonly picture: string | null,
        at?: number,
    ) {
        super(authorTag, at);
    }
}

export type LedgerOperation =
    | GroupCreatedOperation
    | MemberAddedOperation
    | MemberRemovedOperation
    | PrivilegeChangedOperation
    | SettingsChangedOperation
    | DeviceListPublishedOperation
    | WriteKeyRegisteredOperation
    | DeviceLeftOperation
    | MemberLeftOperation
    | GroupClosedOperation
    | GroupPictureChangedOperation;

/**
 * The operation is kept as the exact bytes that were signed, so a receiver verifies what it decrypted
 * rather than a re-serialisation of it.
 */
export class SignedLedgerOperation {
    constructor(
        public readonly operation: string,
        public readonly identityKey: string,
        public readonly signature: string,
        public readonly connectionId: string,
    ) { }
}
