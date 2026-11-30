import { describe, expect, test } from 'vitest';
import { PrivateKey, PublicKey } from '@signalapp/libsignal-client';
import { LedgerReplayService } from '../../../../../src/Electron/Infrastructure/Services/LedgerReplayService.js';
import { IGroupKeyRepository } from '../../../../../src/Electron/Application/Contracts/Repositories/IGroupKeyRepository.js';
import { ILedgerIdentity } from '../../../../../src/Electron/Infrastructure/Interfaces/ILedgerIdentity.js';
import { GroupEpochKey } from '../../../../../src/Electron/Domain/Encryption/GroupEpochKey.js';
import {
    buildOperationSigningInput,
    buildSigningInput,
    encryptPayload,
    generateEpochKey,
    generateWriteKeyPair,
    hashEvent,
    signOuter,
    WriteKeyPair,
} from '../../../../../src/Electron/Infrastructure/Crypto/LedgerCodec.js';
import { LedgerEventRecord } from '../../../../../src/Electron/Domain/Entities/LedgerEventRecord.js';
import {
    GroupCreatedOperation,
    GroupMemberRef,
    GroupPictureChangedOperation,
    LedgerOperation,
    DeviceLeftOperation,
    MemberAddedOperation,
    GroupClosedOperation,
    MemberLeftOperation,
    MemberRemovedOperation,
    PrivilegeChangedOperation,
    WriteKeyRegisteredOperation,
} from '../../../../../src/Electron/Domain/Protocol/LedgerOperation.js';
import { LedgerOperationType } from '../../../../../src/Electron/Domain/Enums/LedgerOperationType.js';
import { ChatPrivileges } from '../../../../../src/Shared/Enums/ChatPrivileges.js';
import { KeyGrant } from '../../../../../src/Electron/Domain/Protocol/KeyChanges.js';
import { roleFor } from '../../../../../src/Electron/Domain/Services/GroupReducer.js';
import { IDeviceVerifier } from '../../../../../src/Electron/Application/Contracts/Services/IDeviceVerifier.js';
import { jpeg, picture } from '../../Fixtures/GroupPictureFixture.js';

const GROUP_ID = '0199673a-3c1e-7c2b-9f2e-5d8b1a4c7e10';
const EPOCH = 1;

const epochKey = generateEpochKey();

const ledgerIdentity: ILedgerIdentity = {
    sign: () => Promise.reject(new Error('replay never signs')),
    publicKey: () => Promise.reject(new Error('replay never needs the local key')),
    connectionId: () => Promise.reject(new Error('replay never needs the local device')),
    verify: (identityKey, data, signature) => PublicKey.deserialize(identityKey).verify(data, signature),
};

function keyRepository(keys: GroupEpochKey[] = [new GroupEpochKey(GROUP_ID, EPOCH, epochKey)]): IGroupKeyRepository {
    return {
        saveWriteKey: () => Promise.resolve(),
        getWriteKey: () => Promise.resolve(null),
        saveEpochKey: () => Promise.resolve(),
        getEpochKey: (_groupId, epoch) => Promise.resolve(keys.find((k) => k.epoch === epoch) ?? null),
        getEpochKeys: () => Promise.resolve(keys),
        deleteAll: () => Promise.resolve(),
    };
}

const devices = new Map<string, string>();
const removedDevices = new Set<string>();

const deviceVerifier: IDeviceVerifier = {
    verify: async (connectionId, signalIdentityKey) => {
        const userTag = devices.get(`${connectionId}:${signalIdentityKey}`);
        return userTag ? { userTag, removed: removedDevices.has(connectionId) } : null;
    },
};

function sut(keys?: GroupEpochKey[], verifier: IDeviceVerifier = deviceVerifier): LedgerReplayService {
    return new LedgerReplayService(keyRepository(keys), ledgerIdentity, verifier);
}

class Device {
    public readonly identity = PrivateKey.generate();

    constructor(public readonly connectionId: string, userTag: string | null) {
        if (userTag) devices.set(`${connectionId}:${this.identityKey}`, userTag);
    }

    public get identityKey(): string {
        return Buffer.from(this.identity.getPublicKey().serialize()).toString('base64');
    }
}

class Member {
    public readonly device: Device;
    public readonly writeKey = generateWriteKeyPair();

    constructor(public readonly userTag: string, public readonly displayName: string) {
        this.device = new Device(`${userTag}-device`, userTag);
    }

    public addDevice(name: string): Device {
        return new Device(`${this.userTag}-${name}`, this.userTag);
    }

    public get writeKeyPublic(): string {
        return this.writeKey.publicKey.toString('base64');
    }
}

class LogBuilder {
    private readonly events: LedgerEventRecord[] = [];
    private previousHash = Buffer.alloc(32);
    private version = 0;

