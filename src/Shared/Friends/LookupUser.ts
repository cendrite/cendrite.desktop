export class FoundUser {
    constructor(public readonly tag: string) { }
}

export class LookupUserQuery implements MediatorRequest<FoundUser | null> {
    declare readonly _response?: FoundUser | null;
    public readonly type = 'LookupUserQuery';

    constructor(public readonly tag: string) { }
}
