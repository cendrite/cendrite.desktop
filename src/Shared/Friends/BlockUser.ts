export class BlockUserCommand implements MediatorRequest<void> {
    declare readonly _response?: void;
    public readonly type = 'BlockUserCommand';
    constructor(public readonly tag: string) { }
}