    public add(
        author: Member,
        operation: LedgerOperation,
        options: {
            keysAdded?: string[];
            invitesAdded?: KeyGrant[];
            keysRemoved?: string[];
            rolesChanged?: KeyGrant[];
            signWith?: Member;
            signFrom?: Device;
            outerKey?: WriteKeyPair;
            encryptAtVersion?: number;
            corruptPayload?: boolean;
            previousHash?: Buffer;
            version?: number;
        } = {},
    ): this {
        const version = options.version ?? this.version + 1;
        const previousHash = options.previousHash ?? this.previousHash;
        const keysAdded = options.keysAdded ?? [];
        const invitesAdded = options.invitesAdded ?? [];
        const keysRemoved = options.keysRemoved ?? [];
        const rolesChanged = options.rolesChanged ?? [];

        const operationBytes = Buffer.from(JSON.stringify(operation), 'utf8');
        const signer = options.signFrom ?? (options.signWith ?? author).device;
        const innerSignature = signer.identity.sign(
            buildOperationSigningInput(GROUP_ID, version, operationBytes),
        );

        const wrapper = Buffer.from(
            JSON.stringify({
                operation: operationBytes.toString('base64'),
                identityKey: signer.identityKey,
                signature: Buffer.from(innerSignature).toString('base64'),
                connectionId: signer.connectionId,
            }),
            'utf8',
        );

        const payload = encryptPayload(epochKey, EPOCH, GROUP_ID, options.encryptAtVersion ?? version, wrapper);
        if (options.corruptPayload) payload[payload.length - 1] ^= 0xff;

        const signingInput = buildSigningInput({
            groupId: GROUP_ID,
            version,
            previousHash,
            payload,
            keysAdded: keysAdded.map((k) => Buffer.from(k, 'base64')),
            invitesAdded: invitesAdded.map(toLedgerGrant),
            keysRemoved: keysRemoved.map((k) => Buffer.from(k, 'base64')),
            rolesChanged: rolesChanged.map(toLedgerGrant),
        });

        this.events.push(
            new LedgerEventRecord(
                GROUP_ID,
                version,
                previousHash,
                payload,
                (options.outerKey ?? author.writeKey).publicKey,
                Buffer.from(signOuter((options.outerKey ?? author.writeKey).privateKey, signingInput)),
                hashEvent(signingInput),
                keysAdded,
                invitesAdded,
                keysRemoved,
                rolesChanged,
            ),
        );

        this.version = version;
        this.previousHash = hashEvent(signingInput);

        return this;
    }

    public build(): LedgerEventRecord[] {
        return this.events;
    }
}

function ref(member: Member, privilege: ChatPrivileges, invited = true): GroupMemberRef {
    return new GroupMemberRef(
        member.userTag,
        member.displayName,
        privilege,
        null,
        invited ? [] : [member.writeKeyPublic],
        invited ? [member.writeKeyPublic] : [],
        [`${member.userTag}-device`],
    );
}

function created(owner: Member, ...members: Member[]): LedgerOperation {
    return new GroupCreatedOperation(owner.userTag, 'Trip', [
        ref(owner, ChatPrivileges.Owner, false),
        ...members.map((member) => ref(member, ChatPrivileges.Member)),
    ]);
}

function createdKeys(_owner: Member, ...members: Member[]): { invitesAdded: KeyGrant[] } {
    return { invitesAdded: members.map((member) => invite(member.writeKeyPublic)) };
}

function privilegeChanged(author: Member, member: Member, privilege: ChatPrivileges): LedgerOperation {
    return new PrivilegeChangedOperation(author.userTag, member.userTag, privilege);
}

function invite(publicKey: string, privilege = ChatPrivileges.Member): KeyGrant {
    return { publicKey, role: roleFor(privilege) };
}

function toLedgerGrant(grant: KeyGrant) {
    return { publicKey: Buffer.from(grant.publicKey, 'base64'), role: grant.role };
}

function memberAdded(author: Member, member: Member, privilege = ChatPrivileges.Member): LedgerOperation {
    return new MemberAddedOperation(author.userTag, ref(member, privilege));
}

describe('a well formed log', () => {
    test('applies every operation and tracks the head', async () => {
        const alice = new Member('alice', 'Alice');
        const bob = new Member('bob', 'Bob');
        const events = new LogBuilder()
            .add(alice, created(alice), createdKeys(alice))
            .add(alice, memberAdded(alice, bob), { invitesAdded: [invite(bob.writeKeyPublic)] })
            .build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.halted).toBeNull();
        expect(result.stalledAt).toBeNull();
        expect(result.rejected).toEqual([]);
        expect(result.state.version).toBe(2);
        expect(result.state.name).toBe('Trip');
        expect([...result.state.members.keys()].sort()).toEqual(['alice', 'bob']);
        expect(result.state.headHash).toEqual(events[1].hash);
    });

    test('keeps the devices of an added member', async () => {
        const alice = new Member('alice', 'Alice');
        const bob = new Member('bob', 'Bob');
        const events = new LogBuilder()
            .add(alice, created(alice), createdKeys(alice))
            .add(alice, memberAdded(alice, bob), { invitesAdded: [{ publicKey: bob.writeKeyPublic, role: roleFor(ChatPrivileges.Member) }] })
            .build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.rejected).toEqual([]);
        expect(result.state.members.get('bob')!.connectionIds).toEqual(['bob-device']);
    });

    test('refuses operations from a member who only holds an invite key', async () => {
        const alice = new Member('alice', 'Alice');
        const bob = new Member('bob', 'Bob');
        const events = new LogBuilder()
            .add(alice, created(alice), createdKeys(alice))
            .add(alice, memberAdded(alice, bob, ChatPrivileges.Admin), { invitesAdded: [invite(bob.writeKeyPublic, ChatPrivileges.Admin)] })
            .add(bob, {
                type: LedgerOperationType.SettingsChanged,
                authorTag: bob.userTag,
                at: 3,
                name: 'Renamed',
                messageTtl: null,
            })
            .build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.rejected).toEqual([{ version: 3, reason: 'an invite key may only register a write key' }]);
        expect(result.state.name).toBe('Trip');
    });

    test('seats invitees with invite keys only', async () => {
        const alice = new Member('alice', 'Alice');
        const bob = new Member('bob', 'Bob');
        const events = new LogBuilder().add(alice, created(alice, bob), createdKeys(alice, bob)).build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.rejected).toEqual([]);
        expect(result.state.members.get('alice')!.writeKeys).toEqual([alice.writeKeyPublic]);
        expect(result.state.members.get('bob')!.writeKeys).toEqual([]);
        expect(result.state.members.get('bob')!.inviteKeys).toEqual([bob.writeKeyPublic]);
    });

    test('is deterministic', async () => {
        const alice = new Member('alice', 'Alice');
        const bob = new Member('bob', 'Bob');
        const events = new LogBuilder()
            .add(alice, created(alice), createdKeys(alice))
            .add(alice, memberAdded(alice, bob), { invitesAdded: [invite(bob.writeKeyPublic)] })
            .build();

        const first = await sut().replay(GROUP_ID, events);
        const second = await sut().replay(GROUP_ID, events);

        expect(second.state.headHash).toEqual(first.state.headHash);
        expect([...second.state.members.keys()]).toEqual([...first.state.members.keys()]);
    });

    test('removes a member and revokes their keys', async () => {
        const alice = new Member('alice', 'Alice');
        const bob = new Member('bob', 'Bob');
        const events = new LogBuilder()
            .add(alice, created(alice), createdKeys(alice))
            .add(alice, memberAdded(alice, bob), { invitesAdded: [invite(bob.writeKeyPublic)] })
            .add(
                alice,
                { type: LedgerOperationType.MemberRemoved, authorTag: alice.userTag, at: 3, userTag: bob.userTag },
                { keysRemoved: [bob.writeKeyPublic] },
            )
            .build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.rejected).toEqual([]);
        expect(result.state.members.has('bob')).toBe(false);
        expect(result.state.ownerOfWriteKey(bob.writeKeyPublic)).toBeNull();
    });

    test('records a member published device list', async () => {
        const alice = new Member('alice', 'Alice');
        const events = new LogBuilder()
            .add(alice, created(alice), createdKeys(alice))
            .add(alice, {
                type: LedgerOperationType.DeviceListPublished,
                authorTag: alice.userTag,
                at: 2,
                userTag: alice.userTag,
                connectionIds: ['device-a', 'device-b'],
            })
            .build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.state.members.get('alice')!.connectionIds).toEqual(['device-a', 'device-b']);
    });
});

