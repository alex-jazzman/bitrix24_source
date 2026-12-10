import { type JsonObject, Text } from 'main.core';
import { HeadlineSm, TextSm } from 'ui.system.typography.vue';
import { Illustration as UiIllustration, IllustrationName } from 'ui.system.illustration.vue';
import { Outline } from 'ui.icon-set.api.core';
import 'ui.icon-set.outline';
import 'ui.design-tokens.air';

import { FeatureManager, Feature } from 'im.v2.lib.feature';
import { Logger } from 'im.v2.lib.logger';
import { loadAppCreationFunctions } from 'im.v2.lib.vibecode-catalog';

import '../css/vibecode-app-banner.css';

const OPEN_CABINET_FUNCTION = 'openVibecodeCabinet';
const ILLUSTRATION_SIZE = 118;

// @vue/component
export const VibecodeAppBannerPreview = {
	name: 'VibecodeAppBannerPreview',
	components: { HeadlineSm, TextSm, UiIllustration },
	props:
	{
		dialogId: {
			type: String,
			required: true,
		},
	},
	data(): JsonObject
	{
		const idPrefix = `bx-im-sidebar-vibecode-app-banner-${Text.getRandom()}`;

		return {
			isShown: false,
			titleId: `${idPrefix}-title`,
			descriptionId: `${idPrefix}-description`,
		};
	},
	computed:
	{
		Outline: () => Outline,
		IllustrationName: () => IllustrationName,
		ILLUSTRATION_SIZE: () => ILLUSTRATION_SIZE,
	},
	created(): void
	{
		this.openCabinetFunction = null;
		this.isUnmounted = false;

		if (!FeatureManager.isFeatureAvailable(Feature.isVibecodeAppChatBannerAvailable))
		{
			return;
		}

		void this.resolveCabinetEntry();
	},
	beforeUnmount(): void
	{
		this.isUnmounted = true;
	},
	methods:
	{
		async resolveCabinetEntry(): Promise<void>
		{
			const result = await loadAppCreationFunctions([OPEN_CABINET_FUNCTION]);
			if (this.isUnmounted || !result.isAvailable)
			{
				return;
			}

			this.openCabinetFunction = result.functions[OPEN_CABINET_FUNCTION];
			this.isShown = true;
		},
		openCabinet(): void
		{
			let isOpened = false;
			try
			{
				isOpened = this.openCabinetFunction();
			}
			catch (error)
			{
				Logger.error('Sidebar: vibecode cabinet opening threw', error);

				return;
			}

			if (isOpened !== true)
			{
				Logger.error('Sidebar: vibecode cabinet was not opened', isOpened);
			}
		},
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	// The banner must not carry the catalog icon marker: the Vibecode binder would take it for the catalog icon.
	// The title alone names the button, so a screen reader does not read the description as a part of the name.
	// A button holds phrasing content only: the arrow is a span with the icon set classes instead of BIcon,
	// and the illustration stays outside the button.
	template: `
		<div
			v-if="isShown"
			class="bx-im-sidebar-vibecode-app-banner__container --ui-hoverable"
			data-testid="im-sidebar-vibecode-app-banner"
		>
			<button
				type="button"
				tabindex="0"
				class="bx-im-sidebar-vibecode-app-banner__button"
				data-testid="im-sidebar-vibecode-app-banner-button"
				:aria-labelledby="titleId"
				:aria-describedby="descriptionId"
				@click="openCabinet"
			>
				<HeadlineSm
					:id="titleId"
					tag="span"
					wrap="break-words"
					className="bx-im-sidebar-vibecode-app-banner__title"
				>
					{{ loc('IM_SIDEBAR_VIBECODE_APP_BANNER_TITLE') }}
				</HeadlineSm>
				<span
					class="bx-im-sidebar-vibecode-app-banner__arrow ui-icon-set"
					:class="'--' + Outline.CHEVRON_RIGHT_M"
					aria-hidden="true"
				/>
				<TextSm
					:id="descriptionId"
					wrap="break-words"
					className="bx-im-sidebar-vibecode-app-banner__description"
				>
					{{ loc('IM_SIDEBAR_VIBECODE_APP_BANNER_DESCRIPTION') }}
				</TextSm>
			</button>
			<UiIllustration
				:name="IllustrationName.MASCOT_SITTING_WAVING"
				:size="ILLUSTRATION_SIZE"
				class="bx-im-sidebar-vibecode-app-banner__illustration"
			/>
		</div>
	`,
};
