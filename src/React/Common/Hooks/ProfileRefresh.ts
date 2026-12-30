import { useEffect } from 'react';
import { RefreshProfilesCommand } from '@/Shared/Friends/RefreshProfiles';

const BATCH_WINDOW_MS = 100;

const friendIds = new Set<string>();
const requesterTags = new Set<string>();
let timer: ReturnType<typeof setTimeout> | null = null;

function queueRefresh(friends: string[], requesters: string[]) {
    friends.forEach((id) => friendIds.add(id));
    requesters.forEach((tag) => requesterTags.add(tag));
    if (timer) return;

    timer = setTimeout(() => {
        timer = null;
        const command = new RefreshProfilesCommand([...friendIds], [...requesterTags]);
        friendIds.clear();
        requesterTags.clear();
        void window.electron.sendRequestAsync(command);
    }, BATCH_WINDOW_MS);
}

export function useRefreshFriends(ids: string[]) {
    const key = ids.join(',');

    useEffect(() => {
        if (key) queueRefresh(key.split(','), []);
    }, [key]);
}

export function useRefreshRequesters(tags: string[]) {
    const key = tags.join(',');

    useEffect(() => {
        if (key) queueRefresh([], key.split(','));
    }, [key]);
}