describe('a log the server could not have produced honestly', () => {
    test('halts when the outer signature does not verify', async () => {
        const alice = new Member('alice', 'Alice');
        const events = new LogBuilder().add(alice, created(alice), createdKeys(alice)).build();
        events[0].payload[events[0].payload.length - 1] ^= 0xff;

        const result = await sut().replay(GROUP_ID, events);

        expect(result.halted).toEqual({ version: 1, reason: 'outer signature does not verify' });
        expect(result.state.members.size).toBe(0);
    });

    test('halts on a broken chain link', async () => {
        const alice = new Member('alice', 'Alice');
        const bob = new Member('bob', 'Bob');
        const events = new LogBuilder()
            .add(alice, created(alice), createdKeys(alice))
            .add(alice, memberAdded(alice, bob), {
                invitesAdded: [invite(bob.writeKeyPublic)],
                previousHash: Buffer.alloc(32, 0xff),
            })
            .build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.halted?.version).toBe(2);
        expect(result.halted?.reason).toBe('previous hash does not match the head');
    });

    test('halts on a version gap', async () => {
        const alice = new Member('alice', 'Alice');
        const bob = new Member('bob', 'Bob');
        const events = new LogBuilder()
            .add(alice, created(alice), createdKeys(alice))
            .add(alice, memberAdded(alice, bob), { invitesAdded: [invite(bob.writeKeyPublic)], version: 5 })
            .build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.halted?.reason).toContain('expected version 2');
    });
});

