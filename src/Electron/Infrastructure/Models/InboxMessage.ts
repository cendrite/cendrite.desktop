export class InboxMessage {
    public readonly sequence!: number;
    public readonly messageId: string;
    public readonly senderId: string;
    public readonly content: string;
    public readonly isDecrypted: boolean;
    public readonly receivedAt: Date;
    public readonly nextAttemptAt: Date;
    public readonly attempts: number;
    public readonly groupId: string | null;

    constructor(
        messageId: string,
        senderId: string,
        content: string,
        receivedAt: Date,
        isDecrypted: boolean = false,
    ) {
        this.messageId = messageId;
        this.senderId = senderId;
        this.content = content;
        this.receivedAt = receivedAt;
        this.isDecrypted = isDecrypted;
        this.nextAttemptAt = receivedAt;
        this.attempts = 0;
        this.groupId = null;
    }
}
