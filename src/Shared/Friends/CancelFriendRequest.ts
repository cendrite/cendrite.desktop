export class CancelFriendRequestCommand implements MediatorRequest<void> {
    declare readonly _response?: void;
    public readonly type = 'CancelFriendRequestCommand';
    constructor(public readonly friendTag: string) { }
}
