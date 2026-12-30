export class RefreshProfilesCommand implements MediatorRequest<void> {
    declare readonly _response?: void;
    public readonly type = 'RefreshProfilesCommand';
    tags: string[];

    constructor(tags: string[]) {
        this.tags = tags;
    }
}
