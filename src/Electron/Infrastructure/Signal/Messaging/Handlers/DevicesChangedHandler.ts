import { IDeviceProvider } from '#electron/Application/Contracts/Providers/IDeviceProvider';
import { IDeviceRepository } from '#electron/Application/Contracts/Repositories/IDeviceRepository';
import { IFriendRepository } from '#electron/Application/Contracts/Repositories/IFriendRepository';
import { IUserRepository } from '#electron/Application/Contracts/Repositories/IUserRepository';
import { IDeviceVerifier } from '#electron/Application/Contracts/Services/IDeviceVerifier';
import { IRendererEventDispatcher } from '#electron/Application/Contracts/Services/IRendererEventDispatcher';
import { ISessionManager } from '#electron/Application/Contracts/Services/ISessionManager';
import { FriendConnectionId } from '#electron/Domain/Entities/FriendConnectionId';
import { DevicesChangedPayload } from '#electron/Domain/Protocol/Payload';
import { IPayloadHandler, PayloadOutcome } from './IPayloadHandler.js';

export class DevicesChangedHandler implements IPayloadHandler<DevicesChangedPayload> {
    constructor(
        private readonly sessionManager: ISessionManager,
        private readonly deviceVerifier: IDeviceVerifier,
        private readonly deviceProvider: IDeviceProvider,
        private readonly deviceRepository: IDeviceRepository,
        private readonly userRepository: IUserRepository,
        private readonly friendRepository: IFriendRepository,
        private readonly rendererEventDispatcher: IRendererEventDispatcher,
    ) { }

    public async handlePayload(senderId: string, _payload: DevicesChangedPayload): Promise<PayloadOutcome> {
        const identityKey = await this.sessionManager.getIdentityKey(senderId);
        const sender = await this.deviceVerifier.verify(senderId, identityKey);
        if (!sender || sender.removed) {
            console.warn(`DevicesChangedHandler: ${senderId} does not verify, ignored`);
            return PayloadOutcome.Handled;
        }

        const { userTag } = await this.userRepository.get(true);
        const friend = sender.userTag === userTag ? null : await this.friendRepository.getById(sender.userTag);
        if (sender.userTag !== userTag && !friend) return PayloadOutcome.Handled;

        const chain = await this.deviceProvider.lookupUser(sender.userTag);
        if (!chain.success) throw new Error(`Could not look up ${sender.userTag}: ${chain.errorMessage.message}`);

        const connectionIds = chain.data.devices.filter((d) => !d.removed).map((d) => d.connectionId);

        if (friend) {
            friend.connectionIds = connectionIds.map((connectionId) => new FriendConnectionId(connectionId, friend));
            await this.friendRepository.update(friend);
            this.rendererEventDispatcher.dispatch('eventMessage', { kind: 'friendDevicesChanged', tag: friend.id, connectionIds });
            return PayloadOutcome.Handled;
        }

        const device = await this.deviceRepository.get();
        const ownOthers = connectionIds.filter((connectionId) => connectionId !== device?.connectionId);
        const user = await this.userRepository.get(false);
        for (const connection of [...user.connectionIds]) {
            if (!ownOthers.includes(connection.connectionId)) user.removeConnectionId(connection.connectionId);
        }
        for (const connectionId of ownOthers) user.addConnectionId(connectionId);
        await this.userRepository.update(user);

        this.rendererEventDispatcher.dispatch('eventMessage', { kind: 'ownDevicesChanged', connectionIds: ownOthers });

        return PayloadOutcome.Handled;
    }
}
