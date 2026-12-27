import { HubConnection } from '@microsoft/signalr';
import { IHubHandler } from '../IHubHandler.js';
import { HubKey } from '../SignalRHubPath.js';
import { HubMethods } from '../HubMethods.js';
import { ChangeEvent } from '#shared/Events/ChangeEvent';
import { ChangeEventType } from '#shared/Events/ChangeEventType';
import { AccountKeyRotatedEvent, DeviceAddedEvent } from '#shared/Events/EventData';
import { INotificationService } from '#electron/Application/Contracts/Services/INotificationService';
import { IRendererEventDispatcher } from '#electron/Application/Contracts/Services/IRendererEventDispatcher';

export class ChangeEventHubHandler implements IHubHandler {
    public readonly key: HubKey = 'ChangeEvents';
    private readonly rendererEventDispatcher: IRendererEventDispatcher;
    private isInitialized: boolean = false;
    private connection?: HubConnection;

    constructor(
        rendererEventDispatcher: IRendererEventDispatcher,
        private readonly notificationService: INotificationService,
    ) {
        this.rendererEventDispatcher = rendererEventDispatcher;
    }

    public initialize(connection: HubConnection) {
        if (this.isInitialized) {
            throw new Error('ChangeEventReceiver is already initialized');
        }

        connection.on(HubMethods.ChangeNotification, (event: ChangeEvent) => {
            this.publish(event);
        });

        this.connection = connection;
        this.isInitialized = true;
    }

    private publish(event: ChangeEvent): void {
        if (event.type === ChangeEventType.DeviceAdded) {
            this.notificationService.notifyDeviceAdded((event.data as DeviceAddedEvent).devicePlatform);
        }
        if (event.type === ChangeEventType.AccountKeyRotated) {
            this.notificationService.notifyAccountKeyRotated((event.data as AccountKeyRotatedEvent).deviceName);
        }
        this.rendererEventDispatcher.dispatch('changeEvent', event);
    }

    public dispose(): void {
        if (this.connection) {
            this.connection.off(HubMethods.ChangeNotification);
            this.connection = undefined;
        }

        this.isInitialized = false;
    }
}
