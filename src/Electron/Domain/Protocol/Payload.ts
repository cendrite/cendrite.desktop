import { DeliveryStatus } from '#shared/Enums/DeliveryStatus';
import { GroupMemberRef } from './LedgerOperation.js';

export enum PayloadType {
    DirectMessage = 0,
    DeliveryStatus = 1,
    GroupUpdated = 2,
    GroupStrap = 3,
    GroupMessage = 4,
    FriendRequest = 5,
    FriendAccept = 6,
    FriendCancel = 7,
    FriendRemove = 8,
    StoreChanged = 9,
    FriendDecline = 10,
    DevicesChanged = 11,
    ProfileChanged = 12,
}

export abstract class Payload {
    abstract readonly type: PayloadType;
}

export abstract class MessagePayload extends Payload {
    constructor(
        public readonly messageId: string,
        public readonly chatId: string,
        public readonly text: string,
        public readonly media: MediaPointer[],
        public readonly messageToken: string,
        public readonly timestamp: Date,
    ) {
        super();
    }
}

export class DirectMessagePayload extends MessagePayload {
    type = PayloadType.DirectMessage;
    constructor(
        messageId: string,
        chatId: string,
        public readonly userTags: string[],
        text: string,
        media: MediaPointer[],
        messageToken: string,
        timestamp: Date,
    ) {
        super(messageId, chatId, text, media, messageToken, timestamp);
    }
}

export class GroupMessagePayload extends MessagePayload {
    type = PayloadType.GroupMessage;
}

export class DeliveryStatusPayload extends Payload {
    type = PayloadType.DeliveryStatus;
    constructor(
        public readonly chatId: string,
        public readonly messageIds: string[],
        public readonly deliveryStatus: DeliveryStatus,
    ) {
        super();
    }
}

export class GroupUpdatedPayload extends Payload {
    type = PayloadType.GroupUpdated;
    constructor(
        public readonly groupId: string,
        public readonly groupName: string | null,
        public readonly version: number,
        public readonly epochNumber: number,
        public readonly headHash: string,
    ) {
        super();
    }
}

export class GroupStrapPayload extends Payload {
    type = PayloadType.GroupStrap;
    constructor(
        public readonly groupId: string,
        public readonly groupName: string | null,
        public readonly version: number,
        public readonly headHash: string,
        public readonly epochKeys: string[],
        public readonly inviteKeyPrivate: string,
        public readonly members: GroupMemberRef[],
    ) {
        super();
    }
}

export class FriendRequestPayload extends Payload {
    type = PayloadType.FriendRequest;
    constructor(public readonly profileKey: string) {
        super();
    }
}

export class FriendAcceptPayload extends Payload {
    type = PayloadType.FriendAccept;
    constructor(public readonly profileKey: string) {
        super();
    }
}

export class FriendCancelPayload extends Payload {
    type = PayloadType.FriendCancel;
}

export class FriendRemovePayload extends Payload {
    type = PayloadType.FriendRemove;
}

export class StoreChangedPayload extends Payload {
    type = PayloadType.StoreChanged;
}

export class FriendDeclinePayload extends Payload {
    type = PayloadType.FriendDecline;
}

export class DevicesChangedPayload extends Payload {
    type = PayloadType.DevicesChanged;
}

export class ProfileChangedPayload extends Payload {
    type = PayloadType.ProfileChanged;
}

export class MediaPointer {
    constructor(
        public readonly id: string,
        public readonly type: string,
        public readonly iv: string,
        public readonly key: string,
    ) { }
}