describe('operations the log rejects but still chains', () => {
    test('rejects an unauthorised add and keeps verifying later events', async () => {
        const alice = new Member('alice', 'Alice');
        const bob = new Member('bob', 'Bob');
        const carol = new Member('carol', 'Carol');

        const events = new LogBuilder()
            .add(alice, created(alice), createdKeys(alice))
            .add(alice, memberAdded(alice, bob), { invitesAdded: [invite(bob.writeKeyPublic)] })
            .add(bob, memberAdded(bob, carol), { invitesAdded: [invite(carol.writeKeyPublic)] })
            .add(alice, {
                type: LedgerOperationType.SettingsChanged,
                authorTag: alice.userTag,
                at: 4,
                name: 'Still fine',
                messageTtl: null,
            })
            .build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.halted).toBeNull();
        expect(result.rejected).toEqual([{ version: 3, reason: 'an invite key may only register a write key' }]);
        expect(result.state.members.has('carol')).toBe(false);
        expect(result.state.name).toBe('Still fine');
        expect(result.state.version).toBe(4);
    });

    test('rejects an operation signed by another identity', async () => {
        const alice = new Member('alice', 'Alice');
        const bob = new Member('bob', 'Bob');
        const events = new LogBuilder()
            .add(alice, created(alice), createdKeys(alice))
            .add(alice, memberAdded(alice, bob), { invitesAdded: [invite(bob.writeKeyPublic)] })
            .add(
                alice,
                {
                    type: LedgerOperationType.SettingsChanged,
                    authorTag: alice.userTag,
                    at: 3,
                    name: 'Hijacked',
                    messageTtl: null,
                },
                { signWith: bob },
            )
            .build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.rejected[0].reason).toBe('the signing device does not belong to the author');
        expect(result.state.name).toBe('Trip');
    });

    test('rejects a device list published for someone else', async () => {
        const alice = new Member('alice', 'Alice');
        const bob = new Member('bob', 'Bob');
        const events = new LogBuilder()
            .add(alice, created(alice), createdKeys(alice))
            .add(alice, memberAdded(alice, bob), { invitesAdded: [invite(bob.writeKeyPublic)] })
            .add(alice, {
                type: LedgerOperationType.DeviceListPublished,
                authorTag: alice.userTag,
                at: 3,
                userTag: bob.userTag,
                connectionIds: ['attacker-device'],
            })
            .build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.rejected[0].reason).toBe('a member may only publish their own devices');
        expect(result.state.members.get('bob')!.connectionIds).toEqual(['bob-device']);
    });

    test('rejects granting a key the operation never declared', async () => {
        const alice = new Member('alice', 'Alice');
        const bob = new Member('bob', 'Bob');
        const mallory = new Member('mallory', 'Mallory');

        const events = new LogBuilder()
            .add(alice, created(alice), createdKeys(alice))
            .add(alice, memberAdded(alice, bob), { keysAdded: [mallory.writeKeyPublic] })
            .build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.rejected[0].reason).toBe('granted keys do not match the operation');
        expect(result.state.members.has('bob')).toBe(false);
    });

    test('rejects inviting a key the operation never declared', async () => {
        const alice = new Member('alice', 'Alice');
        const bob = new Member('bob', 'Bob');
        const mallory = new Member('mallory', 'Mallory');

        const events = new LogBuilder()
            .add(alice, created(alice), createdKeys(alice))
            .add(alice, memberAdded(alice, bob), { invitesAdded: [invite(mallory.writeKeyPublic)] })
            .build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.rejected[0].reason).toBe('invited keys do not match the operation');
        expect(result.state.members.has('bob')).toBe(false);
    });

    test('rejects a new member who is handed a write key instead of an invite key', async () => {
        const alice = new Member('alice', 'Alice');
        const bob = new Member('bob', 'Bob');

        const events = new LogBuilder()
            .add(alice, created(alice), createdKeys(alice))
            .add(alice, new MemberAddedOperation(alice.userTag, ref(bob, ChatPrivileges.Member, false)))
            .build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.rejected[0].reason).toBe('a new member may only be given invite keys');
        expect(result.state.members.has('bob')).toBe(false);
    });

    test('rejects an invite whose role does not match the new member privilege', async () => {
        const alice = new Member('alice', 'Alice');
        const bob = new Member('bob', 'Bob');

        const events = new LogBuilder()
            .add(alice, created(alice), createdKeys(alice))
            .add(alice, memberAdded(alice, bob), { invitesAdded: [invite(bob.writeKeyPublic, ChatPrivileges.Admin)] })
            .build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.rejected).toEqual([{ version: 2, reason: 'invited keys do not match the operation' }]);
        expect(result.state.members.has('bob')).toBe(false);
    });

    test('changes a privilege when every key of the member changes role with it', async () => {
        const alice = new Member('alice', 'Alice');
        const bob = new Member('bob', 'Bob');

        const events = new LogBuilder()
            .add(alice, created(alice, bob), createdKeys(alice, bob))
            .add(alice, privilegeChanged(alice, bob, ChatPrivileges.Admin), {
                rolesChanged: [invite(bob.writeKeyPublic, ChatPrivileges.Admin)],
            })
            .build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.rejected).toEqual([]);
        expect(result.state.members.get('bob')!.privilege).toBe(ChatPrivileges.Admin);
    });

    test('rejects a privilege change whose role changes do not match', async () => {
        const alice = new Member('alice', 'Alice');
        const bob = new Member('bob', 'Bob');

        const events = new LogBuilder()
            .add(alice, created(alice, bob), createdKeys(alice, bob))
            .add(alice, privilegeChanged(alice, bob, ChatPrivileges.Admin))
            .build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.rejected).toEqual([{ version: 2, reason: 'role changes do not match the operation' }]);
        expect(result.state.members.get('bob')!.privilege).toBe(ChatPrivileges.Member);
    });

    test('rejects the owner adding another owner', async () => {
        const alice = new Member('alice', 'Alice');
        const bob = new Member('bob', 'Bob');

        const events = new LogBuilder()
            .add(alice, created(alice), createdKeys(alice))
            .add(alice, memberAdded(alice, bob, ChatPrivileges.Owner), { invitesAdded: [invite(bob.writeKeyPublic, ChatPrivileges.Owner)] })
            .build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.rejected).toEqual([{ version: 2, reason: 'author does not outrank the new member' }]);
        expect(result.state.members.has('bob')).toBe(false);
    });

    test('rejects an admin adding a member at their own privilege', async () => {
        const alice = new Member('alice', 'Alice');
        const bob = new Member('bob', 'Bob');
        const carol = new Member('carol', 'Carol');
        const next = generateWriteKeyPair();
        const nextPublic = next.publicKey.toString('base64');

        const events = new LogBuilder()
            .add(alice, created(alice), createdKeys(alice))
            .add(alice, memberAdded(alice, bob, ChatPrivileges.Admin), { invitesAdded: [invite(bob.writeKeyPublic, ChatPrivileges.Admin)] })
            .add(bob, new WriteKeyRegisteredOperation(bob.userTag, bob.writeKeyPublic, nextPublic), {
                keysAdded: [nextPublic],
                keysRemoved: [bob.writeKeyPublic],
            })
            .add(bob, memberAdded(bob, carol, ChatPrivileges.Admin), {
                invitesAdded: [invite(carol.writeKeyPublic, ChatPrivileges.Admin)],
                outerKey: next,
            })
            .build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.rejected).toEqual([{ version: 4, reason: 'author does not outrank the new member' }]);
        expect(result.state.members.has('carol')).toBe(false);
    });

    test('rejects a creation that hands an invitee a write key', async () => {
        const alice = new Member('alice', 'Alice');
        const bob = new Member('bob', 'Bob');
        const operation = new GroupCreatedOperation(alice.userTag, 'Trip', [
            ref(alice, ChatPrivileges.Owner, false),
            ref(bob, ChatPrivileges.Member, false),
        ]);

        const events = new LogBuilder().add(alice, operation).build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.rejected[0].reason).toBe('only the creating write key may be a write key at creation');
        expect(result.state.members.size).toBe(0);
    });

    test('rejects a write key that belongs to no member', async () => {
        const alice = new Member('alice', 'Alice');
        const stranger = new Member('stranger', 'Stranger');

        const events = new LogBuilder()
            .add(alice, created(alice), createdKeys(alice))
            .add(stranger, {
                type: LedgerOperationType.SettingsChanged,
                authorTag: stranger.userTag,
                at: 2,
                name: 'Nope',
                messageTtl: null,
            })
            .build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.rejected[0].reason).toBe('write key does not belong to a member');
    });

    test('rejects a payload encrypted for another position', async () => {
        const alice = new Member('alice', 'Alice');
        const events = new LogBuilder().add(alice, created(alice), { ...createdKeys(alice), encryptAtVersion: 9 }).build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.rejected[0].reason).toBe('payload could not be decrypted or parsed');
    });
});

