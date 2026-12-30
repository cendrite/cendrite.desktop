import { ChatPrivileges } from '#shared/Enums/ChatPrivileges';
import { LedgerOperationType } from '../Enums/LedgerOperationType.js';
import { GroupMemberRef, LedgerOperation, SignedLedgerOperation } from './LedgerOperation.js';

const PROFILE_KEY_BYTES = 32;

export type Json = Record<string, unknown>;

export function parseSignedLedgerOperation(json: string): SignedLedgerOperation | null {
    const value = parseObject(json);
    if (!value) return null;

    const { operation, identityKey, signature, connectionId } = value;
    if (
        typeof operation !== 'string' ||
        typeof identityKey !== 'string' ||
        typeof signature !== 'string' ||
        typeof connectionId !== 'string'
    ) {
        return null;
    }

    return new SignedLedgerOperation(operation, identityKey, signature, connectionId);
}

export function parseLedgerOperation(json: string): LedgerOperation | null {
    const value = parseObject(json);
    if (!value || typeof value.authorTag !== 'string' || !isNumber(value.at)) return null;

    switch (value.type) {
        case LedgerOperationType.GroupCreated:
            return isNullableString(value.name) &&
                isArrayOf(value.members, isMemberRef)
                ? (value as unknown as LedgerOperation)
                : null;
        case LedgerOperationType.MemberAdded:
            return isMemberRef(value.member)
                ? (value as unknown as LedgerOperation)
                : null;
        case LedgerOperationType.MemberRemoved:
            return typeof value.userTag === 'string' ? (value as unknown as LedgerOperation) : null;
        case LedgerOperationType.PrivilegeChanged:
            return typeof value.userTag === 'string' && isPrivilege(value.privilege)
                ? (value as unknown as LedgerOperation)
                : null;
        case LedgerOperationType.SettingsChanged:
            return isNullableString(value.name) &&
                (value.messageTtl === null || isNumber(value.messageTtl))
                ? (value as unknown as LedgerOperation)
                : null;
        case LedgerOperationType.WriteKeyRegistered:
            return typeof value.inviteKeyPublic === 'string' && typeof value.writeKeyPublic === 'string'
                ? (value as unknown as LedgerOperation)
                : null;
        case LedgerOperationType.DeviceListPublished:
            return typeof value.userTag === 'string' && isArrayOf(value.connectionIds, isString)
                ? (value as unknown as LedgerOperation)
                : null;
        case LedgerOperationType.DeviceLeft:
            return typeof value.writeKeyPublic === 'string' && typeof value.connectionId === 'string'
                ? (value as unknown as LedgerOperation)
                : null;
        case LedgerOperationType.MemberLeft:
            return typeof value.writeKeyPublic === 'string' ? (value as unknown as LedgerOperation) : null;
        case LedgerOperationType.GroupClosed:
            return value as unknown as LedgerOperation;
        case LedgerOperationType.ProfileKeyPublished:
            return isProfileKey(value.profileKey) ? (value as unknown as LedgerOperation) : null;
        default:
            return null;
    }
}

export function parseObject(json: string): Json | null {
    try {
        const value: unknown = JSON.parse(json);
        return isObject(value) ? value : null;
    } catch {
        return null;
    }
}

export function isMemberRef(value: unknown): value is GroupMemberRef {
    return (
        isObject(value) &&
        typeof value.userTag === 'string' &&
        typeof value.displayName === 'string' &&
        isPrivilege(value.privilege) &&
        (value.profileKey === null || value.profileKey === undefined || isProfileKey(value.profileKey)) &&
        isArrayOf(value.writeKeys, isString) &&
        isArrayOf(value.inviteKeys, isString) &&
        isArrayOf(value.connectionIds, isString)
    );
}

export function isProfileKey(value: unknown): value is string {
    return typeof value === 'string' && Buffer.from(value, 'base64').length === PROFILE_KEY_BYTES;
}

function isPrivilege(value: unknown): value is ChatPrivileges {
    return typeof value === 'number' && value in ChatPrivileges;
}

export function isObject(value: unknown): value is Json {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isNumber(value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value);
}

export function isNullableString(value: unknown): value is string | null | undefined {
    return value === null || value === undefined || typeof value === 'string';
}

export function isString(value: unknown): value is string {
    return typeof value === 'string';
}

export function isArrayOf<T>(value: unknown, guard: (item: unknown) => item is T): value is T[] {
    return Array.isArray(value) && value.every(guard);
}
