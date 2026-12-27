import { BrowserWindow } from 'electron';
import { IRendererEventDispatcher } from '#electron/Application/Contracts/Services/IRendererEventDispatcher';

export class RendererEventDispatcher implements IRendererEventDispatcher {
    constructor(private readonly mainWindow: BrowserWindow) { }

    public dispatch<K extends AppEvent>(channel: K, payload: AppEventMap[K]): void {
        if (this.mainWindow.isDestroyed()) return;

        this.mainWindow.webContents.send(channel, payload);
    }
}
