import { describe, expect, test, vi } from 'vitest';
import { DeliveryStatusHandler } from '#electron/Infrastructure/Signal/Messaging/Handlers/DeliveryStatusHandler';
import { ReplayResult } from '#electron/Application/Contracts/Services/ILedgerReplayService';
import { Group } from '#electron/Domain/Entities/Group';
import { GroupLifecycle } from '#electron/Domain/Enums/GroupLifecycle';
import { GroupState } from '#electron/Domain/Projections/GroupState';
import { DeliveryStatusPayload } from '#electron/Domain/Protocol/Payload';
import { DeliveryStatus } from '#shared/Enums/DeliveryStatus';
import { Result } from '#shared/Result/Result';

const CHAT_ID = '0199673a-3c1e-7c2b-9f2e-5d8b1a4c7e10';

const readStatus = () => new DeliveryStatusPayload(CHAT_ID, ['msg-1'], DeliveryStatus.Read, []);

function setup() {
    const chat = { id: CHAT_ID, members: [{ devices: ['bob-laptop'] }] };
    const chatStore = {
        getChat: vi.fn(async () => chat),
        getChatWithMembers: vi.fn(async () => chat),
        updateDeliveryStatus: vi.fn(async () => undefined),
    };
    const sync = Result.success<ReplayResult>({ state: new GroupState(CHAT_ID), rejected: [], verified: [], halted: null, stalledAt: null });
    const ledgerSyncService = { sync: vi.fn(async () => sync) };
    const userRepository = { get: async () => ({ userTag: 'alice', connectionIds: [{ connectionId: 'alice-phone' }] }) };
    const groupRepository = { get: async () => new Group(CHAT_ID, GroupLifecycle.Active) };

    const sut = new DeliveryStatusHandler(
        chatStore as never,
        { webContents: { send: vi.fn() } } as never,
        groupRepository as never,
        ledgerSyncService as never,
        userRepository as never,
    );

    return { sut, chatStore };
}

describe('accepting a group delivery status', () => {
    test('drops a delivery status from someone outside the group', async () => {
        const { sut, chatStore } = setup();

        await sut.handlePayload('mallory-laptop', readStatus());

        expect(chatStore.updateDeliveryStatus).not.toHaveBeenCalled();
    });

    test('accepts a delivery status from a member', async () => {
        const { sut, chatStore } = setup();

        await sut.handlePayload('bob-laptop', readStatus());

        expect(chatStore.updateDeliveryStatus).toHaveBeenCalledOnce();
    });
});
