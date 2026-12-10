import { Browser, Type } from 'main.core';

import type { Desktop, DesktopSystem, DesktopUtils, Messenger } from './environment';

declare const BXDesktopSystem: DesktopSystem | undefined;
declare const BXIM: Messenger | undefined;
declare const BX: { desktop?: Desktop; desktopUtils: DesktopUtils };

export default class DesktopHelper
{
	static isSupportedDesktopApp(): boolean
	{
		return DesktopHelper.isBitrixDesktop() && DesktopHelper.getApiVersion() >= 67;
	}

	static isBitrixDesktop(): boolean
	{
		return navigator.userAgent.toLowerCase().includes('bitrixdesktop');
	}

	static getApiVersion(): number
	{
		// eslint-disable-next-line @bitrix24/bitrix24-rules/no-typeof -- an undeclared global is checked only by typeof
		if (typeof BXDesktopSystem === 'undefined')
		{
			return 0;
		}

		return Number(BXDesktopSystem.GetProperty('versionParts')[3]);
	}

	static isMainTab(): boolean
	{
		// eslint-disable-next-line @bitrix24/bitrix24-rules/no-typeof -- an undeclared global is checked only by typeof
		if (typeof BXDesktopSystem === 'undefined')
		{
			return false;
		}

		return !Type.isUndefined(BX.desktop) && Boolean(BX.desktop.apiReady);
	}

	static isMac(): boolean
	{
		return Browser.isMac();
	}

	static isLinux(): boolean
	{
		return Browser.isLinux();
	}

	static isWindows(): boolean
	{
		return (
			Browser.isWin()
			|| (
				!Browser.isMac()
				&& !Browser.isLinux()
			)
		);
	}

	static isRunningOnAnyDevice(): boolean
	{
		// eslint-disable-next-line @bitrix24/bitrix24-rules/no-typeof -- an undeclared global is checked only by typeof
		return typeof BXIM !== 'undefined' && Boolean(BXIM?.desktopStatus);
	}

	static checkRunningOnThisDevice(): Promise<boolean>
	{
		return new Promise((resolve) => {
			const turnedOnCallback = (): void => {
				resolve(true);
			};

			const turnedOffCallback = (): void => {
				resolve(false);
			};

			BX.desktopUtils.runningCheck(turnedOnCallback, turnedOffCallback);
		});
	}
}
