import React, { useEffect, useState } from 'react';
import { MenuItem } from '@headlessui/react';
import { ChatService } from '@/React/Common/Services/ChatService.ts';

interface GroupPictureMenuItemProps {
    groupId: string;
    className: string;
    onSelect: () => void;
}

const GroupPictureMenuItem: React.FC<GroupPictureMenuItemProps> = ({ groupId, className, onSelect }) => {
    const [isDraft, setIsDraft] = useState(true);

    useEffect(() => {
        let cancelled = false;

        new ChatService().isGroupDraft(groupId).then((draft) => {
            if (!cancelled) setIsDraft(draft);
        });

        return () => {
            cancelled = true;
        };
    }, [groupId]);

    if (isDraft) return null;

    return (
        <MenuItem>
            {({ focus }) => (
                <button className={`${className} ${focus ? 'bg-surface-hover' : ''}`} onClick={onSelect}>
                    Group picture
                </button>
            )}
        </MenuItem>
    );
};

export default GroupPictureMenuItem;