describe('a missing epoch key', () => {
    test('stalls instead of rejecting, so it can resume once the key arrives', async () => {
        const alice = new Member('alice', 'Alice');
        const events = new LogBuilder().add(alice, created(alice), createdKeys(alice)).build();

        const result = await sut([]).replay(GROUP_ID, events);

        expect(result.stalledAt).toBe(1);
        expect(result.halted).toBeNull();
        expect(result.state.version).toBe(0);
    });
});

describe('authors verified through their device chain', () => {
    const renamed = (author: Member, at: number) => ({
        type: LedgerOperationType.SettingsChanged as const,
        authorTag: author.userTag,
        at,
        name: 'Renamed',
        messageTtl: null,
    });

    test('accepts an operation signed from another of the author\'s devices', async () => {
        const alice = new Member('alice', 'Alice');
        const phone = alice.addDevice('phone');

        const events = new LogBuilder()
            .add(alice, created(alice), createdKeys(alice))
            .add(alice, renamed(alice, 2), { signFrom: phone })
            .build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.rejected).toEqual([]);
        expect(result.state.name).toBe('Renamed');
    });

    test('accepts an operation signed by a device the author has since removed', async () => {
        const alice = new Member('alice', 'Alice');
        const tablet = alice.addDevice('tablet');
        removedDevices.add(tablet.connectionId);

        const events = new LogBuilder()
            .add(alice, created(alice), createdKeys(alice))
            .add(alice, renamed(alice, 2), { signFrom: tablet })
            .build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.rejected).toEqual([]);
        expect(result.state.name).toBe('Renamed');
    });

    test('rejects an operation signed by a device whose chain does not verify', async () => {
        const alice = new Member('alice', 'Alice');
        const unknown = new Device('alice-unknown', null);

        const events = new LogBuilder()
            .add(alice, created(alice), createdKeys(alice))
            .add(alice, renamed(alice, 2), { signFrom: unknown })
            .build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.rejected).toEqual([{ version: 2, reason: 'the signing device does not belong to the author' }]);
        expect(result.state.name).toBe('Trip');
    });

    test('rejects a creation signed by a device of someone else', async () => {
        const alice = new Member('alice', 'Alice');
        const mallory = new Member('mallory', 'Mallory');

        const events = new LogBuilder().add(alice, created(alice), { ...createdKeys(alice), signWith: mallory }).build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.rejected[0].reason).toBe('the signing device does not belong to the author');
        expect(result.state.members.size).toBe(0);
    });

    test('stalls instead of rejecting when a device chain cannot be fetched', async () => {
        const alice = new Member('alice', 'Alice');
        const offline: IDeviceVerifier = {
            verify: async (connectionId, signalIdentityKey) => {
                if (connectionId === 'alice-phone') throw new Error('offline');
                return deviceVerifier.verify(connectionId, signalIdentityKey);
            },
        };

        const events = new LogBuilder()
            .add(alice, created(alice), createdKeys(alice))
            .add(alice, renamed(alice, 2), { signFrom: alice.addDevice('phone') })
            .build();

        const result = await sut(undefined, offline).replay(GROUP_ID, events);

        expect(result.stalledAt).toBe(2);
        expect(result.rejected).toEqual([]);
        expect(result.state.version).toBe(1);
        expect(result.state.members.has('alice')).toBe(true);
    });
});

describe('remembered authors', () => {
    const renamed = (author: Member, at: number) => ({
        type: LedgerOperationType.SettingsChanged as const,
        authorTag: author.userTag,
        at,
        name: 'Renamed',
        messageTtl: null,
    });

    const noChain: IDeviceVerifier = {
        verify: () => Promise.reject(new Error('the chain must not be asked')),
    };

    test('reports each author it verified through the chain', async () => {
        const alice = new Member('alice', 'Alice');
        const events = new LogBuilder()
            .add(alice, created(alice), createdKeys(alice))
            .add(alice, renamed(alice, 2))
            .build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.verified).toEqual([
            { version: 1, userTag: 'alice' },
            { version: 2, userTag: 'alice' },
        ]);
    });

    test('uses a remembered author without asking the chain again', async () => {
        const alice = new Member('alice', 'Alice');
        const events = new LogBuilder()
            .add(alice, created(alice), createdKeys(alice))
            .add(alice, renamed(alice, 2))
            .build();
        events.forEach((event) => (event.verifiedAuthor = 'alice'));

        const result = await sut(undefined, noChain).replay(GROUP_ID, events);

        expect(result.rejected).toEqual([]);
        expect(result.verified).toEqual([]);
        expect(result.state.name).toBe('Renamed');
    });

    test('rejects an operation whose remembered author is someone else', async () => {
        const alice = new Member('alice', 'Alice');
        const events = new LogBuilder()
            .add(alice, created(alice), createdKeys(alice))
            .add(alice, renamed(alice, 2))
            .build();
        events[0].verifiedAuthor = 'alice';
        events[1].verifiedAuthor = 'mallory';

        const result = await sut(undefined, noChain).replay(GROUP_ID, events);

        expect(result.rejected).toEqual([{ version: 2, reason: 'the signing device does not belong to the author' }]);
    });

    test('remembers nothing for a device the chain does not approve', async () => {
        const alice = new Member('alice', 'Alice');
        const events = new LogBuilder()
            .add(alice, created(alice), createdKeys(alice))
            .add(alice, renamed(alice, 2), { signFrom: new Device('alice-unknown', null) })
            .build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.verified).toEqual([{ version: 1, userTag: 'alice' }]);
    });
});

