import { Result } from '#shared/Result/Result';
import { KeyGrant } from '#electron/Domain/Protocol/KeyChanges';
import { GroupState } from '#electron/Domain/Projections/GroupState';
import { DeviceLeftOperation, GroupClosedOperation, LedgerOperation, PrivilegeChangedOperation } from '#electron/Domain/Protocol/LedgerOperation';

export interface SealedCreate {
    payload: Buffer;
    signature: Buffer;
    hash: Buffer;
    invites: KeyGrant[];
}

export interface ILedgerWriter {
    sealCreate(groupId: string, operation: LedgerOperation): Promise<Result<SealedCreate>>;
    createStream(groupId: string, sealed: SealedCreate): Promise<Result<void>>;
    append(groupId: string, operation: LedgerOperation): Promise<Result<void>>;
    archive(groupId: string, operation: GroupClosedOperation): Promise<Result<void>>;
    appendHandOver(groupId: string, operation: PrivilegeChangedOperation, state: GroupState): Promise<Result<void>>;
    appendDeviceLeft(groupId: string, operation: DeviceLeftOperation): Promise<Result<void>>;
}
