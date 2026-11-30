import { describe, expect, test, vi } from 'vitest';
import { GroupService } from '#electron/Application/Services/Group/GroupService';
import { ReplayResult } from '#electron/Application/Contracts/Services/ILedgerReplayService';
import { Group } from '#electron/Domain/Entities/Group';
import { GroupLifecycle } from '#electron/Domain/Enums/GroupLifecycle';
import { LedgerOperationType } from '#electron/Domain/Enums/LedgerOperationType';
import { GroupChangeEvent } from '#electron/Domain/Events/GroupChangeEvent';
import { GroupMember } from '#electron/Domain/Projections/GroupMember';
import { GroupState } from '#electron/Domain/Projections/GroupState';
import { GroupPictureChangedOperation } from '#electron/Domain/Protocol/LedgerOperation';
import { Envelope, Payload, PayloadType } from '#electron/Domain/Protocol/Payload';
import { ChatPrivileges } from '#shared/Enums/ChatPrivileges';
import { DeliveryStatus } from '#shared/Enums/DeliveryStatus';
import { Result } from '#shared/Result/Result';
import { jpeg, picture } from '../../../Fixtures/GroupPictureFixture.js';

const GROUP_ID = '0199673a-3c1e-7c2b-9f2e-5d8b1a4c7e10';
const ALICE = '111111111111';
const ALICE_KEY = Buffer.from('alice-key').toString('base64');

function stateWith(privilege: ChatPrivileges, current: string | null = null) {
    const state = new GroupState(GROUP_ID);
    state.picture = current;
    state.headHash = Buffer.alloc(32, 5);
    state.members.set(ALICE, new GroupMember(ALICE, 'Alice', privilege, 1, [ALICE_KEY], [], ['alice-laptop']));
    state.members.set('bob', new GroupMember('bob', 'Bob', ChatPrivileges.Member, 1, ['bob-key'], [], ['bob-laptop']));
    return state;
}

function setup(group: Group, state = stateWith(ChatPrivileges.Owner), afterAppend?: GroupState, inviteOnly = false) {
    let current = state;
    const ledgerSyncService = { sync: vi.fn(async () => Result.success<ReplayResult>({ state: current, rejected: [], verified: [], halted: null, stalledAt: null })) };
    const ledgerWriter = {
        append: vi.fn(async () => {
            if (afterAppend) current = afterAppend;
            return Result.success();
        }),
    };
    const eventRepository = {
        appendEvent: vi.fn(async (_event: GroupChangeEvent) => undefined),
        deleteEvent: vi.fn(async (_id: string) => undefined),
    };
    const encrypted = new Map<string, Payload>();
    const sessionManager = {
        encrypt: vi.fn(async (envelope: Envelope<Payload>, connectionId: string) => {
            encrypted.set(connectionId, envelope.payloads[0]);
            return 'cipher';
        }),
    };

    const sut = new GroupService(
        { get: async () => group } as never,
        { getWriteKey: async () => ({ isInvite: inviteOnly, publicKey: Buffer.from('alice-key') }), getEpochKeys: async () => [] } as never,
        { get: async () => ({ userTag: ALICE, avatarKey: null }) } as never,
        { get: async () => ({ connectionId: 'alice-laptop' }) } as never,
        { getChatWithMembers: async () => ({ members: [] }) } as never,
        ledgerWriter as never,
        {} as never,
        ledgerSyncService as never,
        eventRepository as never,
        sessionManager as never,
        { sendMessage: async () => DeliveryStatus.Sent } as never,
        { isDestroyed: () => false, webContents: { send: vi.fn() } } as never,
    );

    return { sut, ledgerWriter, eventRepository, encrypted };
}

const active = () => new Group(GROUP_ID, GroupLifecycle.Active);
const change = (value: string | null) => new GroupChangeEvent('event-1', GROUP_ID, new GroupPictureChangedOperation(ALICE, value), {}, new Date(1));

describe('changing the group picture', () => {
    test.each([
        [ChatPrivileges.Owner, picture()],
        [ChatPrivileges.Admin, picture()],
        [ChatPrivileges.Admin, null],
    ])('privilege %s queues the change', async (privilege, value) => {
        const { sut, eventRepository } = setup(active(), stateWith(privilege));

        expect((await sut.setGroupPicture(GROUP_ID, value)).success).toBe(true);

        const operation = eventRepository.appendEvent.mock.calls[0][0].operation as GroupPictureChangedOperation;
        expect(operation.type).toBe(LedgerOperationType.GroupPictureChanged);
        expect(operation.picture).toBe(value);
    });

    test.each([
        ['a member', () => setup(active(), stateWith(ChatPrivileges.Member)), picture()],
        ['a device holding only an invite key', () => setup(active(), undefined, undefined, true), picture()],
        ['a draft', () => setup(new Group(GROUP_ID, GroupLifecycle.Draft)), picture()],
        ['a group that was left', () => setup(new Group(GROUP_ID, GroupLifecycle.Left)), picture()],
        ['an unusable picture', () => setup(active()), jpeg(512, 512).toString('base64')],
    ])('refuses %s', async (_, create, value) => {
        const { sut, eventRepository } = create();

        expect((await sut.setGroupPicture(GROUP_ID, value)).success).toBe(false);
        expect(eventRepository.appendEvent).not.toHaveBeenCalled();
    });
});

describe('delivering a group picture', () => {
    test.each([
        ['a new picture', null, picture()],
        ['a removal', picture(), null],
    ])('writes %s, tells the other devices and clears it', async (_, before, after) => {
        const { sut, ledgerWriter, encrypted, eventRepository } = setup(
            active(),
            stateWith(ChatPrivileges.Owner, before),
            stateWith(ChatPrivileges.Owner, after),
        );

        expect(await sut.deliverChange(change(after))).toBe(true);

        expect(ledgerWriter.append).toHaveBeenCalledOnce();
        expect(encrypted.get('bob-laptop')?.type).toBe(PayloadType.GroupUpdated);
        expect(eventRepository.deleteEvent).toHaveBeenCalledWith('event-1');
    });

    test('does not write a picture that is already set', async () => {
        const { sut, ledgerWriter } = setup(active(), stateWith(ChatPrivileges.Owner, picture()));

        expect(await sut.deliverChange(change(picture()))).toBe(true);
        expect(ledgerWriter.append).not.toHaveBeenCalled();
    });

    test('drops a change queued by someone who has since been demoted', async () => {
        const { sut, ledgerWriter, eventRepository } = setup(active(), stateWith(ChatPrivileges.Member));

        expect(await sut.deliverChange(change(picture()))).toBe(true);

        expect(ledgerWriter.append).not.toHaveBeenCalled();
        expect(eventRepository.deleteEvent).toHaveBeenCalledWith('event-1');
    });
});
