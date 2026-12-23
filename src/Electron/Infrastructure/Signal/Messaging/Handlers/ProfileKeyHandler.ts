import { IProfileService } from '#electron/Application/Services/Profile/ProfileService';
import { ProfileKeyPayload } from '#electron/Domain/Protocol/Payload';
import { IPayloadHandler, PayloadOutcome } from './IPayloadHandler.js';

export class ProfileKeyHandler implements IPayloadHandler<ProfileKeyPayload> {
    constructor(private readonly profileService: IProfileService) { }

    public async handlePayload(senderId: string, payload: ProfileKeyPayload): Promise<PayloadOutcome> {
        const applied = await this.profileService.applyProfileKeyFromFriend(senderId, payload.profileKey);
        if (!applied.success) console.warn(`ProfileKeyHandler: could not apply a profile key from ${senderId}: ${applied.errorMessage.message}`);

        return PayloadOutcome.Handled;
    }
}
