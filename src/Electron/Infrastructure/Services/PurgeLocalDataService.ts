import { IPurgeLocalData } from '#electron/Application/Contracts/Services/IPurgeLocalData';
import { IChatStore } from '#electron/Application/Contracts/Repositories/IChatStore';
import { IGroupKeyRepository } from '#electron/Application/Contracts/Repositories/IGroupKeyRepository';
import { IGroupRepository } from '#electron/Application/Contracts/Repositories/IGroupRepository';
import { ILedgerLogRepository } from '#electron/Application/Contracts/Repositories/ILedgerLogRepository';
import { IPrivateTokenRepository } from '#electron/Application/Contracts/Repositories/IPrivateTokenRepository';
import { IProfileCacheRepository } from '#electron/Application/Contracts/Repositories/IProfileCacheRepository';
import { IDeviceRepository } from '#electron/Application/Contracts/Repositories/IDeviceRepository';
import { IAccountStoreStateRepository } from '#electron/Application/Contracts/Repositories/IAccountStoreStateRepository';
import { IFriendRepository } from '#electron/Application/Contracts/Repositories/IFriendRepository';
import { IFriendRequestRepository } from '#electron/Application/Contracts/Repositories/IFriendRequestRepository';
import { IChatSettingRepository } from '#electron/Application/Contracts/Repositories/IChatSettingRepository';
import { IUserRepository } from '#electron/Application/Contracts/Repositories/IUserRepository';
import { IMediaStore } from '#electron/Application/Contracts/Repositories/IMediaStore';
import { IProtocolStore } from '../Interfaces/IProtocolStore.js';
import { IOutboxRepository } from '../Interfaces/IOutboxRepository.js';
import { IInboxRepository } from '../Interfaces/IInboxRepository.js';
import { ISettingsRegistry } from '#electron/Application/Contracts/Services/ISettingsRegistry';
import { ILedgerReplayService } from '#electron/Application/Contracts/Services/ILedgerReplayService';
import { ILedgerWriter } from '#electron/Application/Contracts/Services/ILedgerWriter';
import { Group } from '#electron/Domain/Entities/Group';
import { GroupLifecycle } from '#electron/Domain/Enums/GroupLifecycle';
import { DeviceLeftOperation, PrivilegeChangedOperation } from '#electron/Domain/Protocol/LedgerOperation';
import { successorFor } from '#electron/Domain/Services/GroupSuccession';
import { ChatPrivileges } from '#shared/Enums/ChatPrivileges';

const LEAVE_GROUPS_TIMEOUT_MS = 5_000;

export class PurgeLocalDataService implements IPurgeLocalData {
    constructor(
        private readonly userRepository: IUserRepository,
        private readonly deviceRepository: IDeviceRepository,
        private readonly accountStoreStateRepository: IAccountStoreStateRepository,
        private readonly friendRepository: IFriendRepository,
        private readonly chatStore: IChatStore,
        private readonly protocolStore: IProtocolStore,
        private readonly settingsRegistry: ISettingsRegistry,
        private readonly groupKeyRepository: IGroupKeyRepository,
        private readonly groupRepository: IGroupRepository,
        private readonly ledgerLogRepository: ILedgerLogRepository,
        private readonly privateTokenRepository: IPrivateTokenRepository,
        private readonly eventRepository: IOutboxRepository,
        private readonly inboxRepository: IInboxRepository,
        private readonly mediaStore: IMediaStore,
        private readonly ledgerWriter: ILedgerWriter,
        private readonly ledgerReplayService: ILedgerReplayService,
        private readonly friendRequestRepository: IFriendRequestRepository,
        private readonly profileCacheRepository: IProfileCacheRepository,
        private readonly chatSettingRepository: IChatSettingRepository,
    ) { }

    public async purgeLocalData(): Promise<void> {

        await this.leaveGroups();

        await this.userRepository.delete();
        await this.deviceRepository.delete();
        await this.accountStoreStateRepository.delete();
        await this.friendRepository.deleteAll();
        await this.friendRequestRepository.deleteAll();
        await this.chatStore.clear();
        await this.protocolStore.deleteAll();
        await this.ledgerLogRepository.deleteAll();
        await this.groupRepository.deleteAll();
        await this.groupKeyRepository.deleteAll();
        await this.privateTokenRepository.deleteAll();
        await this.profileCacheRepository.deleteAll();
        await this.chatSettingRepository.deleteAll();
        await this.eventRepository.deleteAll();
        await this.inboxRepository.deleteAll();
        await this.mediaStore.clear();

        // Device-scoped settings (theme, window prefs) deliberately survive logout.
        for (const settings of this.settingsRegistry.accountScoped()) {
            await settings.delete();
        }

    }

    private async leaveGroups(): Promise<void> {
        try {
            const groupIds = await this.groupRepository.getIds();
            if (groupIds.length === 0) return;

            const device = await this.deviceRepository.get();
            if (device === null) return;

            const { userTag } = await this.userRepository.get(true);
            let timer: NodeJS.Timeout | undefined;
            const timeout = new Promise((resolve) => {
                timer = setTimeout(resolve, LEAVE_GROUPS_TIMEOUT_MS);
            });

            await Promise.race([
                Promise.allSettled(groupIds.map((groupId) => this.leaveGroup(groupId, userTag, device.connectionId))),
                timeout,
            ]);
            clearTimeout(timer);
        } catch (error) {
            console.error('PurgeLocalDataService: could not remove this device from its groups', error);
        }
    }

    private async leaveGroup(groupId: string, userTag: string, connectionId: string): Promise<void> {
        const group = await this.groupRepository.get(groupId);
        if (group?.lifecycle !== GroupLifecycle.Active) return;

        const writeKey = await this.groupKeyRepository.getWriteKey(groupId);
        if (!writeKey || writeKey.isInvite) return;

        const writeKeyPublic = writeKey.publicKey.toString('base64');

        if (!(await this.handOver(group, userTag, writeKeyPublic))) {
            console.warn(`PurgeLocalDataService: kept this device's key in group ${groupId}, ownership could not be handed over`);
            return;
        }

        const operation = new DeviceLeftOperation(userTag, writeKeyPublic, connectionId);
        const result = await this.ledgerWriter.appendDeviceLeft(groupId, operation);

        if (!result.success) console.warn(`PurgeLocalDataService: could not leave group ${groupId}: ${result.errorMessage.message}`);
    }

    private async handOver(group: Group, userTag: string, writeKeyPublic: string): Promise<boolean> {
        const events = await this.ledgerLogRepository.getAll(group.groupId);
        const { state, halted, stalledAt } = await this.ledgerReplayService.replay(group.groupId, events);

        if (halted !== null || stalledAt !== null || !state.members.has(userTag)) return group.privilege !== ChatPrivileges.Owner;

        const successor = successorFor(state, userTag, writeKeyPublic);
        if (!successor) return true;

        const operation = new PrivilegeChangedOperation(userTag, successor.userTag, ChatPrivileges.Owner);
        const result = await this.ledgerWriter.appendHandOver(group.groupId, operation, state);

        return result.success;
    }
}
