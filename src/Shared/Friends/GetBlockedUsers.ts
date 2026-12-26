export class GetBlockedUsersQuery implements MediatorRequest<BlockedUserDto[]> {
    declare readonly _response?: BlockedUserDto[];
    public readonly type = 'GetBlockedUsersQuery';
}

export interface BlockedUserDto {
    userTag: string;
    blockedAt: number;
}
