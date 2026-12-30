import { describe, expect, test, vi } from 'vitest';
import { ChatMessageHandler } from '#electron/Infrastructure/Signal/Messaging/Handlers/ChatMessageHandler';
import { PayloadOutcome } from '#electron/Infrastructure/Signal/Messaging/Handlers/IPayloadHandler';
import { ReplayResult } from '#electron/Application/Contracts/Services/ILedgerReplayService';
import { Group } from '#electron/Domain/Entities/Group';
import { GroupLifecycle } from '#electron/Domain/Enums/GroupLifecycle';
import { GroupMember } from '#electron/Domain/Projections/GroupMember';
import { GroupState } from '#electron/Domain/Projections/GroupState';
import { DirectMessagePayload, GroupMessagePayload } from '#electron/Domain/Protocol/Payload';
import { ChatPrivileges } from '#shared/Enums/ChatPrivileges';
import { ErrorMessage } from '#shared/Result/ErrorMessage';
import { Result } from '#shared/Result/Result';

const CHAT_ID = '0199673a-3c1e-7c2b-9f2e-5d8b1a4c7e10';
const DIRECT_CHAT_ID = '3f2b8c1d9e4a7b6c5d0e1f2a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e';

const groupMessage = () => new GroupMessagePayload('msg-1', CHAT_ID, 'hi', [], 'token', new Date(1));
const directMessage = () => new DirectMessagePayload('msg-1', DIRECT_CHAT_ID, ['alice', 'bob'], 'hi', [], 'token', new Date(1));

function stateWith(...devices: string[]) {
    const state = new GroupState(CHAT_ID);
    state.members.set('member', new GroupMember('member', 'Member', ChatPrivileges.Member, 1, [], [], devices));
    return state;
}

interface Setup {
    group?: boolean;
    lifecycle?: GroupLifecycle;
    memberDevices?: string[];
    ownDevices?: string[];
    sync?: Result<ReplayResult>;
    stored?: boolean;
    friendTag?: string | null;
    verifiedAs?: string | null;
    chatWith?: string;
    muted?: boolean;
}

function setup({
    group = true,
    lifecycle = GroupLifecycle.Active,
    memberDevices = ['bob-laptop'],
    ownDevices = ['alice-phone'],
    sync = replayed(stateWith()),
    stored = false,
    friendTag = 'bob',
    verifiedAs = null,
    chatWith = 'bob',
    muted = false,
}: Setup = {}) {
    const chat = { id: CHAT_ID, members: [{ userTag: chatWith, devices: memberDevices }] };
    const friend = friendTag ? { id: friendTag, connectionIds: [{ connectionId: 'bob-laptop' }] } : null;
    const deviceVerifier = { verify: vi.fn(async () => (verifiedAs ? { userTag: verifiedAs, removed: false } : null)) };
    const chatStore = {
        hasMessage: vi.fn(async () => stored),
        getChat: vi.fn(async () => chat),
        getChatWithMembers: vi.fn(async () => chat),
        markListed: vi.fn(async () => undefined),
        storeMessage: vi.fn(async () => undefined),
    };
    const ledgerSyncService = { sync: vi.fn(async () => sync) };
    const notificationService = { notifyMessage: vi.fn(async () => undefined) };
    const windowSend = vi.fn();

    const userRepository = { get: async () => ({ userTag: 'alice', connectionIds: ownDevices.map((connectionId) => ({ connectionId })) }) };
    const groupRepository = { get: async () => (group ? new Group(CHAT_ID, lifecycle) : null) };

    const mediaService = { get: vi.fn(async () => []) };

    const sut = new ChatMessageHandler(
        chatStore as never,
        { store: vi.fn() } as never,
        mediaService as never,
        { getById: async () => friend } as never,
        userRepository as never,
        { dispatch: windowSend } as never,
        notificationService as never,
        groupRepository as never,
        ledgerSyncService as never,
        { getIdentityKey: async () => 'identity' } as never,
        deviceVerifier as never,
        { get: async () => null } as never,
        { get: async () => (muted ? { chatId: CHAT_ID, muted } : null) } as never,
    );

    return { sut, chatStore, mediaService, ledgerSyncService, notificationService, windowSend, deviceVerifier };
}

function replayed(state: GroupState, halted = false, stalledAt: number | null = null) {
    return Result.success<ReplayResult>({ state, rejected: [], verified: [], halted: halted ? { version: 1, reason: 'bad' } : null, stalledAt });
}

