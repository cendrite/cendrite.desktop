import { beforeEach, describe, expect, test, vi } from 'vitest';

const electron = vi.hoisted(() => ({ supported: true, shown: [] as unknown[] }));

vi.mock('electron', () => ({
    Notification: class {
        static isSupported = () => electron.supported;
        constructor(readonly options: unknown) {}
        on() {}
        show() {
            electron.shown.push(this.options);
        }
    },
}));
vi.mock('#electron/Utilities', () => ({ getTrayIconPath: () => 'icon.png' }));
vi.mock('#electron/Tray/AppTray', () => ({ AppTray: class {} }));

import { NotificationService } from '#electron/Infrastructure/Services/NotificationService';

function setup() {
    const mainWindow = { isDestroyed: () => false, isFocused: () => false };
    const settings = { get: async () => ({ enabled: true, showMessagePreview: true }) };

    return new NotificationService(mainWindow as never, {} as never, settings as never);
}

describe('notifications on a system without notification support', () => {
    beforeEach(() => {
        electron.shown = [];
    });

    test.each<[string, (sut: NotificationService) => Promise<void> | void]>([
        ['a message', (sut) => sut.notifyMessage('Bob', 'hi')],
        ['an added device', (sut) => sut.notifyDeviceAdded('Linux')],
        ['a changed recovery phrase', (sut) => sut.notifyAccountKeyRotated('laptop')],
    ])('shows nothing for %s', async (_, notify) => {
        electron.supported = false;

        await notify(setup());

        expect(electron.shown).toEqual([]);
    });

    test('shows a message when notifications are supported', async () => {
        electron.supported = true;

        await setup().notifyMessage('Bob', 'hi');

        expect(electron.shown).toHaveLength(1);
    });
});
