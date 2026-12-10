import { Popup } from 'main.popup';
import { Dom, Loc, Type } from 'main.core';
import { announceError } from 'salescenter.a11y';
import {MessageEdit} from "./message-edit";
import {MessageView} from "./message-view";
import {MessageControl} from "./message-control";

const MODE_VIEW = 'view';
const MODE_EDIT = 'edit';
const ERROR_HINT_TIMEOUT = 2000;

function getDescribedByIds(element: HTMLElement): string[]
{
	const value = Dom.attr(element, 'aria-describedby');

	return Type.isStringFilled(value) ? value.split(/\s+/).filter((id) => id !== '') : [];
}

function addDescribedBy(element: HTMLElement, id: string): void
{
	const ids = getDescribedByIds(element);
	if (!ids.includes(id))
	{
		ids.push(id);
	}

	Dom.attr(element, 'aria-describedby', ids.join(' '));
}

function removeDescribedBy(element: HTMLElement, id: string): void
{
	const ids = getDescribedByIds(element).filter((describedById) => describedById !== id);

	Dom.attr(element, 'aria-describedby', ids.length > 0 ? ids.join(' ') : null);
}

const MessageEditor = {
	props: {
		editor: {
			type: Object,
			required: true
		},
		isReadOnly: {
			type: Boolean,
			default: false,
		},
		selectedMode: {
			type: String,
			required: true,
		},
	},
	data()
	{
		return {
			mode: MODE_VIEW,
			text: this.editor.template,
			hasError: false,
			orderPublicUrl: this.editor.url,
			smsEditMessageMode: false
		}
	},
	beforeDestroy()
	{
		this.closePopupHint();
	},
	components:
	{
		'sms-message-edit-block'	:	MessageEdit,
		'sms-message-view-block'	:	MessageView,
		'sms-message-control-block'	:	MessageControl,
	},
	computed:
	{
		getMode()
		{
			return this.mode;
		},

		setMode(value)
		{
			this.mode = value;
		},
	},
	methods:
	{
		isEditable()
		{
			return this.mode === MODE_EDIT && !this.isReadOnly;
		},
		resetError()
		{
			this.hasError = false;
		},

		//region edit
		updateTemplate(text)
		{
			this.editor.template = text;
			this.$root.$app.sendingMethodDesc.text = text;
			this.$root.$app.sendingMethodDesc.text_modes[this.selectedMode] = text;
		},
		showPopupHint(target, message, timer)
		{
			this.closePopupHint();

			if (!target || !message)
			{
				return;
			}

			const popup = new Popup(null, target, {
				events: {
					onPopupClose: () => {
						this.closePopupHint(popup);
					},
				},
				darkMode: true,
				content: message,
				offsetLeft: target.offsetWidth,
				role: 'tooltip',
				focusTrap: false,
				closeByEsc: true,
			});

			this.popup = popup;
			this.popupTarget = target;
			addDescribedBy(target, popup.getId());

			if (timer)
			{
				setTimeout(() => {
					this.closePopupHint(popup);
				}, timer);
			}

			popup.show();
		},
		closePopupHint(popup = this.popup)
		{
			if (!popup || popup !== this.popup)
			{
				return;
			}

			if (this.popupTarget)
			{
				removeDescribedBy(this.popupTarget, popup.getId());
			}

			this.popup = null;
			this.popupTarget = null;
			popup.destroy();
		},
		showErrorHint(target)
		{
			const message = Loc.getMessage('SALESCENTER_SEND_ORDER_BY_SMS_SENDER_TEMPLATE_ERROR');

			this.showPopupHint(target, message, ERROR_HINT_TIMEOUT);
			announceError(message);
		},
		afterPressKey(e)
		{
			this.afterSavePressKey(e);
		},
		beforeBlur()
		{
			this.hasError = false;
		},
		showHasLinkErrorHint(e)
		{
			this.hasError = true;
		},
		afterSavePressKey(e)
		{
			this.reverseMode();

			if(this.hasError)
			{
				this.showErrorHint(e.target);
			}

			this.resetError();
		},
		//endregion

		//region view
		showSmsMessagePopupHint(e)
		{
			this.showPopupHint(e.target, Loc.getMessage('SALESCENTER_SMS_MESSAGE_HINT'))
		},

		hidePopupHint()
		{
			this.closePopupHint();
		},
		//endregion

		//region control
		reverseMode()
		{
			this.mode === MODE_EDIT ?
				this.mode = MODE_VIEW :
				this.mode = MODE_EDIT ;
		},

		afterSaveControl(e)
		{
			if(!this.hasError)
			{
				this.reverseMode();
			}
			else
			{
				this.showErrorHint(e.target);
			}
		},
		//endregion
	},
	template: `
		<div class="salescenter-app-payment-by-sms-item-container-sms-content">
			<div class="salescenter-app-payment-by-sms-item-container-sms-content-message">	
				<template v-if="isEditable()">
					<sms-message-edit-block				
						:text="editor.template"
						:selectedMode="selectedMode"
						v-on:edit-on-before-blur="beforeBlur"
						v-on:edit-on-after-press-key="afterPressKey"
						v-on:edit-on-update-template="updateTemplate"
						v-on:edit-on-has-link-error="showHasLinkErrorHint"
					/>
				</template> 
				<template v-else>
					<sms-message-view-block
						:text="editor.template"
						:orderPublicUrl="orderPublicUrl"
						tabindex="0"
						v-on:view-on-mouseenter="showSmsMessagePopupHint"
						v-on:view-on-mouseleave="hidePopupHint"
						v-on:focus.native="showSmsMessagePopupHint"
						v-on:blur.native="hidePopupHint"
					/>
				</template>
				<sms-message-control-block v-if="!isReadOnly"
					:editable="isEditable()"
					v-on:control-on-save="afterSaveControl"
				/>
			</div>
		</div>
	`
};

export {
	MessageEditor
}