describe('accepting a group message', () => {
    test('accepts a device of a member without syncing', async () => {
        const { sut, chatStore, ledgerSyncService } = setup();

        await sut.handlePayload('bob-laptop', groupMessage());

        expect(chatStore.storeMessage).toHaveBeenCalledOnce();
        expect(ledgerSyncService.sync).not.toHaveBeenCalled();
    });

    test('accepts this user\'s other device without syncing', async () => {
        const { sut, chatStore, ledgerSyncService } = setup();

        await sut.handlePayload('alice-phone', groupMessage());

        expect(chatStore.storeMessage).toHaveBeenCalledOnce();
        expect(ledgerSyncService.sync).not.toHaveBeenCalled();
    });

    test('syncs once and accepts a member this device did not know yet', async () => {
        const { sut, chatStore, ledgerSyncService } = setup({ sync: replayed(stateWith('carol-laptop')) });

        await sut.handlePayload('carol-laptop', groupMessage());

        expect(ledgerSyncService.sync).toHaveBeenCalledOnce();
        expect(chatStore.storeMessage).toHaveBeenCalledOnce();
    });

    test('drops a sender who is not in the group after syncing', async () => {
        const { sut, chatStore } = setup({ sync: replayed(stateWith('bob-laptop')) });

        await sut.handlePayload('mallory-laptop', groupMessage());

        expect(chatStore.storeMessage).not.toHaveBeenCalled();
    });

    test.each([
        ['the ledger cannot be reached', Result.fail<ReplayResult>(new ErrorMessage('ApiError', 'offline'))],
        ['the log halted', replayed(stateWith('carol-laptop'), true)],
        ['the log stalled', replayed(stateWith('carol-laptop'), false, 2)],
    ])('drops an unknown sender when %s', async (_name, sync) => {
        const { sut, chatStore } = setup({ sync });

        await sut.handlePayload('carol-laptop', groupMessage());

        expect(chatStore.storeMessage).not.toHaveBeenCalled();
    });

    test('drops anything for a group this user was removed from, without syncing', async () => {
        const { sut, chatStore, ledgerSyncService } = setup({ lifecycle: GroupLifecycle.Left });

        await sut.handlePayload('bob-laptop', groupMessage());

        expect(chatStore.storeMessage).not.toHaveBeenCalled();
        expect(ledgerSyncService.sync).not.toHaveBeenCalled();
    });


    test('waits for a group message whose group is not known yet', async () => {
        const { sut, chatStore, ledgerSyncService } = setup({ group: false });

        const outcome = await sut.handlePayload('bob-laptop', groupMessage());

        expect(outcome).toBe(PayloadOutcome.Waiting);
        expect(chatStore.getChat).not.toHaveBeenCalled();
        expect(chatStore.storeMessage).not.toHaveBeenCalled();
        expect(ledgerSyncService.sync).not.toHaveBeenCalled();
    });
});

describe('notifying about a message', () => {
    test.each([
        ['a group', true],
        ['a direct chat', false],
    ])('stays silent in %s when this user sent it from another device, but still shows the message', async (_name, group) => {
        const { sut, chatStore, notificationService, windowSend } = setup({ group });

        await sut.handlePayload('alice-phone', (group ? groupMessage() : directMessage()));

        expect(notificationService.notifyMessage).not.toHaveBeenCalled();
        expect(chatStore.storeMessage).toHaveBeenCalledOnce();
        expect(windowSend).toHaveBeenCalledWith('eventMessage', expect.objectContaining({ kind: 'message' }));
    });

    test.each([
        ['a group', true],
        ['a direct chat', false],
    ])('notifies in %s when someone else sent it', async (_name, group) => {
        const { sut, notificationService } = setup({ group });

        await sut.handlePayload('bob-laptop', (group ? groupMessage() : directMessage()));

        expect(notificationService.notifyMessage).toHaveBeenCalledOnce();
    });

    test('stays quiet in a muted chat', async () => {
        const { sut, notificationService } = setup({ muted: true });

        await sut.handlePayload('bob-laptop', groupMessage());

        expect(notificationService.notifyMessage).not.toHaveBeenCalled();
    });
});

describe('a message that is already stored', () => {
    test.each([
        ['group', groupMessage],
        ['direct', directMessage],
    ])('a %s message is handled without downloading, saving, showing or notifying it again', async (_, message) => {
        const { sut, chatStore, mediaService, ledgerSyncService, notificationService, windowSend } = setup({ stored: true });

        const outcome = await sut.handlePayload('bob-laptop', message());

        expect(outcome).toBe(PayloadOutcome.Handled);
        expect(chatStore.hasMessage).toHaveBeenCalledWith('msg-1');
        expect(mediaService.get).not.toHaveBeenCalled();
        expect(ledgerSyncService.sync).not.toHaveBeenCalled();
        expect(chatStore.storeMessage).not.toHaveBeenCalled();
        expect(windowSend).not.toHaveBeenCalled();
        expect(notificationService.notifyMessage).not.toHaveBeenCalled();
    });
});

describe('accepting a direct message', () => {
    test('accepts a known device of the friend without checking its chain', async () => {
        const { sut, chatStore, ledgerSyncService, deviceVerifier } = setup({ group: false });

        await sut.handlePayload('bob-laptop', directMessage());

        expect(chatStore.storeMessage).toHaveBeenCalledOnce();
        expect(deviceVerifier.verify).not.toHaveBeenCalled();
        expect(ledgerSyncService.sync).not.toHaveBeenCalled();
    });

    test('accepts a new device that verifies as the friend', async () => {
        const { sut, chatStore } = setup({ group: false, verifiedAs: 'bob' });

        await sut.handlePayload('bob-phone', directMessage());

        expect(chatStore.storeMessage).toHaveBeenCalledOnce();
    });

    test('drops a device that is not the friend, and lets the inbox delete it', async () => {
        const { sut, chatStore } = setup({ group: false, verifiedAs: 'mallory' });

        const outcome = await sut.handlePayload('mallory-laptop', directMessage());

        expect(outcome).toBe(PayloadOutcome.Handled);
        expect(chatStore.storeMessage).not.toHaveBeenCalled();
    });

    test('drops a message for someone who is not a friend', async () => {
        const { sut, chatStore } = setup({ group: false, friendTag: null });

        const outcome = await sut.handlePayload('bob-laptop', directMessage());

        expect(outcome).toBe(PayloadOutcome.Handled);
        expect(chatStore.storeMessage).not.toHaveBeenCalled();
    });

    test('drops a message aimed at a chat with someone else', async () => {
        const { sut, chatStore } = setup({ group: false, chatWith: 'carol' });

        await sut.handlePayload('bob-laptop', directMessage());

        expect(chatStore.storeMessage).not.toHaveBeenCalled();
    });
});
