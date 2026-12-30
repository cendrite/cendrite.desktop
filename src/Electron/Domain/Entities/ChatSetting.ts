export class ChatSetting {
    chatId: string;
    muted: boolean;

    constructor(chatId: string, muted: boolean) {
        this.chatId = chatId;
        this.muted = muted;
    }
}
