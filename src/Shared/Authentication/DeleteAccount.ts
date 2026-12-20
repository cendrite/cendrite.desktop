export class DeleteAccountCommand implements MediatorRequest<void> {
    declare readonly _response?: void;
    public readonly type = 'DeleteAccountCommand';
}
