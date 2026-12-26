import { Mediator } from '#electron/Application/Mediator/Mediator';
import { SendFriendPayloadCommand, UNREACHABLE_CODE } from '#electron/Application/Features/Friends/Commands/SendFriendPayloadCommandHandler';
import { FriendPayloadEvent } from '#electron/Domain/Events/FriendPayloadEvent';
import { IOutboxRepository } from '../Interfaces/IOutboxRepository.js';
import { SignalManager } from '../Signal/SignalManager.js';
import { Pump } from './Pump.js';

const IDLE_MS = 1_000;
const DISCONNECTED_MS = 5_000;
const FIRST_RETRY_MS = 5_000;
const MAX_RETRY_MS = 60_000;

export class FriendPayloadPump extends Pump {
    private retryDelay = FIRST_RETRY_MS;

    constructor(
        private readonly eventRepository: IOutboxRepository,
        private readonly mediator: Mediator,
        private readonly signalManager: SignalManager,
    ) {
        super();
    }

    protected async process(): Promise<void> {
        while (this.isRunning) {
            if (!this.signalManager.isConnected('Messaging')) {
                await this.sleep(DISCONNECTED_MS);
                continue;
            }

            const event = await this.eventRepository.getEvent<FriendPayloadEvent>(FriendPayloadEvent.type);
            if (!event) {
                await this.sleep(IDLE_MS);
                continue;
            }

            if (!(await this.processEvent(event))) {
                await this.sleep(this.retryDelay);
                this.retryDelay = Math.min(this.retryDelay * 2, MAX_RETRY_MS);
                continue;
            }

            this.retryDelay = FIRST_RETRY_MS;
        }
    }

    public async processEvent(event: FriendPayloadEvent): Promise<boolean> {
        try {
            const sent = await this.mediator.send(new SendFriendPayloadCommand(event.recipientTag, event.payload));
            if (sent.success) {
                await this.eventRepository.deleteEvent(event.id);
                return true;
            }

            if (sent.errorMessage.code === UNREACHABLE_CODE) {
                console.warn(`FriendPayloadPump: gave up on event ${event.id} for ${event.recipientTag}: ${sent.errorMessage.message}`);
                await this.eventRepository.markAsFailed(event.id, sent.errorMessage.message);
                return true;
            }

            console.warn(`FriendPayloadPump: event ${event.id} for ${event.recipientTag} will be retried: ${sent.errorMessage.message}`);
        } catch (error) {
            console.error(`FriendPayloadPump: event ${event.id} for ${event.recipientTag} will be retried`, error);
        }

        return false;
    }
}
