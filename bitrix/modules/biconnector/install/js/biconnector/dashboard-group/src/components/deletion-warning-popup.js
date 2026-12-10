import type { BitrixVueComponentProps } from 'ui.vue3';
import { Popup as MainPopup, type PopupOptions } from 'main.popup';
import { BIcon } from 'ui.icon-set.api.vue';
import { Outline } from 'ui.icon-set.api.core';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';

export const DeletionWarningPopup: BitrixVueComponentProps = {
	emits: ['confirm', 'close'],
	props: {
		// The removal confirmed in the selector keeps its item, so the focus may go back to it.
		restoreFocusOnConfirm: {
			type: Boolean,
			default: false,
		},
	},
	setup(): Object
	{
		return {
			ButtonSize,
			AirButtonStyle,
			Outline,
		};
	},
	data(): Object
	{
		return {
			popupId: 'biconnector-dashboard-deletion',
			titleId: 'biconnector-dashboard-deletion-title',
			textId: 'biconnector-dashboard-deletion-text',
			dontShow: false,
			confirmed: false,
		};
	},
	computed: {
		popupOptions(): PopupOptions
		{
			return {
				id: this.popupId,
				className: 'biconnector-dashboard-group-confirm-popup',
				ariaLabelledBy: this.titleId,
				ariaDescribedBy: this.textId,
				focusTrap: true,
				closeByEsc: true,
				content: this.$refs.content,
				width: 410,
				padding: 12,
				borderRadius: '16px',
				autoHide: true,
				overlay: true,
				events: {
					onPopupClose: this.closePopup,
				},
				fixed: true,
			};
		},
	},
	methods: {
		closePopup(): void
		{
			if (!this.popupInstance)
			{
				return;
			}

			const popup: MainPopup = this.popupInstance;
			this.popupInstance = null;
			if (this.confirmed && !this.restoreFocusOnConfirm)
			{
				// The removed element is gone, so the owner of the list puts the focus itself.
				popup.getFocusTrap()?.setRestoreFocus(false);
			}
			popup.destroy();
			this.$emit('close', { confirmed: this.confirmed });
		},
		onConfirm(): void
		{
			if (!this.popupInstance)
			{
				return;
			}

			this.confirmed = true;
			this.$emit('confirm', { dontShow: this.dontShow });
			this.closePopup();
		},
		getPopupText(): string
		{
			return this.$Bitrix.Loc.getMessage('BI_GROUP_SAVE_WARN_TEXT_MSGVER_1');
		},
	},
	mounted(): void
	{
		// Kept out of the reactive data: a proxy of the popup cannot reach its private fields.
		this.popupInstance = new MainPopup(this.popupOptions);
		this.popupInstance.show();
	},
	beforeUnmount(): void
	{
		this.closePopup();
	},
	components: {
		BIcon,
		UiButton,
	},
	template: `
		<div ref="content" class="group-warn-popup">
			<div class="group-warn-popup-title-block">
				<div class="group-warn-popup-title" :id="titleId">
					{{ $Bitrix.Loc.getMessage('BI_GROUP_SAVE_WARN_TITLE') }}
				</div>
				<button
					type="button"
					class="group-warn-popup-close"
					:aria-label="$Bitrix.Loc.getMessage('BI_GROUP_CLOSE_ARIA')"
					@click="closePopup"
				>
					<BIcon
						:name="Outline.CROSS_L"
						:size="24"
						color="#A7A7A7"
						aria-hidden="true"
					></BIcon>
				</button>
			</div>
			<div class="group-warn-popup-box" :id="textId" v-html="getPopupText()"></div>
			<div class="group-warn-popup-buttons">
				<UiButton
					:text="$Bitrix.Loc.getMessage('BI_GROUP_SAVE_WARN_YES')"
					:size="ButtonSize.MEDIUM"
					:style="AirButtonStyle.FILLED"
					@click="onConfirm"
				/>
				<UiButton
					:text="$Bitrix.Loc.getMessage('BI_GROUP_SAVE_WARN_NO')"
					:size="ButtonSize.MEDIUM"
					:style="AirButtonStyle.PLAIN"
					@click="closePopup"
				/>
			</div>
		</div>
	`,
};