describe('swapping an invite key for a write key', () => {
    const b64 = (key: Buffer) => key.toString('base64');

    function swapped(bob: Member, next: WriteKeyPair) {
        return {
            operation: new WriteKeyRegisteredOperation(bob.userTag, bob.writeKeyPublic, b64(next.publicKey)),
            keys: { keysAdded: [b64(next.publicKey)], keysRemoved: [bob.writeKeyPublic] },
        };
    }

    test('moves the invited member onto their own write key', async () => {
        const alice = new Member('alice', 'Alice');
        const bob = new Member('bob', 'Bob');
        const next = generateWriteKeyPair();
        const swap = swapped(bob, next);

        const events = new LogBuilder()
            .add(alice, created(alice, bob), createdKeys(alice, bob))
            .add(bob, swap.operation, swap.keys)
            .build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.rejected).toEqual([]);
        expect(result.state.members.get('bob')!.writeKeys).toEqual([b64(next.publicKey)]);
        expect(result.state.members.get('bob')!.inviteKeys).toEqual([]);
    });

    test('lets the member author operations with the new key', async () => {
        const alice = new Member('alice', 'Alice');
        const bob = new Member('bob', 'Bob');
        const next = generateWriteKeyPair();
        const swap = swapped(bob, next);

        const events = new LogBuilder()
            .add(alice, created(alice, bob), createdKeys(alice, bob))
            .add(bob, swap.operation, swap.keys)
            .add(
                bob,
                {
                    type: LedgerOperationType.DeviceListPublished,
                    authorTag: bob.userTag,
                    at: 3,
                    userTag: bob.userTag,
                    connectionIds: ['bob-device', 'bob-phone'],
                },
                { outerKey: next },
            )
            .build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.rejected).toEqual([]);
        expect(result.state.members.get('bob')!.connectionIds).toEqual(['bob-device', 'bob-phone']);
    });

    test('rejects the creator swapping an invitee\'s key from its own device', async () => {
        const alice = new Member('alice', 'Alice');
        const bob = new Member('bob', 'Bob');
        const swap = swapped(bob, generateWriteKeyPair());

        const events = new LogBuilder()
            .add(alice, created(alice, bob), createdKeys(alice, bob))
            .add(bob, swap.operation, { ...swap.keys, signWith: alice })
            .build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.rejected).toEqual([{ version: 2, reason: 'the signing device does not belong to the author' }]);
        expect(result.state.members.get('bob')!.inviteKeys).toEqual([bob.writeKeyPublic]);
    });

    test('rejects a swap signed with a write key', async () => {
        const alice = new Member('alice', 'Alice');
        const next = generateWriteKeyPair();

        const events = new LogBuilder()
            .add(alice, created(alice), createdKeys(alice))
            .add(alice, new WriteKeyRegisteredOperation(alice.userTag, alice.writeKeyPublic, b64(next.publicKey)), {
                keysAdded: [b64(next.publicKey)],
                keysRemoved: [alice.writeKeyPublic],
            })
            .build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.rejected[0].reason).toBe('only an invite key may be swapped, and only by itself');
    });

    test('rejects a swap onto a key that is already in the group', async () => {
        const alice = new Member('alice', 'Alice');
        const bob = new Member('bob', 'Bob');

        const events = new LogBuilder()
            .add(alice, created(alice, bob), createdKeys(alice, bob))
            .add(bob, new WriteKeyRegisteredOperation(bob.userTag, bob.writeKeyPublic, alice.writeKeyPublic), {
                keysAdded: [alice.writeKeyPublic],
                keysRemoved: [bob.writeKeyPublic],
            })
            .build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.rejected[0].reason).toBe('the new write key is already in use');
    });

    test('rejects a swap whose key changes do not match', async () => {
        const alice = new Member('alice', 'Alice');
        const bob = new Member('bob', 'Bob');
        const swap = swapped(bob, generateWriteKeyPair());

        const events = new LogBuilder()
            .add(alice, created(alice, bob), createdKeys(alice, bob))
            .add(bob, swap.operation, { keysAdded: [b64(generateWriteKeyPair().publicKey)], keysRemoved: [bob.writeKeyPublic] })
            .build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.rejected[0].reason).toBe('granted keys do not match the operation');
    });
});

describe('being removed', () => {
    function joined() {
        const alice = new Member('alice', 'Alice');
        const bob = new Member('bob', 'Bob');
        const builder = new LogBuilder()
            .add(alice, created(alice), createdKeys(alice))
            .add(alice, memberAdded(alice, bob), { invitesAdded: [{ publicKey: bob.writeKeyPublic, role: roleFor(ChatPrivileges.Member) }] });
        return { alice, bob, builder };
    }

    test('records a member removed by a valid operation', async () => {
        const { alice, bob, builder } = joined();
        const events = builder
            .add(alice, new MemberRemovedOperation(alice.userTag, bob.userTag), { keysRemoved: [bob.writeKeyPublic] })
            .build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.rejected).toEqual([]);
        expect(result.state.members.has('bob')).toBe(false);
        expect(result.state.removed.has('bob')).toBe(true);
    });

    test('does not record a removal that was rejected', async () => {
        const { alice, bob, builder } = joined();
        const events = builder
            .add(alice, new MemberRemovedOperation(alice.userTag, bob.userTag), { keysRemoved: [] })
            .build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.rejected).toHaveLength(1);
        expect(result.state.removed.has('bob')).toBe(false);
    });

    test('rejects a member removing themselves', async () => {
        const { alice, builder } = joined();
        const events = builder
            .add(alice, new MemberRemovedOperation(alice.userTag, alice.userTag), { keysRemoved: [alice.writeKeyPublic] })
            .build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.rejected).toEqual([{ version: 3, reason: 'author does not outrank the target' }]);
        expect(result.state.members.has('alice')).toBe(true);
    });

    test('clears the removal when the member is added again', async () => {
        const { alice, bob, builder } = joined();
        const again = new Member('bob', 'Bob');
        const events = builder
            .add(alice, new MemberRemovedOperation(alice.userTag, bob.userTag), { keysRemoved: [bob.writeKeyPublic] })
            .add(alice, memberAdded(alice, again), { invitesAdded: [{ publicKey: again.writeKeyPublic, role: roleFor(ChatPrivileges.Member) }] })
            .build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.state.members.has('bob')).toBe(true);
        expect(result.state.removed.has('bob')).toBe(false);
    });
});

