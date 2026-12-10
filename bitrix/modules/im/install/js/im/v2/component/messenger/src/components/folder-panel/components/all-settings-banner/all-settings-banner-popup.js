import { type JsonObject } from 'main.core';
import { type PopupOptions } from 'main.popup';
import { BIcon, Outline as OutlineIcons } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { HeadlineXl, Text2Xl } from 'ui.system.typography.vue';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';

import { MessengerPopup } from 'im.v2.component.elements.popup';

import { removeTaskChats } from './functions/remove-task-chats';

import './css/all-settings-banner.css';

const POPUP_ID = 'im-folder-all-settings-banner';
// the window follows the rounded corners of the card
const POPUP_BORDER_RADIUS = '24px';

const TEST_ID_PREFIX = 'im-folder-all-settings-banner';

// @vue/component
export const FolderAllSettingsBannerPopup = {
	name: 'FolderAllSettingsBannerPopup',
	components: { MessengerPopup, UiButton, BIcon, HeadlineXl, Text2Xl },
	emits: ['shown', 'close'],
	data(): JsonObject
	{
		return {
			isSaving: false,
		};
	},
	computed: {
		POPUP_ID: () => POPUP_ID,
		TEST_ID_PREFIX: () => TEST_ID_PREFIX,
		ButtonSize: () => ButtonSize,
		AirButtonStyle: () => AirButtonStyle,
		OutlineIcons: () => OutlineIcons,
		removeButtonDataset: () => ({ testid: `${TEST_ID_PREFIX}-remove-btn` }),
		keepButtonDataset: () => ({ testid: `${TEST_ID_PREFIX}-keep-btn` }),
		config(): PopupOptions
		{
			// no width here: a fixed width makes the popup scroll its content, and the illustration of the
			// mockup has to stick out past the window, so the card sets its width itself
			return {
				padding: 0,
				overlay: true,
				autoHide: false,
				closeByEsc: true,
				background: 'transparent',
				borderRadius: POPUP_BORDER_RADIUS,
				contentBorderRadius: POPUP_BORDER_RADIUS,
				designSystemContext: '--ui-context-edge-dark',
				ariaLabel: this.loc('IM_MESSENGER_FOLDER_PANEL_SETTINGS_BANNER_TITLE'),
			};
		},
	},
	mounted()
	{
		void this.reportDisplay();
	},
	methods: {
		// The panel claims the promo on this signal, so it is given only once the window has really
		// reached the screen.
		async reportDisplay(): Promise<void>
		{
			await this.$nextTick();
			await new Promise((resolve) => {
				requestAnimationFrame(resolve);
			});

			if (!this.$refs.content?.isConnected)
			{
				return;
			}

			this.$emit('shown');
		},
		async onRemoveClick(): Promise<void>
		{
			if (this.isSaving)
			{
				return;
			}

			this.setSaving(true);
			try
			{
				await removeTaskChats();
			}
			catch
			{
				// the service reports the refusal on its own; the banner stays open for a retry
				this.setSaving(false);

				return;
			}

			this.close();
		},
		onKeepClick(): void
		{
			if (!this.isSaving)
			{
				this.close();
			}
		},
		setSaving(isSaving: boolean): void
		{
			this.isSaving = isSaving;
			this.$refs.popup.getPopupInstance().setClosingByEsc(!isSaving);
		},
		close(): void
		{
			this.$emit('close');
		},
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	template: `
		<MessengerPopup ref="popup" :id="POPUP_ID" :config="config" @close="close">
			<div
				ref="content"
				class="bx-im-folder-all-settings-banner__container"
				:data-testid="TEST_ID_PREFIX + '-content'"
			>
				<HeadlineXl
					tag="div"
					accent
					className="bx-im-folder-all-settings-banner__title"
					:data-testid="TEST_ID_PREFIX + '-title'"
				>
					{{ loc('IM_MESSENGER_FOLDER_PANEL_SETTINGS_BANNER_TITLE') }}
				</HeadlineXl>
				<div class="bx-im-folder-all-settings-banner__description">
					<div class="bx-im-folder-all-settings-banner__description-row">
						<BIcon
							:name="OutlineIcons.CHATS"
							:size="28"
							color="var(--ui-color-base-white-fixed)"
							class="bx-im-folder-all-settings-banner__description-icon"
							:data-testid="TEST_ID_PREFIX + '-description-icon'"
							aria-hidden="true"
						/>
						<Text2Xl
							tag="p"
							className="bx-im-folder-all-settings-banner__paragraph"
							:data-testid="TEST_ID_PREFIX + '-description'"
						>
							{{ loc('IM_MESSENGER_FOLDER_PANEL_SETTINGS_BANNER_DESCRIPTION') }}
						</Text2Xl>
					</div>
					<div class="bx-im-folder-all-settings-banner__description-row">
						<BIcon
							:name="OutlineIcons.SETTINGS"
							:size="28"
							color="var(--ui-color-base-white-fixed)"
							class="bx-im-folder-all-settings-banner__description-icon"
							:data-testid="TEST_ID_PREFIX + '-settings-hint-icon'"
							aria-hidden="true"
						/>
						<Text2Xl
							tag="p"
							className="bx-im-folder-all-settings-banner__paragraph"
							:data-testid="TEST_ID_PREFIX + '-settings-hint'"
						>
							{{ loc('IM_MESSENGER_FOLDER_PANEL_SETTINGS_BANNER_SETTINGS_HINT') }}
						</Text2Xl>
					</div>
				</div>
				<div class="bx-im-folder-all-settings-banner__buttons">
					<UiButton
						:text="loc('IM_MESSENGER_FOLDER_PANEL_SETTINGS_BANNER_REMOVE')"
						:size="ButtonSize.EXTRA_LARGE"
						:style="AirButtonStyle.FILLED_SUCCESS"
						:loading="isSaving"
						:dataset="removeButtonDataset"
						@click="onRemoveClick"
					/>
					<UiButton
						:text="loc('IM_MESSENGER_FOLDER_PANEL_SETTINGS_BANNER_KEEP')"
						:size="ButtonSize.EXTRA_LARGE"
						:style="AirButtonStyle.OUTLINE"
						:disabled="isSaving"
						:dataset="keepButtonDataset"
						@click="onKeepClick"
					/>
				</div>
				<div
					class="bx-im-folder-all-settings-banner__image"
					:data-testid="TEST_ID_PREFIX + '-image'"
				></div>
				<button
					type="button"
					class="bx-im-folder-all-settings-banner__close --focus-visible"
					:data-testid="TEST_ID_PREFIX + '-close-btn'"
					:aria-label="loc('IM_MESSENGER_FOLDER_PANEL_SOUND_ONBOARDING_CLOSE')"
					:aria-disabled="isSaving ? 'true' : null"
					@click="onKeepClick"
				>
					<BIcon :name="OutlineIcons.CROSS_M" :size="24" color="var(--ui-color-base-4)" />
				</button>
			</div>
		</MessengerPopup>
	`,
};
