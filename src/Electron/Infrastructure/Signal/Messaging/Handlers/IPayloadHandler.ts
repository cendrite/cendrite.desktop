import { Payload } from '#electron/Domain/Protocol/Payload';

export interface IPayloadHandler<T extends Payload> {
    handlePayload(senderId: string, payload: T): Promise<void>;
}
