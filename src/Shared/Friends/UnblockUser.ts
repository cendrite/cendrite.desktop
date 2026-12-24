export class UnblockUserCommand implements MediatorRequest<void> {
    declare readonly _response?: void;
    public readonly type = 'UnblockUserCommand';
    constructor(public readonly tag: string) { }
}
