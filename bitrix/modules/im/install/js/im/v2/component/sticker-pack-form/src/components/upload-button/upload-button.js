import { Loc } from 'main.core';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';
import { RichLoc } from 'ui.vue3.components.rich-loc';
import { Outline as OutlineIcons } from 'ui.icon-set.api.core';

import { StickerFileLimit } from 'im.v2.const';
import { openHelpdeskArticle } from 'im.v2.lib.helpdesk';

import './upload-button.css';

const BYTES_IN_KILOBYTE = 1024;
const MILLISECONDS_IN_SECOND = 1000;

// @vue/component
export const UploadButton = {
	name: 'UploadButton',
	components: { UiButton, RichLoc },
	inject: ['uploader', 'withAnimatedStickers'],
	computed: {
		ButtonSize: () => ButtonSize,
		AirButtonStyle: () => AirButtonStyle,
		OutlineIcons: () => OutlineIcons,
		// only the text that speaks of an animation is given its numbers
		description(): string
		{
			if (!this.withAnimatedStickers)
			{
				return Loc.getMessage('IM_STICKER_PACK_FORM_DESCRIPTION');
			}

			// the same limits in the same whole units the refusal names them with, or the two
			// texts would disagree about what the form takes
			return Loc.getMessage('IM_STICKER_PACK_FORM_DESCRIPTION_ALL', {
				'#SIZE#': Math.floor(StickerFileLimit.webmMaxSize / BYTES_IN_KILOBYTE),
				'#RESOLUTION#': StickerFileLimit.webmMaxResolution,
				'#DURATION#': Math.floor(StickerFileLimit.webmMaxDuration / MILLISECONDS_IN_SECOND),
				'#FRAME_RATE#': StickerFileLimit.webmMaxFrameRate,
			});
		},
	},
	mounted()
	{
		this.uploader.assignBrowse(this.$refs.fileInput);
	},
	methods: {
		onUploadClick()
		{
			this.$refs.fileInput.click();
		},
		onHelpdeskLinkClick()
		{
			openHelpdeskArticle('26987270');
		},
		loc(phraseCode: string): string
		{
			return Loc.getMessage(phraseCode);
		},
	},
	template: `
		<div class="bx-im-sticker-pack-form-upload-button__container">
			<div class="bx-im-sticker-pack-form-upload-button__button">
				<UiButton
					:size="ButtonSize.MEDIUM"
					:leftIcon="OutlineIcons.PLUS_L"
					:text="loc('IM_STICKER_PACK_FORM_ADD_FILES_BUTTON')"
					@click="onUploadClick"
				/>
				<!--
					assignBrowse is given a real input on purpose: for any other element the
					uploader builds an input of its own and never unbinds it, so a file picked
					after the form is gone reaches an uploader that no longer exists
				-->
				<input
					type="file"
					class="bx-im-sticker-pack-form-upload-button__file-input"
					ref="fileInput"
				/>
			</div>
			<div class="bx-im-sticker-pack-form-upload-button__description">
				<RichLoc
					:text="description"
					placeholder="[url]"
				>
					<template #url="{ text }">
						<span 
							class="bx-im-sticker-pack-form-upload-button__description-link" 
							@click="onHelpdeskLinkClick"
						>
							{{ text }}
						</span>
					</template>
				</RichLoc>
			</div>
		</div>
	`,
};
