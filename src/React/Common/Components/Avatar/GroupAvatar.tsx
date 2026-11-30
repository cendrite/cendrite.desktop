import React, { useEffect, useState } from 'react';
import clsx from 'clsx';
import { ChatMemberViewModel } from '@/React/Models/ChatMemberViewModel.ts';
import AvatarStack from './AvatarStack.tsx';
import { groupPictureBlob } from './GroupPicture.ts';

interface GroupAvatarProps {
    picture: string | null;
    members: ChatMemberViewModel[];
    name: string;
    className?: string;
}

const GroupAvatar: React.FC<GroupAvatarProps> = ({ picture, members, name, className }) => {
    const [url, setUrl] = useState<string | null>(null);

    useEffect(() => {
        if (!picture) return;

        const objectUrl = URL.createObjectURL(groupPictureBlob(picture));
        setUrl(objectUrl);

        return () => {
            URL.revokeObjectURL(objectUrl);
            setUrl(null);
        };
    }, [picture]);

    if (!picture) return <AvatarStack className={className} members={members} />;

    return (
        <div className={clsx('shrink-0 overflow-hidden rounded-full bg-media', className)}>
            {url && <img src={url} alt={name} className="h-full w-full object-cover" />}
        </div>
    );
};

export default GroupAvatar;
