export class AccountStoreDocument {
    readonly schema = 1;
    profileKey: string;
    friends: Record<string, { addedAt: number; profileKey: string }> = {};
    blocked: Record<string, { blockedAt: number }> = {};
    outgoingRequests: Record<string, { sentAt: number }> = {};
    incomingRequests: Record<string, { receivedAt: number; profileKey: string }> = {};
    chats: Record<string, { muted: boolean; archived: boolean }> = {};
    emoji: { skinTones: Record<string, string>; recent: string[] } = { skinTones: {}, recent: [] };

    constructor(profileKey: string) {
        this.profileKey = profileKey;
    }
}

export function mutedChats(document: AccountStoreDocument): string[] {
    return Object.entries(document.chats).filter(([, chat]) => chat.muted).map(([chatId]) => chatId);
}
