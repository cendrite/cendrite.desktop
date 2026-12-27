export interface IRendererEventDispatcher {
    dispatch<K extends AppEvent>(channel: K, payload: AppEventMap[K]): void;
}
