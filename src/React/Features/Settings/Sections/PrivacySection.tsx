import React, { useEffect, useState } from 'react';
import { KeyIcon } from '@phosphor-icons/react';
import Button from '@/React/Common/Components/Button/Button.tsx';
import Avatar from '@/React/Common/Components/Avatar/Avatar.tsx';
import { BlockedUserDto, GetBlockedUsersQuery } from '@/Shared/Friends/GetBlockedUsers.ts';
import { UnblockUserCommand } from '@/Shared/Friends/UnblockUser.ts';
import RotatePhraseModal from '../Modals/RotatePhraseModal.tsx';

const PrivacySection: React.FC = () => {
    const [isRotateModalOpen, setIsRotateModalOpen] = useState(false);
    const [blocked, setBlocked] = useState<BlockedUserDto[] | null>(null);
    const [failed, setFailed] = useState(false);
    const [unblocking, setUnblocking] = useState<string | null>(null);

    useEffect(() => {
        void window.electron.sendRequestAsync(new GetBlockedUsersQuery()).then((result) => {
            if (result.success) setBlocked(result.data);
            else setFailed(true);
        });
    }, []);

    const unblock = async (tag: string) => {
        setUnblocking(tag);
        const result = await window.electron.sendRequestAsync(new UnblockUserCommand(tag));
        setUnblocking(null);

        if (!result.success) {
            console.error('Failed to unblock user', result.errorMessage);
            return;
        }

        setBlocked((current) => current?.filter((user) => user.userTag !== tag) ?? null);
    };

    return (
        <section>
            <h3 className="text-sm font-medium text-fg-muted">Recovery</h3>
            <p className="mt-1 text-sm text-fg-subtle">The phrase that lets you get back into your account without another device.</p>

            <div className="mt-4 flex items-center gap-4 rounded-lg border border-line px-4 py-4">
                <KeyIcon className="h-8 w-8 shrink-0 text-fg-muted" />

                <div className="min-w-0">
                    <p className="text-sm font-medium text-fg">Recovery phrase</p>
                    <p className="mt-0.5 text-xs text-fg-subtle">Get a new phrase. Your current one stops working.</p>
                </div>

                <Button className="ml-auto shrink-0" onClick={() => setIsRotateModalOpen(true)}>
                    Regenerate
                </Button>
            </div>

            <h3 className="mt-8 text-sm font-medium text-fg-muted">Blocked users</h3>
            <p className="mt-1 text-sm text-fg-subtle">They can't send you friend requests. Unblocking doesn't make them your friend again.</p>

            {blocked === null && failed && <p className="mt-4 text-sm text-danger-fg">Could not load blocked users.</p>}

            {blocked === null && !failed && <p className="mt-4 text-sm text-fg-subtle">Loading blocked users…</p>}

            {blocked?.length === 0 && <p className="mt-4 text-sm text-fg-subtle">You haven't blocked anyone.</p>}

            {blocked && blocked.length > 0 && (
                <ul className="mt-4 space-y-2">
                    {blocked.map((user) => (
                        <li key={user.userTag} className="flex items-center gap-4 rounded-lg border border-line px-4 py-4">
                            <div className="h-8 w-8 shrink-0 overflow-hidden rounded-full">
                                <Avatar AvatarKey={null} Username={user.userTag} Seed={user.userTag} className="h-full w-full" />
                            </div>

                            <div className="min-w-0">
                                <p className="truncate text-sm font-medium text-fg">{user.userTag}</p>
                                <p className="mt-0.5 text-xs text-fg-subtle">
                                    Blocked {new Date(user.blockedAt).toLocaleDateString(undefined, { dateStyle: 'medium' })}
                                </p>
                            </div>

                            <Button className="ml-auto shrink-0" disabled={unblocking !== null} onClick={() => void unblock(user.userTag)}>
                                Unblock
                            </Button>
                        </li>
                    ))}
                </ul>
            )}

            <RotatePhraseModal isOpen={isRotateModalOpen} onClose={() => setIsRotateModalOpen(false)} />
        </section>
    );
};

export default PrivacySection;
