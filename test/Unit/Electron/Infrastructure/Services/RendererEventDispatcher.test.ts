import { describe, expect, test, vi } from 'vitest';
import { RendererEventDispatcher } from '#electron/Infrastructure/Services/RendererEventDispatcher';

function setup(destroyed: boolean) {
    const send = vi.fn();
    const sut = new RendererEventDispatcher({ isDestroyed: () => destroyed, webContents: { send } } as never);

    return { sut, send };
}

describe('dispatching renderer events', () => {
    test('sends the event to the window', () => {
        const { sut, send } = setup(false);

        sut.dispatch('eventMessage', { kind: 'groupChanged', groupId: 'group-1' });

        expect(send).toHaveBeenCalledWith('eventMessage', { kind: 'groupChanged', groupId: 'group-1' });
    });

    test('sends nothing once the window is gone', () => {
        const { sut, send } = setup(true);

        sut.dispatch('connectionState', 'disconnected');

        expect(send).not.toHaveBeenCalled();
    });
});
