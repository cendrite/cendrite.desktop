import { Pump } from "./Pump.js";

export class InboxPump extends Pump {
    protected process(): Promise<void> {
        throw new Error("Method not implemented.");
    }
}
