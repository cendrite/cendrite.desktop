import React from 'react';
import Avatar from '../Avatar/Avatar.tsx';
import { formatUserTag } from '@/React/Common/Utilities.ts';

interface UserTagCardProps {
    tag: string;
}

const UserTagCard: React.FC<UserTagCardProps> = ({ tag }) => (
    <div className="flex items-center p-3 bg-field rounded-lg shadow-lg w-full">
        <Avatar className="w-11 h-11" AvatarKey={null} Username={tag} Seed={tag} />
        <div className="ml-3 text-fg font-semibold tabular-nums">{formatUserTag(tag)}</div>
    </div>
);

export default UserTagCard;
