
export interface FriendRequestEvent {
    tag: string;
    username: string;
    displayName: string | null;
    avatarKey: string | null;
}

export interface FriendRequestAcceptedEvent {
    tag: string;
    username: string;
    displayName: string | null;
    avatarKey: string | null;
    connectionIds: string[];
}

export interface FriendDeletedEvent {
    tag: string;
}

export interface DeviceLinkRequestedEvent {
    pendingLinkId: string;
    devicePlatform: string;
}

export interface DeviceAddedEvent {
    deviceId: string;
    devicePlatform: string;
}

export interface AccountKeyRotatedEvent {
    deviceId: string;
    deviceName: string;
}

export interface ClientDeletedEvent {
    connectionId: string;
}