describe('a device leaving', () => {
    const twoKeys = (bob: Member, second: string) =>
        new MemberAddedOperation('alice', new GroupMemberRef(bob.userTag, bob.displayName, ChatPrivileges.Member, null, [], [bob.writeKeyPublic, second], ['bob-device', 'bob-phone']));

    function joined(secondInvite: string | null = null) {
        const alice = new Member('alice', 'Alice');
        const bob = new Member('bob', 'Bob');
        const next = generateWriteKeyPair();
        const nextPublic = next.publicKey.toString('base64');
        const role = roleFor(ChatPrivileges.Member);
        const invites = [bob.writeKeyPublic, ...(secondInvite ? [secondInvite] : [])].map((publicKey) => ({ publicKey, role }));
        const added = secondInvite ? twoKeys(bob, secondInvite) : memberAdded(alice, bob);
        const builder = new LogBuilder()
            .add(alice, created(alice), createdKeys(alice))
            .add(alice, added, { invitesAdded: invites })
            .add(bob, new WriteKeyRegisteredOperation(bob.userTag, bob.writeKeyPublic, nextPublic), {
                keysAdded: [nextPublic],
                keysRemoved: [bob.writeKeyPublic],
            });

        return { bob, next, nextPublic, builder };
    }

    test('removes only that device while the member has another', async () => {
        const other = generateWriteKeyPair().publicKey.toString('base64');
        const { bob, next, nextPublic, builder } = joined(other);
        const events = builder
            .add(bob, new DeviceLeftOperation(bob.userTag, nextPublic, 'bob-device'), { keysRemoved: [nextPublic], outerKey: next })
            .build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.rejected).toEqual([]);
        const member = result.state.members.get('bob')!;
        expect(member.writeKeys).toEqual([]);
        expect(member.inviteKeys).toEqual([other]);
        expect(member.connectionIds).toEqual(['bob-phone']);
        expect(result.state.removed.has('bob')).toBe(false);
    });

    test('removes the member when their last device leaves', async () => {
        const { bob, next, nextPublic, builder } = joined();
        const events = builder
            .add(bob, new DeviceLeftOperation(bob.userTag, nextPublic, 'bob-device'), { keysRemoved: [nextPublic], outerKey: next })
            .build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.rejected).toEqual([]);
        expect(result.state.members.has('bob')).toBe(false);
        expect(result.state.removed.has('bob')).toBe(true);
    });

    test('rejects a device removing a key that is not its own', async () => {
        const other = generateWriteKeyPair().publicKey.toString('base64');
        const { bob, next, builder } = joined(other);
        const events = builder
            .add(bob, new DeviceLeftOperation(bob.userTag, other, 'bob-phone'), { keysRemoved: [other], outerKey: next })
            .build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.rejected).toEqual([{ version: 4, reason: 'a device may only remove its own key' }]);
        expect(result.state.members.get('bob')!.inviteKeys).toEqual([other]);
    });
});

describe('a member leaving', () => {
    function joined(secondInvite: string | null = null) {
        const alice = new Member('alice', 'Alice');
        const bob = new Member('bob', 'Bob');
        const next = generateWriteKeyPair();
        const nextPublic = next.publicKey.toString('base64');
        const role = roleFor(ChatPrivileges.Member);
        const inviteKeys = [bob.writeKeyPublic, ...(secondInvite ? [secondInvite] : [])];
        const added = new MemberAddedOperation(
            alice.userTag,
            new GroupMemberRef(bob.userTag, bob.displayName, ChatPrivileges.Member, null, [], inviteKeys, ['bob-device', 'bob-phone']),
        );
        const builder = new LogBuilder()
            .add(alice, created(alice), createdKeys(alice))
            .add(alice, added, { invitesAdded: inviteKeys.map((publicKey) => ({ publicKey, role })) })
            .add(bob, new WriteKeyRegisteredOperation(bob.userTag, bob.writeKeyPublic, nextPublic), {
                keysAdded: [nextPublic],
                keysRemoved: [bob.writeKeyPublic],
            });

        return { bob, next, nextPublic, builder };
    }

    test('removes the member with their own key', async () => {
        const { bob, next, nextPublic, builder } = joined();
        const events = builder
            .add(bob, new MemberLeftOperation(bob.userTag, nextPublic), { keysRemoved: [nextPublic], outerKey: next })
            .build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.rejected).toEqual([]);
        expect(result.state.members.has('bob')).toBe(false);
        expect(result.state.removed.has('bob')).toBe(true);
    });

    test('removes the member while another of their keys is left', async () => {
        const other = generateWriteKeyPair().publicKey.toString('base64');
        const { bob, next, nextPublic, builder } = joined(other);
        const events = builder
            .add(bob, new MemberLeftOperation(bob.userTag, nextPublic), { keysRemoved: [nextPublic], outerKey: next })
            .build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.rejected).toEqual([]);
        expect(result.state.members.has('bob')).toBe(false);
        expect(result.state.removed.has('bob')).toBe(true);
    });

    test('rejects a member leaving with a key that is not the signing key', async () => {
        const other = generateWriteKeyPair().publicKey.toString('base64');
        const { bob, next, builder } = joined(other);
        const events = builder
            .add(bob, new MemberLeftOperation(bob.userTag, other), { keysRemoved: [other], outerKey: next })
            .build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.rejected).toEqual([{ version: 4, reason: 'a member may only leave with their own key' }]);
        expect(result.state.members.has('bob')).toBe(true);
    });

    test('rejects a member leaving with an invite key', async () => {
        const other = generateWriteKeyPair();
        const otherPublic = other.publicKey.toString('base64');
        const { bob, builder } = joined(otherPublic);
        const events = builder
            .add(bob, new MemberLeftOperation(bob.userTag, otherPublic), { keysRemoved: [otherPublic], outerKey: other })
            .build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.rejected).toEqual([{ version: 4, reason: 'an invite key may only register a write key' }]);
        expect(result.state.members.has('bob')).toBe(true);
    });
});

