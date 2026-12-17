import { Provider, Util } from 'call.core';
import { BackgroundDialog } from 'call.lib.background-dialog';

import { type DeviceSelectorEnvironment, type EnvironmentCall } from './device-selector-environment';

// Members of call.core are read inside the methods only: entered through call.core, this bundle runs
// before call.bundle.js (call.core pulls call.view in from oninit), while the shared BX.Call is still empty
export const callCoreEnvironment: DeviceSelectorEnvironment = {
	getCurrentCall(): EnvironmentCall | null
	{
		return Util.getCurrentBitrixCall() || null;
	},

	isVideoQualityAvailable(call: EnvironmentCall | null): boolean
	{
		const isFeatureEnabled = Util.isStreamQualityFeatureEnabled();
		const isBitrixCall = call?.provider === Provider.Bitrix;

		// A Plain call carries the slider only through the media server: peer-to-peer
		// has no server side to apply the chosen quality on
		const isPlainCallThroughMediaServer = call?.provider === Provider.Plain && call.useMediaServer === true;

		return isFeatureEnabled && (isBitrixCall || isPlainCallThroughMediaServer);
	},

	startSelfTest(): void
	{
		Util.startSelfTest();
	},

	openBackgroundDialog(): void
	{
		BackgroundDialog.open();
	},
};
