import { v4 as uuid } from 'uuid';
import { IDeviceVerifier } from '#electron/Application/Contracts/Services/IDeviceVerifier';
import { ISessionManager } from '#electron/Application/Contracts/Services/ISessionManager';
import { IAccountStoreService } from '#electron/Application/Services/AccountStore/AccountStoreService';
import { RemoveIncomingRequestOperation } from '#electron/Domain/AccountStore/AccountStoreOperation';
import { FriendCancelPayload } from '#electron/Domain/Protocol/Payload';
import { ChangeEvent } from '#shared/Events/ChangeEvent';
import { ChangeEventType } from '#shared/Events/ChangeEventType';
import { FriendRequestEvent } from '#shared/Events/EventData';
import { IPayloadHandler, PayloadOutcome } from './IPayloadHandler.js';
import { IRendererEventDispatcher } from '#electron/Application/Contracts/Services/IRendererEventDispatcher';

export class FriendCancelHandler implements IPayloadHandler<FriendCancelPayload> {
    constructor(
        private readonly sessionManager: ISessionManager,
        private readonly deviceVerifier: IDeviceVerifier,
        private readonly accountStoreService: IAccountStoreService,
        private readonly rendererEventDispatcher: IRendererEventDispatcher,
    ) { }

    public async handlePayload(senderId: string, _payload: FriendCancelPayload): Promise<PayloadOutcome> {
        const identityKey = await this.sessionManager.getIdentityKey(senderId);
        const sender = await this.deviceVerifier.verify(senderId, identityKey);
        if (!sender || sender.removed) {
            console.warn(`FriendCancelHandler: ${senderId} does not verify, ignored`);
            return PayloadOutcome.Handled;
        }

        const store = await this.accountStoreService.syncStore();
        if (!store.success) throw new Error(`Could not read the account store: ${store.errorMessage.message}`);
        if (!store.data.incomingRequests[sender.userTag]) return PayloadOutcome.Handled;

        const removed = await this.accountStoreService.applyOperations([new RemoveIncomingRequestOperation(sender.userTag)]);
        if (!removed.success) throw new Error(`Could not remove the friend request from ${sender.userTag}: ${removed.errorMessage.message}`);

        this.announceCancelled(sender.userTag);

        return PayloadOutcome.Handled;
    }

    private announceCancelled(tag: string): void {
        const event: ChangeEvent<FriendRequestEvent> = {
            id: uuid(),
            type: ChangeEventType.FriendRequestRejected,
            title: 'Friend request cancelled',
            description: `${tag} cancelled their friend request`,
            occurredOn: new Date().toISOString(),
            data: { tag, username: tag, displayName: null, avatarKey: null },
        };
        this.rendererEventDispatcher.dispatch('changeEvent', event);
    }
}