describe('the owner leaving', () => {
    function owned() {
        const alice = new Member('alice', 'Alice');
        const bob = new Member('bob', 'Bob');
        const builder = new LogBuilder()
            .add(alice, created(alice), createdKeys(alice))
            .add(alice, memberAdded(alice, bob), { invitesAdded: [invite(bob.writeKeyPublic)] });
        return { alice, bob, builder };
    }

    test('rejects the only owner leaving while others remain', async () => {
        const { alice, builder } = owned();
        const events = builder
            .add(alice, new MemberLeftOperation(alice.userTag, alice.writeKeyPublic), { keysRemoved: [alice.writeKeyPublic] })
            .build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.rejected).toEqual([{ version: 3, reason: 'the only owner must hand over before leaving' }]);
        expect(result.state.members.has('alice')).toBe(true);
    });

    test('accepts the owner leaving after handing over', async () => {
        const { alice, bob, builder } = owned();
        const events = builder
            .add(alice, privilegeChanged(alice, bob, ChatPrivileges.Owner), { rolesChanged: [invite(bob.writeKeyPublic, ChatPrivileges.Owner)] })
            .add(alice, new MemberLeftOperation(alice.userTag, alice.writeKeyPublic), { keysRemoved: [alice.writeKeyPublic] })
            .build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.rejected).toEqual([]);
        expect(result.state.members.has('alice')).toBe(false);
        expect(result.state.members.get('bob')!.privilege).toBe(ChatPrivileges.Owner);
    });
});

describe('closing a group', () => {
    function closable(bobPrivilege: ChatPrivileges) {
        const alice = new Member('alice', 'Alice');
        const bob = new Member('bob', 'Bob');
        const next = generateWriteKeyPair();
        const nextPublic = next.publicKey.toString('base64');
        const builder = new LogBuilder()
            .add(alice, created(alice), createdKeys(alice))
            .add(alice, memberAdded(alice, bob, bobPrivilege), { invitesAdded: [invite(bob.writeKeyPublic, bobPrivilege)] })
            .add(bob, new WriteKeyRegisteredOperation(bob.userTag, bob.writeKeyPublic, nextPublic), {
                keysAdded: [nextPublic],
                keysRemoved: [bob.writeKeyPublic],
            });
        return { alice, bob, next, builder };
    }

    test('the owner closing removes every member', async () => {
        const { alice, builder } = closable(ChatPrivileges.Member);
        const events = builder.add(alice, new GroupClosedOperation(alice.userTag)).build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.rejected).toEqual([]);
        expect(result.state.members.size).toBe(0);
        expect([...result.state.removed].sort()).toEqual(['alice', 'bob']);
    });

    test('an admin may close the group', async () => {
        const { bob, next, builder } = closable(ChatPrivileges.Admin);
        const events = builder.add(bob, new GroupClosedOperation(bob.userTag), { outerKey: next }).build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.rejected).toEqual([]);
        expect(result.state.members.size).toBe(0);
    });

    test('rejects a member closing the group', async () => {
        const { bob, next, builder } = closable(ChatPrivileges.Member);
        const events = builder.add(bob, new GroupClosedOperation(bob.userTag), { outerKey: next }).build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.rejected).toEqual([{ version: 4, reason: 'author is not an admin' }]);
        expect(result.state.members.size).toBe(2);
    });
});

describe('the group picture', () => {
    test('is set and removed by an owner', async () => {
        const alice = new Member('alice', 'Alice');
        const builder = new LogBuilder()
            .add(alice, created(alice), createdKeys(alice))
            .add(alice, new GroupPictureChangedOperation(alice.userTag, picture()));

        expect((await sut().replay(GROUP_ID, builder.build())).state.picture).toBe(picture());

        builder.add(alice, new GroupPictureChangedOperation(alice.userTag, null));

        const result = await sut().replay(GROUP_ID, builder.build());
        expect(result.rejected).toEqual([]);
        expect(result.state.picture).toBeNull();
    });

    test('keeps the old picture when a later one is unusable', async () => {
        const alice = new Member('alice', 'Alice');
        const events = new LogBuilder()
            .add(alice, created(alice), createdKeys(alice))
            .add(alice, new GroupPictureChangedOperation(alice.userTag, picture()))
            .add(alice, new GroupPictureChangedOperation(alice.userTag, jpeg(65535, 65535).toString('base64')))
            .build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.rejected).toEqual([{ version: 3, reason: 'operation is malformed' }]);
        expect(result.state.picture).toBe(picture());
    });

    test('cannot be changed by a member', async () => {
        const alice = new Member('alice', 'Alice');
        const bob = new Member('bob', 'Bob');
        const next = generateWriteKeyPair();
        const nextPublic = next.publicKey.toString('base64');
        const events = new LogBuilder()
            .add(alice, created(alice, bob), createdKeys(alice, bob))
            .add(bob, new WriteKeyRegisteredOperation(bob.userTag, bob.writeKeyPublic, nextPublic), {
                keysAdded: [nextPublic],
                keysRemoved: [bob.writeKeyPublic],
            })
            .add(bob, new GroupPictureChangedOperation(bob.userTag, picture()), { outerKey: next })
            .build();

        const result = await sut().replay(GROUP_ID, events);

        expect(result.rejected).toEqual([{ version: 3, reason: 'author is not an admin' }]);
        expect(result.state.picture).toBeNull();
    });
});
