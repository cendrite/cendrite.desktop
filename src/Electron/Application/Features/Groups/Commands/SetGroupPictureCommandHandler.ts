import { Result } from '#shared/Result/Result';
import { SetGroupPictureCommand } from '#shared/Groups/SetGroupPicture';
import { IPump } from '#electron/Application/Contracts/Services/IPump';
import { Handler } from '#electron/Application/Mediator/Handler';
import { IGroupService } from '#electron/Application/Services/Group/GroupService';

export class SetGroupPictureCommandHandler implements Handler<SetGroupPictureCommand> {
    constructor(
        private readonly groupService: IGroupService,
        private readonly messagePump: IPump,
    ) { }

    public async handle(cmd: SetGroupPictureCommand): Promise<Result> {
        const setGroupPictureResult = await this.groupService.setGroupPicture(cmd.groupId, cmd.picture);
        if (setGroupPictureResult.success) this.messagePump.notify();

        return setGroupPictureResult;
    }
}
