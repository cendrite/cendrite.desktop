import { DeliveryStatus } from '#shared/Enums/DeliveryStatus';
import { validate as isUuid } from 'uuid';
import { isArrayOf, isMemberRef, isNullableString, isNumber, isObject, isString, Json, parseObject } from './LedgerOperationParser.js';
import {
    DeliveryStatusPayload,
    DevicesChangedPayload,
    ProfileChangedPayload,
    DirectMessagePayload,
    FriendAcceptPayload,
    FriendCancelPayload,
    FriendDeclinePayload,
    FriendRemovePayload,
    FriendRequestPayload,
    StoreChangedPayload,
    GroupMessagePayload,
    GroupStrapPayload,
    GroupUpdatedPayload,
    MediaPointer,
    Payload,
    PayloadType,
} from './Payload.js';

const DIRECT_CHAT_ID = /^[0-9a-f]{64}$/;
const PROFILE_KEY_BYTES = 32;

export function parsePayload(json: string): Payload | null {
    const value = parseObject(json);
    if (!value) return null;

    switch (value.type) {
        case PayloadType.DirectMessage:
            return parseDirectMessage(value);
        case PayloadType.GroupMessage:
            return parseGroupMessage(value);
        case PayloadType.DeliveryStatus:
            return parseDeliveryStatus(value);
        case PayloadType.GroupUpdated:
            return parseGroupUpdated(value);
        case PayloadType.GroupStrap:
            return parseGroupStrap(value);
        case PayloadType.FriendRequest:
            return parseFriendRequest(value);
        case PayloadType.FriendAccept:
            return parseFriendAccept(value);
        case PayloadType.FriendCancel:
            return new FriendCancelPayload();
        case PayloadType.FriendRemove:
            return new FriendRemovePayload();
        case PayloadType.StoreChanged:
            return new StoreChangedPayload();
        case PayloadType.FriendDecline:
            return new FriendDeclinePayload();
        case PayloadType.DevicesChanged:
            return new DevicesChangedPayload();
        case PayloadType.ProfileChanged:
            return new ProfileChangedPayload();
        default:
            return null;
    }
}

function parseDirectMessage(value: Json): DirectMessagePayload | null {
    const { messageId, chatId, userTags, text, media, messageToken, timestamp } = value;
    if (
        typeof messageId !== 'string' ||
        typeof chatId !== 'string' ||
        !DIRECT_CHAT_ID.test(chatId) ||
        !isArrayOf(userTags, isString) ||
        typeof text !== 'string' ||
        !isArrayOf(media, isMediaPointer) ||
        typeof messageToken !== 'string' ||
        !isTimestamp(timestamp)
    ) {
        return null;
    }

    return new DirectMessagePayload(messageId, chatId, userTags, text, media, messageToken, new Date(timestamp));
}

function parseGroupMessage(value: Json): GroupMessagePayload | null {
    const { messageId, chatId, text, media, messageToken, timestamp } = value;
    if (
        typeof messageId !== 'string' ||
        typeof chatId !== 'string' ||
        !isUuid(chatId) ||
        typeof text !== 'string' ||
        !isArrayOf(media, isMediaPointer) ||
        typeof messageToken !== 'string' ||
        !isTimestamp(timestamp)
    ) {
        return null;
    }

    return new GroupMessagePayload(messageId, chatId, text, media, messageToken, new Date(timestamp));
}

function parseDeliveryStatus(value: Json): DeliveryStatusPayload | null {
    const { chatId, messageIds, deliveryStatus } = value;
    if (typeof chatId !== 'string' || !isArrayOf(messageIds, isString) || !isDeliveryStatus(deliveryStatus)) return null;

    return new DeliveryStatusPayload(chatId, messageIds, deliveryStatus);
}

function parseGroupUpdated(value: Json): GroupUpdatedPayload | null {
    const { groupId, groupName, version, epochNumber, headHash } = value;
    if (
        typeof groupId !== 'string' ||
        !isUuid(groupId) ||
        !isNullableString(groupName) ||
        !isNumber(version) ||
        !isNumber(epochNumber) ||
        typeof headHash !== 'string'
    ) {
        return null;
    }

    return new GroupUpdatedPayload(groupId, groupName ?? null, version, epochNumber, headHash);
}

function parseGroupStrap(value: Json): GroupStrapPayload | null {
    const { groupId, groupName, version, headHash, epochKeys, inviteKeyPrivate, members } = value;
    if (
        typeof groupId !== 'string' ||
        !isUuid(groupId) ||
        !isNullableString(groupName) ||
        !isNumber(version) ||
        typeof headHash !== 'string' ||
        !isArrayOf(epochKeys, isString) ||
        typeof inviteKeyPrivate !== 'string' ||
        !isArrayOf(members, isMemberRef)
    ) {
        return null;
    }

    return new GroupStrapPayload(groupId, groupName ?? null, version, headHash, epochKeys, inviteKeyPrivate, members);
}

function parseFriendRequest(value: Json): FriendRequestPayload | null {
    const { profileKey } = value;
    if (!isProfileKey(profileKey)) return null;

    return new FriendRequestPayload(profileKey);
}

function parseFriendAccept(value: Json): FriendAcceptPayload | null {
    const { profileKey } = value;
    if (!isProfileKey(profileKey)) return null;

    return new FriendAcceptPayload(profileKey);
}

function isProfileKey(value: unknown): value is string {
    return typeof value === 'string' && Buffer.from(value, 'base64').length === PROFILE_KEY_BYTES;
}

function isMediaPointer(value: unknown): value is MediaPointer {
    return (
        isObject(value) &&
        typeof value.id === 'string' &&
        typeof value.type === 'string' &&
        typeof value.iv === 'string' &&
        typeof value.key === 'string'
    );
}

function isDeliveryStatus(value: unknown): value is DeliveryStatus {
    return typeof value === 'number' && value in DeliveryStatus;
}

function isTimestamp(value: unknown): value is string {
    return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}
