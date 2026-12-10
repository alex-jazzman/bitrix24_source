import 'ui.icon-set.outline';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { TextSm } from 'ui.system.typography.vue';

import { Settings, SoundCategory } from 'im.v2.const';
import { SoundNotificationManager } from 'im.v2.lib.sound-notification';
import { SettingsService } from 'im.v2.provider.service.settings';

import { VolumeSlider } from '../elements/volume-slider';

import './css/sound.css';

const GENERAL_LEVEL_NAME = 'general';

const CategoryPhrase = {
	[SoundCategory.messages]: 'IM_CONTENT_SETTINGS_OPTION_SOUND_CATEGORY_MESSAGES',
	[SoundCategory.notifications]: 'IM_CONTENT_SETTINGS_OPTION_SOUND_CATEGORY_NOTIFICATIONS',
	[SoundCategory.calls]: 'IM_CONTENT_SETTINGS_OPTION_SOUND_CATEGORY_CALLS',
	[SoundCategory.service]: 'IM_CONTENT_SETTINGS_OPTION_SOUND_CATEGORY_SERVICE',
};

type CategoryLevel = {
	category: string,
	setting: string,
	label: string,
	level: number,
};

type RefusedChange = {
	settingName: string,
	value: number | boolean,
};

// @vue/component
export const SoundSection = {
	name: 'SoundSection',
	components: { BIcon, TextSm, VolumeSlider },
	data(): { refusedChange: RefusedChange | null }
	{
		return {
			refusedChange: null,
		};
	},
	computed:
	{
		generalLevelName: () => GENERAL_LEVEL_NAME,
		// The zero is shown, not stored: the muted section draws a zero over the level it keeps, and
		// gives it back the moment the mute goes off.
		generalLevel(): number
		{
			return this.isMuted ? 0 : this.getLevel(Settings.sound.general);
		},
		categoryLevels(): CategoryLevel[]
		{
			return Object.values(SoundCategory).map((category) => {
				return {
					category,
					setting: Settings.sound[category],
					label: this.loc(CategoryPhrase[category]),
					level: this.getLevel(Settings.sound[category]),
				};
			});
		},
		isMuted(): boolean
		{
			return this.$store.getters['application/settings/get'](Settings.sound.muted) === true;
		},
		muteIcon(): string
		{
			return this.isMuted ? Outline.SOUND_OFF : Outline.SOUND_ON;
		},
		muteTitle(): string
		{
			return this.loc(this.isMuted
				? 'IM_CONTENT_SETTINGS_OPTION_SOUND_UNMUTE'
				: 'IM_CONTENT_SETTINGS_OPTION_SOUND_MUTE');
		},
		previewIcon: () => Outline.PLAY_M,
		hasRefusedChange(): boolean
		{
			return this.refusedChange !== null;
		},
	},
	methods:
	{
		onGeneralLevelChange(level: number): void
		{
			this.changeLevel(Settings.sound.general, level);
		},
		onCategoryLevelChange(setting: string, level: number): void
		{
			this.changeLevel(setting, level);
		},
		onMuteClick(): void
		{
			this.changeSetting(Settings.sound.muted, !this.isMuted);
		},
		onPreviewClick(category: string): void
		{
			SoundNotificationManager.getInstance().previewCategory(category);
		},
		onRetryClick(): void
		{
			const { settingName, value } = this.refusedChange;
			this.changeSetting(settingName, value);
		},
		// The level follows the control at once, while the server hears the value it settles on:
		// written on every value the control passes through, the level would jump under the hand.
		changeLevel(settingName: string, level: number): void
		{
			// The general level shows a zero while the sound is off, so moving it is asking for
			// sound: the mute goes off and the level applies as any other one does.
			if (this.isMuted && settingName === Settings.sound.general)
			{
				this.changeSetting(Settings.sound.muted, false);
			}

			this.trackChange(settingName, level, this.getSettingsService().changeSettingWhenSettled(settingName, level));
		},
		changeSetting(settingName: string, value: number | boolean): void
		{
			this.trackChange(settingName, value, this.getSettingsService().changeSetting(settingName, value));
		},
		trackChange(settingName: string, value: number | boolean, writing: Promise<void>): void
		{
			this.refusedChange = null;
			writing.catch(() => {
				this.refusedChange = { settingName, value };
			});
		},
		getLevel(settingName: string): number
		{
			return Number(this.$store.getters['application/settings/get'](settingName));
		},
		getSettingsService(): SettingsService
		{
			if (!this.settingsService)
			{
				this.settingsService = new SettingsService();
			}

			return this.settingsService;
		},
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	template: `
		<div class="bx-im-settings-section-content__body">
			<div class="bx-im-settings-section-content__block">
				<div class="bx-im-settings-section-content__block_title">
					{{ loc('IM_CONTENT_SETTINGS_OPTION_SOUND_GENERAL') }}
				</div>
				<div class="bx-im-settings-sound__general">
					<button
						type="button"
						class="bx-im-settings-sound__mute"
						:class="{ '--muted': isMuted }"
						:title="muteTitle"
						:aria-label="muteTitle"
						:aria-pressed="isMuted"
						data-testid="im-settings-sound-mute"
						@click="onMuteClick"
					>
						<BIcon :name="muteIcon" :size="24" />
					</button>
					<VolumeSlider
						:name="generalLevelName"
						:value="generalLevel"
						:label="loc('IM_CONTENT_SETTINGS_OPTION_SOUND_GENERAL')"
						@change="onGeneralLevelChange"
					/>
				</div>
				<TextSm class="bx-im-settings-sound__description">
					{{ loc('IM_CONTENT_SETTINGS_OPTION_SOUND_GENERAL_DESCRIPTION') }}
				</TextSm>
			</div>
		</div>
		<div class="bx-im-settings-section-content__body">
			<div class="bx-im-settings-section-content__block">
				<div class="bx-im-settings-section-content__block_title">
					{{ loc('IM_CONTENT_SETTINGS_OPTION_SOUND_CATEGORIES') }}
				</div>
				<div
					v-for="categoryLevel in categoryLevels"
					:key="categoryLevel.category"
					class="bx-im-settings-sound__category"
				>
					<VolumeSlider
						:name="categoryLevel.category"
						:value="categoryLevel.level"
						:label="categoryLevel.label"
						@change="onCategoryLevelChange(categoryLevel.setting, $event)"
					/>
					<button
						type="button"
						class="bx-im-settings-sound__preview"
						:title="loc('IM_CONTENT_SETTINGS_OPTION_SOUND_PREVIEW')"
						:aria-label="loc('IM_CONTENT_SETTINGS_OPTION_SOUND_PREVIEW')"
						:data-testid="'im-settings-sound-preview-' + categoryLevel.category"
						@click="onPreviewClick(categoryLevel.category)"
					>
						<BIcon :name="previewIcon" :size="20" />
					</button>
				</div>
			</div>
		</div>
		<div v-if="hasRefusedChange" class="bx-im-settings-sound__error" role="alert">
			<TextSm>{{ loc('IM_CONTENT_SETTINGS_OPTION_SOUND_SAVE_ERROR') }}</TextSm>
			<button
				type="button"
				class="bx-im-settings-sound__retry"
				data-testid="im-settings-sound-retry"
				@click="onRetryClick"
			>
				<TextSm>{{ loc('IM_CONTENT_SETTINGS_OPTION_SOUND_SAVE_RETRY') }}</TextSm>
			</button>
		</div>
	`,
};
