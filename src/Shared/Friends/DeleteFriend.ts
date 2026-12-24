export class DeleteFriendCommand implements MediatorRequest<void> {
    declare readonly _response?: void;
    type = "DeleteFriendCommand";
    id: string;

    constructor(tag: string) {
        this.id = tag;
    }
}
