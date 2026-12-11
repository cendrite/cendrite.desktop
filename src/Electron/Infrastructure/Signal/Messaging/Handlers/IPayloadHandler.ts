import { Payload } from '#electron/Domain/Protocol/Payload';

export enum PayloadOutcome {
    Handled = 0,
    Waiting = 1,
}

export interface IPayloadHandler<T extends Payload> {
    handlePayload(senderId: string, payload: T): Promise<PayloadOutcome>;
}
