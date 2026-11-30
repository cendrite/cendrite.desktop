export const GROUP_PICTURE_SIZE = 256;
export const GROUP_PICTURE_MAX_BYTES = 24 * 1024;

export class SetGroupPictureCommand implements MediatorRequest<void> {
    declare readonly _response?: void;
    public readonly type = 'SetGroupPictureCommand';
    constructor(
        public readonly groupId: string,
        public readonly picture: string | null,
    ) { }
}
