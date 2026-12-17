import { type JsonObject } from 'main.core';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { BLine } from 'ui.system.skeleton.vue';

import { Analytics } from 'im.v2.lib.analytics';
import { Logger } from 'im.v2.lib.logger';
import { loadAppCreationFunctions } from 'im.v2.lib.vibecode-catalog';

import 'im.v2.css.classes';

import './css/create-slot.css';

// @vue/component
export const VibecodeCreateSlot = {
	name: 'VibecodeCreateSlot',
	components: { BIcon, BLine },
	data(): JsonObject
	{
		return {
			isLoading: true,
			isAvailable: false,
		};
	},
	computed: {
		OutlineIcons: () => Outline,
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
				Logger.error('VibecodeCreateSlot: failed to check app creation availability', error);
			}
			finally
			{
				this.isLoading = false;
			}
		},
		handleCreateClick(): void
		{
			Analytics.getInstance().vibecodeApp.onCreateFromChatList();

			try
			{
				// without the analytics option: click_create is already sent above
				this.openAppCreation();
			}
			catch (error)
			{
				Logger.error('VibecodeCreateSlot: failed to open app creation', error);
			}
		},
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	// The button must not carry the catalog icon marker: the Vibecode binder would take it for the catalog icon.
	template: `
		<BLine
			v-if="isLoading"
			:width="44"
			:height="34"
			:radius="80"
			aria-hidden="true"
			data-testid="im-list-vibecode-app-create-slot-indicator"
		/>
		<button
			v-else-if="isAvailable"
			type="button"
			class="bx-im-list-container-vibecode-app-create-slot__button --ui-hoverable --focus-visible"
			:aria-label="loc('IM_LIST_CONTAINER_VIBECODE_APP_CREATE_BUTTON')"
			:title="loc('IM_LIST_CONTAINER_VIBECODE_APP_CREATE_BUTTON')"
			data-testid="im-list-vibecode-app-create-button"
			@click="handleCreateClick"
		>
			<BIcon :name="OutlineIcons.PLUS_L" :size="24" aria-hidden="true" />
		</button>
	`,
};
