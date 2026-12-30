import { describe, expect, test, vi } from 'vitest';
import { PurgeLocalDataService } from '../../../../../src/Electron/Infrastructure/Services/PurgeLocalDataService.js';
import { Group } from '../../../../../src/Electron/Domain/Entities/Group.js';
import { GroupLifecycle } from '../../../../../src/Electron/Domain/Enums/GroupLifecycle.js';
import { LedgerOperationType } from '../../../../../src/Electron/Domain/Enums/LedgerOperationType.js';
import { GroupMember } from '../../../../../src/Electron/Domain/Projections/GroupMember.js';
import { GroupState } from '../../../../../src/Electron/Domain/Projections/GroupState.js';
import { DeviceLeftOperation, PrivilegeChangedOperation } from '../../../../../src/Electron/Domain/Protocol/LedgerOperation.js';
import { ChatPrivileges } from '../../../../../src/Shared/Enums/ChatPrivileges.js';
import { ErrorMessage } from '../../../../../src/Shared/Result/ErrorMessage.js';
import { Result } from '../../../../../src/Shared/Result/Result.js';

const cleared = () => ({ delete: vi.fn(), deleteAll: vi.fn(), clear: vi.fn() });
const GROUP_A = '0199673a-3c1e-7c2b-9f2e-5d8b1a4c7e10';
const GROUP_B = '0199673a-3c1e-7c2b-9f2e-5d8b1a4c7e11';

interface Setup {
    groups?: Record<string, GroupLifecycle>;
    isInvite?: boolean;
    append?: () => Promise<Result<void>>;
    device?: { connectionId: string } | null;
    privilege?: ChatPrivileges;
    state?: GroupState;
    halted?: { version: number; reason: string } | null;
    stalledAt?: number | null;
    handOver?: () => Promise<Result<void>>;
}

function stateWith(alice: ChatPrivileges | null, bob: ChatPrivileges = ChatPrivileges.Member) {
    const state = new GroupState(GROUP_A);
    if (alice !== null) state.members.set('alice', new GroupMember('alice', 'Alice', alice, 1, [Buffer.from('alice-key').toString('base64')]));
    state.members.set('bob', new GroupMember('bob', 'Bob', bob, 2, ['bob-key']));
    return state;
}

function setup({
    groups = {},
    isInvite = false,
    append = async () => Result.success(),
    device = { connectionId: 'alice-laptop' },
    privilege = ChatPrivileges.Member,
    state = stateWith(ChatPrivileges.Member, ChatPrivileges.Owner),
    halted = null,
    stalledAt = null,
    handOver = async () => Result.success(),
}: Setup = {}) {
    const order: string[] = [];
    const eventRepository = cleared();
    const inboxRepository = cleared();
    const mediaStore = cleared();
    const friendRequestRepository = cleared();
    const profileCacheRepository = cleared();
    const groupKeyRepository = {
        ...cleared(),
        deleteAll: vi.fn(async () => void order.push('wipe')),
        getWriteKey: vi.fn(async () => ({ publicKey: Buffer.from('alice-key'), isInvite })),
    };
    const groupRepository = {
        ...cleared(),
        getIds: vi.fn(async () => Object.keys(groups)),
        get: vi.fn(async (groupId: string) => Object.assign(new Group(groupId, groups[groupId]), { privilege })),
    };
    const ledgerWriter = {
        appendHandOver: vi.fn(async (_groupId: string, _operation: PrivilegeChangedOperation, _state: GroupState) => {
            order.push('hand over');
            return handOver();
        }),
        appendDeviceLeft: vi.fn(async (_groupId: string, _operation: DeviceLeftOperation) => {
            order.push('leave');
            return append();
        }),
    };

    const sut = new PurgeLocalDataService(
        { ...cleared(), get: vi.fn(async () => ({ userTag: 'alice' })) } as never,
        { ...cleared(), get: vi.fn(async () => device) } as never,
        cleared() as never,
        cleared() as never,
        cleared() as never,
        cleared() as never,
        { accountScoped: () => [] } as never,
        groupKeyRepository as never,
        groupRepository as never,
        { ...cleared(), getAll: vi.fn(async () => []) } as never,
        cleared() as never,
        eventRepository as never,
        inboxRepository as never,
        mediaStore as never,
        ledgerWriter as never,
        { replay: vi.fn(async () => ({ state, rejected: [], verified: [], halted, stalledAt })) } as never,
        friendRequestRepository as never,
        profileCacheRepository as never,
        cleared() as never,
    );

    return { sut, order, eventRepository, inboxRepository, mediaStore, profileCacheRepository, friendRequestRepository, groupKeyRepository, ledgerWriter };
}

