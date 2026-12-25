import { Payload } from '../Protocol/Payload.js';
import { parsePayload } from '../Protocol/PayloadParser.js';
import { DomainEvent, registerDomainEvent } from './IDomainEvent.js';

export class FriendPayloadEvent extends DomainEvent {
    static readonly type = FriendPayloadEvent.name;

    constructor(
        id: string,
        public readonly recipientTag: string,
        public readonly payload: Payload,
        occurredOn: Date,
    ) {
        super(id, occurredOn);
    }
}

registerDomainEvent(FriendPayloadEvent.type, FriendPayloadEvent, (raw: any, occurredOn: Date) => {
    const payload = parsePayload(JSON.stringify(raw.payload));
    if (!payload) throw new Error(`Friend payload event ${raw.id} has an invalid payload`);

    return new FriendPayloadEvent(raw.id, raw.recipientTag, payload, occurredOn);
});
