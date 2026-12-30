import { useEffect } from 'react';
import { RefreshProfilesCommand } from '@/Shared/Friends/RefreshProfiles';

const BATCH_WINDOW_MS = 100;

const queued = new Set<string>();
let timer: ReturnType<typeof setTimeout> | null = null;

function queueRefresh(tags: string[]) {
    tags.forEach((tag) => queued.add(tag));
    if (timer) return;

    timer = setTimeout(() => {
        timer = null;
        const command = new RefreshProfilesCommand([...queued]);
        queued.clear();
        void window.electron.sendRequestAsync(command);
    }, BATCH_WINDOW_MS);
}

export function useRefreshProfiles(tags: string[]) {
    const key = tags.join(',');

    useEffect(() => {
        if (key) queueRefresh(key.split(','));
    }, [key]);
}
