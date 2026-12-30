import { MessageContract } from './Models/MessageContract';
import { ProfileContract } from './Models/ProfileContract';
import { ChangeEvent } from './Events/ChangeEvent.ts';
import { DeliveryStatus } from './Enums/DeliveryStatus.ts';
import { MembershipWarning } from './Enums/MembershipWarning.ts';
import { Theme as AppTheme } from './Theme.ts';
import { Result } from './Result/Result.ts';

declare global {
    type ConnectionState = 'connected' | 'disconnected' | 'connecting' | 'revoked';

    type MediatorRequest<TResponse = unknown> = {
        readonly type: string;
        readonly _response?: TResponse;
    };

    type EventMessage =
        | { kind: 'message'; message: MessageContract }
        | { kind: 'deliveryStatus'; chatId: string; messageIds: string[]; status: DeliveryStatus }
        | { kind: 'textEdit'; messageId: string; newText: string }
        | { kind: 'delete'; messageId: string }
        | { kind: 'untrustedDevice'; connectionId: string }
        | { kind: 'groupEditable'; groupId: string }
        | { kind: 'membershipWarning'; groupId: string; warning: MembershipWarning | null }
        | { kind: 'groupChanged'; groupId: string }
        | { kind: 'groupRemoved'; groupId: string }
        | { kind: 'friendRequestsChanged' }
        | { kind: 'friendDevicesChanged'; tag: string; connectionIds: string[] }
        | { kind: 'ownDevicesChanged'; connectionIds: string[] }
        | { kind: 'ownAvatarChanged'; avatarKey: string | null }
        | { kind: 'profilesChanged'; profiles: ProfileContract[] }
        | { kind: 'mutesChanged'; chatIds: string[] };

    interface AppEventMap {
        changeEvent: ChangeEvent;
        connectionState: ConnectionState;
        eventMessage: EventMessage;
    }

    type AppEvent = keyof AppEventMap;

    type Theme = AppTheme;

    interface Window {
        electron: {
            initialTheme: Theme;
            platform: string;
            sendRequestAsync: <TResponse>(request: MediatorRequest<TResponse>) => Promise<Result<TResponse>>;
            on: <TEvent extends AppEvent>(event: TEvent, callback: (data: AppEventMap[TEvent]) => void) => () => void;
        };
    }
}
