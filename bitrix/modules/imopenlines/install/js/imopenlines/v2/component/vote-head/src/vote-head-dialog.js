import { type PopupOptions } from 'main.popup';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';

import 'ui.forms';

import { MessengerPopup } from 'im.v2.component.elements.popup';

import { VoteHeadService, type VoteHeadSaveResult } from 'imopenlines.v2.provider.service';

import { VoteHeadStarRating } from './components/vote-head-star-rating';

import './css/vote-head-dialog.css';

const POPUP_ID = 'imol-vote-head-popup';

// @vue/component
export const VoteHeadDialog = {
	name: 'VoteHeadDialog',
	components: { MessengerPopup, VoteHeadStarRating, UiButton },
	props:
	{
		showPopup: {
			type: Boolean,
			default: false,
		},
		bindElement: {
			type: Object,
			default: null,
		},
		sessionId: {
			type: Number,
			required: true,
		},
		rating: {
			type: Number,
			default: 0,
		},
		comment: {
			type: String,
			default: '',
		},
	},
	emits: ['close', 'saved'],
	data(): Object
	{
		return {
			currentRating: this.rating,
			currentComment: this.comment,
			isSaving: false,
		};
	},
	computed:
	{
		AirButtonStyle: () => AirButtonStyle,
		ButtonSize: () => ButtonSize,
		popupId(): string
		{
			return `${POPUP_ID}-${this.sessionId}`;
		},
		popupConfig(): PopupOptions
		{
			return {
				width: 360,
				padding: 0,
				bindElement: this.bindElement,
				bindOptions: {
					position: 'bottom',
					bindElement: this.bindElement,
				},
			};
		},
	},
	methods:
	{
		async onSave(): Promise<void>
		{
			if (this.isSaving)
			{
				return;
			}

			this.isSaving = true;

			const saved: VoteHeadSaveResult = await (new VoteHeadService()).save({
				sessionId: this.sessionId,
				rating: this.currentRating,
				comment: this.currentComment,
				previousRating: this.rating,
				previousComment: this.comment,
			});

			this.isSaving = false;

			if (!saved.rating && !saved.comment)
			{
				return;
			}

			this.$emit('saved', {
				rating: saved.rating ? this.currentRating : this.rating,
				comment: saved.comment ? this.currentComment : this.comment,
			});

			if (saved.rating && saved.comment)
			{
				this.onClose();
			}
		},
		onClose(): void
		{
			this.$emit('close');
		},
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	template: `
		<MessengerPopup v-if="showPopup" :id="popupId" :config="popupConfig" @close="onClose">
			<div class="bx-imol-vote-head">
				<div class="bx-imol-vote-head__title">{{ loc('IMOL_VOTE_HEAD_TITLE') }}</div>
				<VoteHeadStarRating v-model="currentRating" />
				<div class="ui-ctl ui-ctl-textarea ui-ctl-w100 bx-imol-vote-head__comment">
					<textarea
						class="ui-ctl-element"
						:placeholder="loc('IMOL_VOTE_HEAD_COMMENT_PLACEHOLDER')"
						v-model="currentComment"
					></textarea>
				</div>
				<div class="bx-imol-vote-head__actions">
					<UiButton
						class="--air"
						:text="loc('IMOL_VOTE_HEAD_CANCEL')"
						:style="AirButtonStyle.OUTLINE_NO_ACCENT"
						:size="ButtonSize.MEDIUM"
						@click="onClose"
					/>
					<UiButton
						class="--air"
						:text="loc('IMOL_VOTE_HEAD_SAVE')"
						:style="AirButtonStyle.FILLED"
						:size="ButtonSize.MEDIUM"
						:disabled="isSaving"
						:loading="isSaving"
						@click="onSave"
					/>
				</div>
			</div>
		</MessengerPopup>
	`,
};
