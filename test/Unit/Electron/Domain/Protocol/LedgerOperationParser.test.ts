import { describe, expect, it } from 'vitest';
import {
    parseLedgerOperation,
    parseSignedLedgerOperation,
} from '../../../../../src/Electron/Domain/Protocol/LedgerOperationParser.js';
import { LedgerOperationType } from '../../../../../src/Electron/Domain/Enums/LedgerOperationType.js';

const member = {
    userTag: 'alice',
    displayName: 'Alice',
    privilege: 3,
    profileKey: null,
    writeKeys: ['d2s='],
    inviteKeys: ['aW52'],
    connectionIds: ['c1'],
};

const base = { authorTag: 'alice', at: 1 };

describe('parseSignedLedgerOperation', () => {
    it('accepts the four string fields', () => {
        const result = parseSignedLedgerOperation(
            JSON.stringify({ operation: 'b3A=', identityKey: 'aWQ=', signature: 'c2ln', connectionId: 'conn-1' }),
        );

        expect(result?.signature).toBe('c2ln');
        expect(result?.connectionId).toBe('conn-1');
    });

    it.each([
        ['not json', 'nope'],
        ['an array', '[]'],
        ['null', 'null'],
        ['a missing signature', JSON.stringify({ operation: 'a', identityKey: 'b', connectionId: 'c' })],
        ['a missing connection id', JSON.stringify({ operation: 'a', identityKey: 'b', signature: 'c' })],
        ['a non-string field', JSON.stringify({ operation: 1, identityKey: 'b', signature: 'c' })],
    ])('rejects %s', (_, json) => {
        expect(parseSignedLedgerOperation(json)).toBeNull();
    });
});

describe('parseLedgerOperation', () => {
    it('accepts a well-formed group creation', () => {
        const json = JSON.stringify({ ...base, type: LedgerOperationType.GroupCreated, name: 'g', members: [member] });

        expect(parseLedgerOperation(json)?.type).toBe(LedgerOperationType.GroupCreated);
    });

    it('accepts a member whose optional profile key and group name were omitted from the JSON', () => {
        const { profileKey: _profileKey, ...withoutKey } = member;
        const json = JSON.stringify({ ...base, type: LedgerOperationType.GroupCreated, members: [withoutKey] });

        expect(parseLedgerOperation(json)?.type).toBe(LedgerOperationType.GroupCreated);
    });

    it('rejects a member whose profile key is not a profile key', () => {
        const json = JSON.stringify({ ...base, type: LedgerOperationType.GroupCreated, members: [{ ...member, profileKey: 'a2V5' }] });

        expect(parseLedgerOperation(json)).toBeNull();
    });

    it('accepts a published profile key', () => {
        const json = JSON.stringify({ ...base, type: LedgerOperationType.ProfileKeyPublished, profileKey: Buffer.alloc(32, 1).toString('base64') });

        expect(parseLedgerOperation(json)?.type).toBe(LedgerOperationType.ProfileKeyPublished);
    });

    it('rejects a published profile key of the wrong size', () => {
        const json = JSON.stringify({ ...base, type: LedgerOperationType.ProfileKeyPublished, profileKey: 'a2V5' });

        expect(parseLedgerOperation(json)).toBeNull();
    });

    it('accepts a device list', () => {
        const json = JSON.stringify({
            ...base,
            type: LedgerOperationType.DeviceListPublished,
            userTag: 'alice',
            connectionIds: ['c1'],
        });

        expect(parseLedgerOperation(json)?.type).toBe(LedgerOperationType.DeviceListPublished);
    });

    it('parses a device leaving', () => {
        const json = JSON.stringify({ ...base, type: LedgerOperationType.DeviceLeft, writeKeyPublic: 'a2V5', connectionId: 'c1' });

        expect(parseLedgerOperation(json)?.type).toBe(LedgerOperationType.DeviceLeft);
    });

    it('rejects a device leaving without its key', () => {
        const json = JSON.stringify({ ...base, type: LedgerOperationType.DeviceLeft, connectionId: 'c1' });

        expect(parseLedgerOperation(json)).toBeNull();
    });

    it('parses a member leaving', () => {
        const json = JSON.stringify({ ...base, type: LedgerOperationType.MemberLeft, writeKeyPublic: 'a2V5' });

        expect(parseLedgerOperation(json)?.type).toBe(LedgerOperationType.MemberLeft);
    });

    it('rejects a member leaving without its key', () => {
        const json = JSON.stringify({ ...base, type: LedgerOperationType.MemberLeft });

        expect(parseLedgerOperation(json)).toBeNull();
    });

    it('parses a group close', () => {
        const json = JSON.stringify({ ...base, type: LedgerOperationType.GroupClosed });

        expect(parseLedgerOperation(json)?.type).toBe(LedgerOperationType.GroupClosed);
    });

    it('rejects an unknown operation type', () => {
        expect(parseLedgerOperation(JSON.stringify({ ...base, type: 99 }))).toBeNull();
    });

    it('rejects a type without an operation class', () => {
        expect(
            parseLedgerOperation(JSON.stringify({ ...base, type: LedgerOperationType.WriteKeyRegistered })),
        ).toBeNull();
    });

    it('rejects a group creation whose members are not an array', () => {
        const json = JSON.stringify({ ...base, type: LedgerOperationType.GroupCreated, name: null, members: {} });

        expect(parseLedgerOperation(json)).toBeNull();
    });

    it('rejects a member with an out-of-range privilege', () => {
        const json = JSON.stringify({
            ...base,
            type: LedgerOperationType.MemberAdded,
            member: { ...member, privilege: 42 },
        });

        expect(parseLedgerOperation(json)).toBeNull();
    });

    it('accepts a write key swap and rejects one without the new key', () => {
        const swap = { ...base, type: LedgerOperationType.WriteKeyRegistered, inviteKeyPublic: 'aW52', writeKeyPublic: 'd2s=' };

        expect(parseLedgerOperation(JSON.stringify(swap))).not.toBeNull();
        expect(parseLedgerOperation(JSON.stringify({ ...swap, writeKeyPublic: undefined }))).toBeNull();
    });

    it('rejects a missing author', () => {
        const json = JSON.stringify({ type: LedgerOperationType.MemberRemoved, userTag: 'bob', at: 1 });

        expect(parseLedgerOperation(json)).toBeNull();
    });
});
