import { Loc, Tag, Type } from 'main.core';
import { SidePanel } from 'main.sidepanel';
import { Layout } from 'ui.sidepanel.layout';
import { BInput, InputDesign } from 'ui.system.input.vue';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';

import { StickerPackType } from 'im.v2.const';
import { Feature, FeatureManager } from 'im.v2.lib.feature';
import { Logger } from 'im.v2.lib.logger';
import { Notifier } from 'im.v2.lib.notifier';
import { isFileRefusal } from 'im.v2.lib.sticker';
import { StickerService } from 'im.v2.provider.service.sticker';

import { StickerPackFormHeader } from './components/header/header';
import { UploaderWidget } from './components/uploader-widget';

import './css/sticker-pack-form.css';

import type { JsonObject } from 'main.core';
import type { RunActionError } from 'im.v2.lib.rest';
import type { PackSaveOutcome } from 'im.v2.provider.service.sticker';
import type { StickerUploadState, UploadedSticker } from './classes/uploader';

const SLIDER_ID = 'im:sticker-pack-form';
const SLIDER_WIDTH = 700;

// @vue/component
export const StickerPackForm = {
	name: 'StickerPackForm',
	components: { BInput, UiButton, StickerPackFormHeader, UploaderWidget },
	props: {
		pack: {
			/** @type ImModelStickerPack */
			type: Object,
			default: () => {},
		},
	},
	emits: ['close'],
	provide()
	{
		return { withAnimatedStickers: this.withAnimatedStickers };
	},
	data(): JsonObject
	{
		return {
			uploadedStickers: [],
			isUploading: false,
			isSaving: false,
			packName: this.pack?.name || '',
		};
	},
	computed: {
		InputDesign: () => InputDesign,
		AirButtonStyle: () => AirButtonStyle,
		ButtonSize: () => ButtonSize,
		hasUploadedStickers(): boolean
		{
			return this.uploadedStickers.length > 0;
		},
		/**
		 * A pack with no sticker in it is not a pack: the server would save it empty. A file still
		 * on its way is not in the pack either, and its tile already looks like the rest - saving
		 * now would leave it out without a word. A save under way waits for its answer: a second
		 * request would create a second pack. A name erased is refused by the server, so the form
		 * refuses it first: a pack always comes with a name, and an empty field here means the
		 * user rubbed it out rather than left it alone.
		 */
		canSave(): boolean
		{
			if (this.isUploading || this.isSaving)
			{
				return false;
			}

			if (this.isUpdateMode)
			{
				return this.packName.length > 0;
			}

			return this.hasUploadedStickers;
		},
		withAnimatedStickers(): boolean
		{
			return FeatureManager.isFeatureAvailable(Feature.animatedStickersAvailable);
		},
		isUpdateMode(): boolean
		{
			return Boolean(this.pack);
		},
		saveButtonName(): string
		{
			if (this.isUpdateMode)
			{
				return this.loc('IM_STICKER_PACK_FORM_BUTTON_SAVE');
			}

			return this.loc('IM_STICKER_PACK_FORM_BUTTON_CREATE');
		},
		contentContainer(): HTMLElement
		{
			return Tag.render`<div></div>`;
		},
		footerContainer(): HTMLElement
		{
			return Tag.render`<div></div>`;
		},
		title(): string
		{
			if (this.isUpdateMode)
			{
				return Loc.getMessage('IM_STICKER_PACK_FORM_UPDATE_TITLE');
			}

			return Loc.getMessage('IM_STICKER_PACK_FORM_CREATE_TITLE');
		},
	},
	created()
	{
		this.openSlider();
	},
	beforeUnmount()
	{
		this.closeSlider();
	},
	methods: {
		openSlider()
		{
			SidePanel.Instance.open(SLIDER_ID, {
				cacheable: false,
				width: SLIDER_WIDTH,
				contentCallback: () => {
					return this.createLayoutContent();
				},
				events: {
					onCloseComplete: () => {
						this.$emit('close');
					},
				},
			});
		},
		closeSlider()
		{
			const slider = SidePanel.Instance.getSlider(SLIDER_ID);
			if (!slider)
			{
				return;
			}

			slider.close();
		},
		createLayoutContent(): HTMLElement
		{
			return Layout.createContent({
				title: this.title,
				design: {
					section: false,
					alignButtonsLeft: true,
				},
				content: () => this.contentContainer,
				buttons: () => [this.footerContainer],
			});
		},
		onUploadedStickers({ stickers, isUploading }: StickerUploadState)
		{
			this.uploadedStickers = stickers;
			this.isUploading = isUploading;
		},
		onSave()
		{
			if (this.isSaving)
			{
				return;
			}

			if (this.isUpdateMode)
			{
				void this.updatePack();

				return;
			}

			void this.createPack();
		},
		/**
		 * The refusals come back either way - beside the pack the server did save or instead of
		 * it - and every one of them naming a file is told at the form. A pack that was not saved
		 * keeps the form open for another try, and the try is offered again only from here: while
		 * the answer is on its way a second request would create a second pack. The files the
		 * server took leave the form whatever the rest of the answer: they are in the pack, and the
		 * next try must not send them a second time.
		 */
		async save(saving: Promise<PackSaveOutcome>): Promise<boolean>
		{
			// the uploads the save sent are the server's while it answers: a form closed meanwhile drops none of them
			const sentUuids: string[] = this.uploadedStickers.map((sticker: UploadedSticker) => sticker.uuid);
			this.$refs.uploader?.lendStickers(sentUuids);
			this.isSaving = true;
			const { isSaved, refusals, acceptedUuids }: PackSaveOutcome = await saving.catch((error) => {
				// an answer of an unforeseen shape is a pack that was not saved, with no reason to read
				Logger.warn('StickerPackForm: the save of the pack failed', error);

				return { isSaved: false, refusals: [], acceptedUuids: [] };
			});
			this.isSaving = false;
			// the answer is in: the files the pack took leave the form, the rest are the form's again
			this.$refs.uploader?.takeBackStickers(sentUuids);

			if (Type.isArrayFilled(acceptedUuids))
			{
				this.$refs.uploader?.acceptStickers(acceptedUuids);
			}

			if (Type.isArrayFilled(refusals))
			{
				this.tellRefusals(refusals);
			}
			else if (!isSaved)
			{
				// a refusal explained by nothing at all - a lost connection, an answer of an
				// unforeseen shape - still leaves the user with a reason to read
				Notifier.sticker.onUploadError(this.loc('IM_STICKER_PACK_FORM_UPLOADING_ERROR'));
			}

			return isSaved;
		},
		/**
		 * The uploader tells a refusal of a file while it still holds that file: only there is
		 * the kind of the file known, and with it the limits its text names. A form closed before
		 * the answer came holds nothing any more, so its refusals are told as notifications, with
		 * the limits named for no kind. Either way a refusal is told once and by one side: the
		 * ones naming no file the service told about already.
		 */
		tellRefusals(refusals: RunActionError[])
		{
			const uploader = this.$refs.uploader;
			if (uploader)
			{
				uploader.refuseStickers(refusals);

				return;
			}

			Notifier.sticker.onUploadErrors(refusals.filter((refusal: RunActionError) => isFileRefusal(refusal)));
		},
		async createPack()
		{
			const isSaved = await this.save(StickerService.getInstance().createPack({
				items: this.uploadedStickers,
				type: StickerPackType.custom,
				name: this.packName,
			}));

			if (!isSaved)
			{
				return;
			}

			Notifier.sticker.onCreatePackComplete();
			this.$emit('close');
		},
		async updatePack()
		{
			const isSaved = await this.save(StickerService.getInstance().updatePack({
				items: this.uploadedStickers,
				id: this.pack.id,
				type: this.pack.type,
				name: this.packName,
			}));

			if (!isSaved)
			{
				return;
			}

			Notifier.sticker.onUpdatePackComplete();
			this.$emit('close');
		},
		loc(phraseCode: string, replacements: JsonObject = {}): string
		{
			return Loc.getMessage(phraseCode, replacements);
		},
	},
	template: `
		<Teleport :to="contentContainer">
			<div class="bx-im-sticker-pack-form__section">
				<StickerPackFormHeader />
				<UploaderWidget
					ref="uploader"
					:withAnimatedStickers="withAnimatedStickers"
					:isSaving="isSaving"
					@uploadedStickers="onUploadedStickers"
				/>
			</div>
			<div
				v-if="hasUploadedStickers || isUpdateMode"
				class="bx-im-sticker-pack-form__section"
			>
				<div class="bx-im-sticker-pack-form__pack-title">
					{{ loc('IM_STICKER_PACK_FORM_PACK_NAME') }}
				</div>
				<BInput v-model.trim="packName" :design="InputDesign.Primary" />
			</div>
		</Teleport>
		<Teleport :to="footerContainer">
			<div class="bx-im-sticker-pack-form__buttons">
				<UiButton
					:size="ButtonSize.MEDIUM"
					:text="saveButtonName"
					:disabled="!canSave"
					@click="onSave"
				/>
				<UiButton
					:size="ButtonSize.MEDIUM"
					:style="AirButtonStyle.PLAIN"
					:text="loc('IM_STICKER_PACK_FORM_BUTTON_CANCEL')"
					@click="$emit('close');"
				/>
			</div>
		</Teleport>
	`,
};