describe('purging local data', () => {
    test('clears the outbox, stored media and avatars along with the account data', async () => {
        const { sut, eventRepository, mediaStore, profileCacheRepository } = setup();

        await sut.purgeLocalData();

        expect(eventRepository.deleteAll).toHaveBeenCalledOnce();
        expect(mediaStore.clear).toHaveBeenCalledOnce();
        expect(profileCacheRepository.deleteAll).toHaveBeenCalledOnce();
    });

    test('clears the friend requests', async () => {
        const { sut, friendRequestRepository } = setup();

        await sut.purgeLocalData();

        expect(friendRequestRepository.deleteAll).toHaveBeenCalledOnce();
    });

    test('clears the inbox', async () => {
        const { sut, inboxRepository } = setup();

        await sut.purgeLocalData();

        expect(inboxRepository.deleteAll).toHaveBeenCalledOnce();
    });

    test('removes this device from every active group before wiping its keys', async () => {
        const { sut, order, ledgerWriter } = setup({ groups: { [GROUP_A]: GroupLifecycle.Active, [GROUP_B]: GroupLifecycle.Active } });

        await sut.purgeLocalData();

        expect(order).toEqual(['leave', 'leave', 'wipe']);
        const [groupId, operation] = ledgerWriter.appendDeviceLeft.mock.calls[0];
        expect(groupId).toBe(GROUP_A);
        expect(operation.type).toBe(LedgerOperationType.DeviceLeft);
        expect(operation.authorTag).toBe('alice');
        expect(operation.connectionId).toBe('alice-laptop');
        expect(operation.writeKeyPublic).toBe(Buffer.from('alice-key').toString('base64'));
    });

    test.each([GroupLifecycle.Draft, GroupLifecycle.Left])('skips a group in lifecycle %s', async (lifecycle) => {
        const { sut, ledgerWriter } = setup({ groups: { [GROUP_A]: lifecycle } });

        await sut.purgeLocalData();

        expect(ledgerWriter.appendDeviceLeft).not.toHaveBeenCalled();
    });

    test('skips a device that only holds an invite key', async () => {
        const { sut, ledgerWriter } = setup({ groups: { [GROUP_A]: GroupLifecycle.Active }, isInvite: true });

        await sut.purgeLocalData();

        expect(ledgerWriter.appendDeviceLeft).not.toHaveBeenCalled();
    });

    test('still wipes when the ledger refuses or fails', async () => {
        const { sut, groupKeyRepository } = setup({
            groups: { [GROUP_A]: GroupLifecycle.Active },
            append: async () => Result.fail(new ErrorMessage('ApiError', 'offline')),
        });

        await sut.purgeLocalData();

        expect(groupKeyRepository.deleteAll).toHaveBeenCalledOnce();
    });

    test('still wipes when leaving throws', async () => {
        const { sut, groupKeyRepository } = setup({
            groups: { [GROUP_A]: GroupLifecycle.Active },
            append: async () => {
                throw new Error('boom');
            },
        });

        await sut.purgeLocalData();

        expect(groupKeyRepository.deleteAll).toHaveBeenCalledOnce();
    });

    test('does not wait on a hung ledger forever', async () => {
        vi.useFakeTimers();
        try {
            const { sut, groupKeyRepository } = setup({
                groups: { [GROUP_A]: GroupLifecycle.Active },
                append: () => new Promise(() => undefined),
            });

            const purge = sut.purgeLocalData();
            await vi.advanceTimersByTimeAsync(5_000);
            await purge;

            expect(groupKeyRepository.deleteAll).toHaveBeenCalledOnce();
        } finally {
            vi.useRealTimers();
        }
    });

    test('wipes without a device row', async () => {
        const { sut, ledgerWriter, groupKeyRepository } = setup({ groups: { [GROUP_A]: GroupLifecycle.Active }, device: null });

        await sut.purgeLocalData();

        expect(ledgerWriter.appendDeviceLeft).not.toHaveBeenCalled();
        expect(groupKeyRepository.deleteAll).toHaveBeenCalledOnce();
    });
});

describe('handing over ownership before leaving', () => {
    const groups = { [GROUP_A]: GroupLifecycle.Active };
    const privilege = ChatPrivileges.Owner;

    test('promotes a successor before the only owner removes their last device', async () => {
        const state = stateWith(ChatPrivileges.Owner);
        const { sut, order, ledgerWriter } = setup({ groups, privilege, state });

        await sut.purgeLocalData();

        expect(order).toEqual(['hand over', 'leave', 'wipe']);
        const [groupId, operation, handOverState] = ledgerWriter.appendHandOver.mock.calls[0];
        expect(groupId).toBe(GROUP_A);
        expect(operation.authorTag).toBe('alice');
        expect(operation.userTag).toBe('bob');
        expect(operation.privilege).toBe(ChatPrivileges.Owner);
        expect(handOverState).toBe(state);
    });

    test('leaves without a promotion when another owner remains', async () => {
        const { sut, order } = setup({ groups, privilege, state: stateWith(ChatPrivileges.Owner, ChatPrivileges.Owner) });

        await sut.purgeLocalData();

        expect(order).toEqual(['leave', 'wipe']);
    });

    test('keeps its key in the group but still wipes when the promotion fails', async () => {
        const { sut, order } = setup({
            groups,
            privilege,
            state: stateWith(ChatPrivileges.Owner),
            handOver: async () => Result.fail(new ErrorMessage('Conflict', 'stale')),
        });

        await sut.purgeLocalData();

        expect(order).toEqual(['hand over', 'wipe']);
    });

    test.each([
        ['halted', { halted: { version: 2, reason: 'broken' } }],
        ['stalled', { stalledAt: 2 }],
        ['not listing this member', { state: stateWith(null) }],
    ])('with a log that is %s, an owner keeps their key and a member still leaves', async (_, log) => {
        const owner = setup({ groups, state: stateWith(ChatPrivileges.Owner), ...log, privilege: ChatPrivileges.Owner });
        const member = setup({ groups, state: stateWith(ChatPrivileges.Member), ...log, privilege: ChatPrivileges.Member });

        await owner.sut.purgeLocalData();
        await member.sut.purgeLocalData();

        expect(owner.order).toEqual(['wipe']);
        expect(member.order).toEqual(['leave', 'wipe']);
    });

    test('does not leave or block the wipe when the promotion hangs', async () => {
        vi.useFakeTimers();
        try {
            const { sut, order } = setup({
                groups,
                privilege,
                state: stateWith(ChatPrivileges.Owner),
                handOver: () => new Promise(() => undefined),
            });

            const purge = sut.purgeLocalData();
            await vi.advanceTimersByTimeAsync(5_000);
            await purge;

            expect(order).toEqual(['hand over', 'wipe']);
        } finally {
            vi.useRealTimers();
        }
    });
});
