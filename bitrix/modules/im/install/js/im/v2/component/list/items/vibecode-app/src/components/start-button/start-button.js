import { type JsonObject } from 'main.core';
import { BLine } from 'ui.system.skeleton.vue';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';

import { Analytics } from 'im.v2.lib.analytics';
import { Logger } from 'im.v2.lib.logger';
import { loadAppCreationFunctions } from 'im.v2.lib.vibecode-catalog';

// @vue/component
export const VibecodeAppStartButton = {
	name: 'VibecodeAppStartButton',
	components: { BLine, UiButton },
	data(): JsonObject
	{
		return {
			isLoading: true,
			isAvailable: false,
		};
	},
	computed: {
		AirButtonStyle: () => AirButtonStyle,
		ButtonSize: () => ButtonSize,
	},
	created(): void
	{
		void this.loadAppCreation();
	},
	methods: {
		async loadAppCreation(): Promise<void>
		{
			try
			{
				const { isAvailable, functions } = await loadAppCreationFunctions(['isAppCreationAvailable', 'openAppCreation']);
				if (!isAvailable)
				{
					return;
				}

				this.openAppCreation = functions.openAppCreation;
				this.isAvailable = functions.isAppCreationAvailable();
			}
			catch (error)
			{
				Logger.error('VibecodeAppStartButton: failed to check app creation availability', error);
			}
			finally
			{
				this.isLoading = false;
			}
		},
		handleStartClick(): void
		{
			Analytics.getInstance().vibecodeApp.onCreateFromEmptyState();

			try
			{
				// without the analytics option: click_create is already sent above
				this.openAppCreation();
			}
			catch (error)
			{
				Logger.error('VibecodeAppStartButton: failed to open app creation', error);
			}
		},
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	// The indicator has the size of the medium air button.
	template: `
		<BLine
			v-if="isLoading"
			:width="74"
			:height="34"
			:radius="10"
			aria-hidden="true"
			data-testid="im-list-vibecode-app-empty-state-start-indicator"
		/>
		<UiButton
			v-else-if="isAvailable"
			:size="ButtonSize.MEDIUM"
			:style="AirButtonStyle.FILLED"
			:text="loc('IM_LIST_VIBECODE_APP_EMPTY_STATE_PROMO_START')"
			:dataset="{ testid: 'im-list-vibecode-app-empty-state-start' }"
			@click="handleStartClick"
		/>
	`,
};
