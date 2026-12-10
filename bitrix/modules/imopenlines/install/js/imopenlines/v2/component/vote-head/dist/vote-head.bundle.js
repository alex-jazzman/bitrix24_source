/* eslint-disable */
this.BX = this.BX || {};
this.BX.OpenLines = this.BX.OpenLines || {};
this.BX.OpenLines.v2 = this.BX.OpenLines.v2 || {};
(function (exports, ui_vue3_components_button, ui_forms, im_v2_component_elements_popup, imopenlines_v2_provider_service, ui_iconSet_api_vue) {
	'use strict';

	const MAX_RATING = 5;
	const STAR_SIZE = 28;

	// @vue/component
	const VoteHeadStarRating = {
		name: 'VoteHeadStarRating',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			modelValue: {
				type: Number,
				default: 0
			}
		},
		emits: ['update:modelValue'],
		data() {
			return {
				hovered: 0
			};
		},
		computed: {
			SolidIcons: () => ui_iconSet_api_vue.Solid,
			StarSize: () => STAR_SIZE,
			stars() {
				return Array.from({
					length: MAX_RATING
				}, (_, index) => index + 1);
			}
		},
		methods: {
			isActive(star) {
				const value = this.hovered > 0 ? this.hovered : this.modelValue;
				return star <= value;
			},
			onSelect(star) {
				this.$emit('update:modelValue', star);
			},
			onHover(star) {
				this.hovered = star;
			},
			onLeave() {
				this.hovered = 0;
			}
		},
		template: `
		<div class="bx-imol-vote-head__stars" @mouseleave="onLeave">
			<span
				v-for="star in stars"
				:key="star"
				class="bx-imol-vote-head__star"
				:class="{ '--active': isActive(star) }"
				@click="onSelect(star)"
				@mouseenter="onHover(star)"
			>
				<BIcon :name="SolidIcons.FAVORITE" :size="StarSize" />
			</span>
		</div>
	`
	};

	const POPUP_ID = 'imol-vote-head-popup';

	// @vue/component
	const VoteHeadDialog = {
		name: 'VoteHeadDialog',
		components: {
			MessengerPopup: im_v2_component_elements_popup.MessengerPopup,
			VoteHeadStarRating,
			UiButton: ui_vue3_components_button.Button
		},
		props: {
			showPopup: {
				type: Boolean,
				default: false
			},
			bindElement: {
				type: Object,
				default: null
			},
			sessionId: {
				type: Number,
				required: true
			},
			rating: {
				type: Number,
				default: 0
			},
			comment: {
				type: String,
				default: ''
			}
		},
		emits: ['close', 'saved'],
		data() {
			return {
				currentRating: this.rating,
				currentComment: this.comment,
				isSaving: false
			};
		},
		computed: {
			AirButtonStyle: () => ui_vue3_components_button.AirButtonStyle,
			ButtonSize: () => ui_vue3_components_button.ButtonSize,
			popupId() {
				return `${POPUP_ID}-${this.sessionId}`;
			},
			popupConfig() {
				return {
					width: 360,
					padding: 0,
					bindElement: this.bindElement,
					bindOptions: {
						position: 'bottom',
						bindElement: this.bindElement
					}
				};
			}
		},
		methods: {
			async onSave() {
				if (this.isSaving) {
					return;
				}
				this.isSaving = true;
				const saved = await new imopenlines_v2_provider_service.VoteHeadService().save({
					sessionId: this.sessionId,
					rating: this.currentRating,
					comment: this.currentComment,
					previousRating: this.rating,
					previousComment: this.comment
				});
				this.isSaving = false;
				if (!saved.rating && !saved.comment) {
					return;
				}
				this.$emit('saved', {
					rating: saved.rating ? this.currentRating : this.rating,
					comment: saved.comment ? this.currentComment : this.comment
				});
				if (saved.rating && saved.comment) {
					this.onClose();
				}
			},
			onClose() {
				this.$emit('close');
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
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
	`
	};

	exports.VoteHeadDialog = VoteHeadDialog;

})(this.BX.OpenLines.v2.Component = this.BX.OpenLines.v2.Component || {}, BX.Vue3.Components, BX, BX.Messenger.v2.Component.Elements, BX.OpenLines.v2.Provider.Service, BX.UI.IconSet);
//# sourceMappingURL=vote-head.bundle.js.map
