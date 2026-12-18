import path from "path";
import { app } from "electron";
import * as fs from "node:fs";
import { IPurgeLocalData } from "#electron/Application/Contracts/Services/IPurgeLocalData";

export class LogoutManager {
    private static instance: LogoutManager;
    private isLoggingOut = false;
    private readonly flagPath: string;

    private constructor() {
        this.flagPath = path.join(app.getPath("userData"), "logout-flag.json");
        this.loadFlag();
    }

    public static getInstance() {
        if (!LogoutManager.instance) {
            LogoutManager.instance = new LogoutManager();
        }
        return LogoutManager.instance;
    }

    public get IsLoggingOut() {
        return this.isLoggingOut;
    }

    public startLogout() {
        this.isLoggingOut = true;
        this.saveFlag();
    }

    public endLogout() {
        this.isLoggingOut = false;
        this.deleteFlag();
    }

    public async recoverIfNeeded(purger: IPurgeLocalData){
        if(this.isLoggingOut){
            console.warn("Recovering from unexpected shutdown during logout...");

            await purger.purgeLocalData();

            this.endLogout();
        }
    }

    private saveFlag(): void {
        fs.writeFileSync(this.flagPath, JSON.stringify({ isLoggingOut: this.isLoggingOut, lastUpdated: new Date() }, null, 2));
    }

    private deleteFlag(): void {
        if (this.isFlagSet()) {
            fs.unlinkSync(this.flagPath);
        }
    }

    private loadFlag(): void {
        if (this.isFlagSet()) {
            const flag = fs.readFileSync(this.flagPath, "utf8");
            const parsedFlag = JSON.parse(flag);
            this.isLoggingOut = parsedFlag.isLoggingOut || false;
        }
    }

    private isFlagSet(): boolean {
        return fs.existsSync(this.flagPath);
    }
}
