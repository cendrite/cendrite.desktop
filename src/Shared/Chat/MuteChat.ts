export class MuteChatCommand implements MediatorRequest<string[]> {
    declare readonly _response?: string[];
    public readonly type = 'MuteChatCommand';
    constructor(
        public readonly chatId: string,
        public readonly muted: boolean,
    ) { }
}
