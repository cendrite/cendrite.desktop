export class LookupUserQuery implements MediatorRequest<LookupUserDto | null> {
    declare readonly _response?: LookupUserDto | null;
    public readonly type = 'LookupUserQuery';
    constructor(public readonly tag: string) { }
}

export interface LookupUserDto {
    tag: string;
}
