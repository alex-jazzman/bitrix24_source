import { type PopupOptions } from 'main.popup';
import { BIcon, Outline as OutlineIcons } from 'ui.icon-set.api.vue';

import { MessengerPopup } from 'im.v2.component.elements.popup';
import { Layout, SettingsSection } from 'im.v2.const';
import { LayoutManager } from 'im.v2.lib.layout';

import './css/sound-volume-onboarding.css';

const POPUP_ID = 'im-folder-panel-sound-volume-onboarding';
const POPUP_WIDTH = 284;
// the angle of the core popup rests 23px from the left edge of the card, and the card itself is drawn
// 40px left of the button: this shift brings the arrow back to the middle of the 26px button
const POPUP_OFFSET_LEFT = 14;

// @vue/component
export const SoundVolumeOnboarding = {
	name: 'SoundVolumeOnboarding',
	components: { MessengerPopup, BIcon },
	props: {
		/** @type HTMLElement */
		anchor: {
			type: Object,
			required: true,
		},
	},
	emits: ['shown', 'close'],
	computed: {
		POPUP_ID: () => POPUP_ID,
		OutlineIcons: () => OutlineIcons,
		config(): PopupOptions
		{
			return {
				bindElement: this.anchor,
				// the button stands in the footer of the rail, so the card opens above it
				bindOptions: { position: 'top' },
				width: POPUP_WIDTH,
				offsetLeft: POPUP_OFFSET_LEFT,
				angle: true,
				autoHide: true,
				closeByEsc: true,
				className: 'bx-im-sound-volume-onboarding-popup',
			};
		},
	},
	mounted()
	{
		void this.reportDisplay();
	},
	methods: {
		// The panel claims the promo on this signal, so it is given only once the card has really reached
		// the screen: a card closed before the first frame leaves the promo for the next visit.
		async reportDisplay(): Promise<void>
		{
			await this.$nextTick();
			await new Promise((resolve) => {
				requestAnimationFrame(resolve);
			});

			if (this.$refs.content?.isConnected)
			{
				this.$emit('shown');
			}
		},
		openSoundSection(): void
		{
			this.$emit('close');

			void LayoutManager.getInstance().setLayout({
				name: Layout.settings,
				entityId: SettingsSection.sound,
			});
		},
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	template: `
		<MessengerPopup :id="POPUP_ID" :config="config" @close="$emit('close')">
			<div
				ref="content"
				class="bx-im-sound-volume-onboarding__container --ui-context-content-light"
				data-testid="im-folder-sound-onboarding-popup"
			>
				<div class="bx-im-sound-volume-onboarding__title">
					{{ loc('IM_MESSENGER_FOLDER_PANEL_SOUND_ONBOARDING_TITLE') }}
				</div>
				<div class="bx-im-sound-volume-onboarding__text">
					{{ loc('IM_MESSENGER_FOLDER_PANEL_SOUND_ONBOARDING_TEXT') }}
				</div>
				<button
					type="button"
					class="bx-im-sound-volume-onboarding__action --focus-visible"
					data-testid="im-folder-sound-onboarding-action-btn"
					@click="openSoundSection"
				>
					{{ loc('IM_MESSENGER_FOLDER_PANEL_SOUND_ONBOARDING_ACTION') }}
				</button>
				<button
					type="button"
					class="bx-im-sound-volume-onboarding__close --focus-visible"
					data-testid="im-folder-sound-onboarding-close-btn"
					:aria-label="loc('IM_MESSENGER_FOLDER_PANEL_SOUND_ONBOARDING_CLOSE')"
					@click="$emit('close')"
				>
					<BIcon
						:name="OutlineIcons.CROSS_M"
						color="var(--ui-color-base-white-fixed)"
					/>
				</button>
			</div>
		</MessengerPopup>
	`,
};
