import { BrowserWindow } from 'electron';
import { v4 as uuid } from 'uuid';
import { IDeviceVerifier } from '#electron/Application/Contracts/Services/IDeviceVerifier';
import { ISessionManager } from '#electron/Application/Contracts/Services/ISessionManager';
import { IAccountStoreService } from '#electron/Application/Services/AccountStore/AccountStoreService';
import { RemoveFriendOperation } from '#electron/Domain/AccountStore/AccountStoreOperation';
import { FriendRemovePayload } from '#electron/Domain/Protocol/Payload';
import { ChangeEvent } from '#shared/Events/ChangeEvent';
import { ChangeEventType } from '#shared/Events/ChangeEventType';
import { FriendDeletedEvent } from '#shared/Events/EventData';
import { IPayloadHandler, PayloadOutcome } from './IPayloadHandler.js';

export class FriendRemoveHandler implements IPayloadHandler<FriendRemovePayload> {
    constructor(
        private readonly sessionManager: ISessionManager,
        private readonly deviceVerifier: IDeviceVerifier,
        private readonly accountStoreService: IAccountStoreService,
        private readonly mainWindow: BrowserWindow,
    ) { }

    public async handlePayload(senderId: string, _payload: FriendRemovePayload): Promise<PayloadOutcome> {
        const identityKey = await this.sessionManager.getIdentityKey(senderId);
        const sender = await this.deviceVerifier.verify(senderId, identityKey);
        if (!sender || sender.removed) {
            console.warn(`FriendRemoveHandler: ${senderId} does not verify, ignored`);
            return PayloadOutcome.Handled;
        }

        const store = await this.accountStoreService.syncStore();
        if (!store.success) throw new Error(`Could not read the account store: ${store.errorMessage.message}`);
        if (!store.data.friends[sender.userTag]) return PayloadOutcome.Handled;

        const removed = await this.accountStoreService.applyOperations([new RemoveFriendOperation(sender.userTag)]);
        if (!removed.success) throw new Error(`Could not remove ${sender.userTag} as a friend: ${removed.errorMessage.message}`);

        this.announceRemoved(sender.userTag);

        return PayloadOutcome.Handled;
    }

    private announceRemoved(tag: string): void {
        if (this.mainWindow.isDestroyed()) return;

        const event: ChangeEvent<FriendDeletedEvent> = {
            id: uuid(),
            type: ChangeEventType.FriendRemoved,
            title: 'Friend removed',
            description: `${tag} removed you as a friend`,
            occurredOn: new Date().toISOString(),
            data: { tag },
        };
        this.mainWindow.webContents.send('changeEvent', event);
    }
}
