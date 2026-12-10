/* eslint-disable */
this.BX = this.BX || {};
this.BX.Salescenter = this.BX.Salescenter || {};
this.BX.Salescenter.Component = this.BX.Salescenter.Component || {};
(function (exports, main_core_events, main_popup, main_core, salescenter_a11y, salescenter_manager, ui_vue) {
	'use strict';

	const Error = {
		props: {
			error: {
				type: Object,
				required: true
			}
		},
		methods: {
			openSlider() {
				this.error.fixer().then(() => this.onConfigure(this.error));
			},
			onConfigure(data) {
				this.$emit('on-configure', new main_core_events.BaseEvent({
					data
				}));
			}
		},
		template: `
		<div class="ui-alert ui-alert-warning ui-alert-xs ui-alert-icon-danger salescenter-app-payment-by-sms-item-container-alert">
			<span class="ui-alert-message">
				{{error.text}}
			</span>
			<span
				v-if="error.fixer && error.fixText"
				class="salescenter-app-payment-by-sms-item-container-alert-config"
				@click="openSlider()"
			>
				{{error.fixText}}
			</span>
		</div>
	`
	};

	const MessageControl = {
		props: {
			editable: {
				type: Boolean,
				required: true
			}
		},
		computed: {
			classObject() {
				return {
					'salescenter-app-payment-by-sms-item-container-sms-content-edit': true,
					'salescenter-app-payment-by-sms-item-container-sms-content-save': this.editable
				};
			}
		},
		methods: {
			onSave(e) {
				this.$emit('control-on-save', e);
			}
		},
		template: `
		<div :class="classObject" @click="onSave($event)"></div>
	`
	};

	const MessageEdit = {
		props: {
			text: {
				type: String,
				required: true
			},
			selectedMode: {
				type: String,
				required: true
			}
		},
		computed: {
			classObject() {
				return {
					'salescenter-app-payment-by-sms-item-container-sms-content-message-text ': true,
					'salescenter-app-payment-by-sms-item-container-sms-content-message-text-edit': true
				};
			}
		},
		methods: {
			updateMessage(e) {
				this.text = e.target.innerText;
				this.$emit('edit-on-update-template', this.text);
			},
			isHasLink() {
				return this.text.match(/#LINK#/);
			},
			saveSmsTemplate(smsText) {
				BX.ajax.runComponentAction("bitrix:salescenter.app", "saveSmsTemplate", {
					mode: "class",
					data: {
						smsTemplate: smsText,
						mode: this.selectedMode
					},
					analyticsLabel: 'salescenterSmsTemplateChange'
				}).catch(response => {
					const errorMessage = response.errors.map(err => {
						return err.message;
					}).join("; ");
					alert(errorMessage);
				});
			},
			adjustUpdateMessage(e) {
				this.updateMessage(e);
				if (!this.isHasLink()) {
					this.showErrorHasLink(e);
				} else {
					this.saveSmsTemplate(this.text);
				}
			},
			onPressKey(e) {
				if (e.code === "Enter") {
					this.adjustUpdateMessage(e);
					this.afterPressKey(e);
				}
			},
			onBlur(e) {
				this.beforeBlur();
				this.adjustUpdateMessage(e);
			},
			afterPressKey(e) {
				this.$emit('edit-on-after-press-key', e);
			},
			beforeBlur(e) {
				this.$emit('edit-on-before-blur', e);
			},
			showErrorHasLink(e) {
				this.$emit('edit-on-has-link-error', e);
			}
		},
		template: `

		<div 
			contenteditable="true"	
			:class="classObject"
			@blur="onBlur($event)"
			@keydown="onPressKey($event)"
		>{{text}}
</div>

	`
	};

	let viewCounter = 0;
	const MessageView = {
		props: {
			text: {
				type: String,
				required: true
			},
			orderPublicUrl: {
				type: String,
				required: true
			}
		},
		data() {
			viewCounter += 1;
			return {
				viewId: `salescenter-sms-message-view-${viewCounter}`
			};
		},
		computed: {
			classObject() {
				return {
					'salescenter-app-payment-by-sms-item-container-sms-content-message-text': true
				};
			}
		},
		methods: {
			onMouseenter(e) {
				this.$emit('view-on-mouseenter', e);
			},
			onMouseleave() {
				this.$emit('view-on-mouseleave');
			},
			getSmsMessage() {
				let link = `<span class="salescenter-app-payment-by-sms-item-container-sms-content-message-link">${this.orderPublicUrl}</span><span class="salescenter-app-payment-by-sms-item-container-sms-content-message-link-ref">xxxxx</span>` + ` `;
				let text = this.text;
				return main_core.Text.encode(text).replace(/#LINK#/g, link);
			}
		},
		template: `
		<div 
			v-html="getSmsMessage()"
			:id="viewId"
			role="note"
			:aria-labelledby="viewId"
			contenteditable="false" 
			:class="classObject" 
			v-on:mouseenter="onMouseenter($event)" 
			v-on:mouseleave="onMouseleave"
		/>
	`
	};

	const MODE_VIEW = 'view';
	const MODE_EDIT = 'edit';
	const ERROR_HINT_TIMEOUT = 2000;
	function getDescribedByIds(element) {
		const value = main_core.Dom.attr(element, 'aria-describedby');
		return main_core.Type.isStringFilled(value) ? value.split(/\s+/).filter(id => id !== '') : [];
	}
	function addDescribedBy(element, id) {
		const ids = getDescribedByIds(element);
		if (!ids.includes(id)) {
			ids.push(id);
		}
		main_core.Dom.attr(element, 'aria-describedby', ids.join(' '));
	}
	function removeDescribedBy(element, id) {
		const ids = getDescribedByIds(element).filter(describedById => describedById !== id);
		main_core.Dom.attr(element, 'aria-describedby', ids.length > 0 ? ids.join(' ') : null);
	}
	const MessageEditor = {
		props: {
			editor: {
				type: Object,
				required: true
			},
			isReadOnly: {
				type: Boolean,
				default: false
			},
			selectedMode: {
				type: String,
				required: true
			}
		},
		data() {
			return {
				mode: MODE_VIEW,
				text: this.editor.template,
				hasError: false,
				orderPublicUrl: this.editor.url,
				smsEditMessageMode: false
			};
		},
		beforeDestroy() {
			this.closePopupHint();
		},
		components: {
			'sms-message-edit-block': MessageEdit,
			'sms-message-view-block': MessageView,
			'sms-message-control-block': MessageControl
		},
		computed: {
			getMode() {
				return this.mode;
			},
			setMode(value) {
				this.mode = value;
			}
		},
		methods: {
			isEditable() {
				return this.mode === MODE_EDIT && !this.isReadOnly;
			},
			resetError() {
				this.hasError = false;
			},
			//region edit
			updateTemplate(text) {
				this.editor.template = text;
				this.$root.$app.sendingMethodDesc.text = text;
				this.$root.$app.sendingMethodDesc.text_modes[this.selectedMode] = text;
			},
			showPopupHint(target, message, timer) {
				this.closePopupHint();
				if (!target || !message) {
					return;
				}
				const popup = new main_popup.Popup(null, target, {
					events: {
						onPopupClose: () => {
							this.closePopupHint(popup);
						}
					},
					darkMode: true,
					content: message,
					offsetLeft: target.offsetWidth,
					role: 'tooltip',
					focusTrap: false,
					closeByEsc: true
				});
				this.popup = popup;
				this.popupTarget = target;
				addDescribedBy(target, popup.getId());
				if (timer) {
					setTimeout(() => {
						this.closePopupHint(popup);
					}, timer);
				}
				popup.show();
			},
			closePopupHint(popup = this.popup) {
				if (!popup || popup !== this.popup) {
					return;
				}
				if (this.popupTarget) {
					removeDescribedBy(this.popupTarget, popup.getId());
				}
				this.popup = null;
				this.popupTarget = null;
				popup.destroy();
			},
			showErrorHint(target) {
				const message = main_core.Loc.getMessage('SALESCENTER_SEND_ORDER_BY_SMS_SENDER_TEMPLATE_ERROR');
				this.showPopupHint(target, message, ERROR_HINT_TIMEOUT);
				salescenter_a11y.announceError(message);
			},
			afterPressKey(e) {
				this.afterSavePressKey(e);
			},
			beforeBlur() {
				this.hasError = false;
			},
			showHasLinkErrorHint(e) {
				this.hasError = true;
			},
			afterSavePressKey(e) {
				this.reverseMode();
				if (this.hasError) {
					this.showErrorHint(e.target);
				}
				this.resetError();
			},
			//endregion

			//region view
			showSmsMessagePopupHint(e) {
				this.showPopupHint(e.target, main_core.Loc.getMessage('SALESCENTER_SMS_MESSAGE_HINT'));
			},
			hidePopupHint() {
				this.closePopupHint();
			},
			//endregion

			//region control
			reverseMode() {
				this.mode === MODE_EDIT ? this.mode = MODE_VIEW : this.mode = MODE_EDIT;
			},
			afterSaveControl(e) {
				if (!this.hasError) {
					this.reverseMode();
				} else {
					this.showErrorHint(e.target);
				}
			}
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

	const SenderList = {
		props: ['list', 'initSelected', 'settingUrl'],
		computed: {
			selectedSender() {
				return this.list.find(sender => sender.id === this.selected);
			},
			selectedSenderName() {
				return this.selectedSender ? this.selectedSender.name : '';
			},
			localize() {
				return ui_vue.Vue.getFilteredPhrases('SALESCENTER_SENDER_LIST_CONTENT_');
			}
		},
		data() {
			return {
				selected: null
			};
		},
		beforeDestroy() {
			this.popupMenu?.destroy();
			this.popupMenu = null;
		},
		created() {
			if (this.initSelected) {
				this.onSelectedSender(this.initSelected);
			} else if (this.list && this.list.length > 0) {
				this.onSelectedSender(this.list[0].id);
			}
		},
		methods: {
			openSlider() {
				salescenter_manager.Manager.openSlider(this.settingUrl).then(() => this.onConfigure());
			},
			onConfigure() {
				this.$emit('on-configure');
			},
			onSelectedSender(value) {
				this.selected = value;
				this.$emit('on-selected', value);
			},
			render(target, array) {
				let menuItems = [];
				let setItem = ev => {
					this.onSelectedSender(ev.currentTarget.getAttribute('data-item-sender-value'));
					this.popupMenu.close();
				};
				for (let index in array) {
					if (!array.hasOwnProperty(index)) {
						continue;
					}
					menuItems.push({
						text: array[index].name,
						dataset: {
							'itemSenderValue': array[index].id
						},
						onclick: setItem
					});
				}
				menuItems.push({
					text: this.localize.SALESCENTER_SENDER_LIST_CONTENT_SETTINGS,
					onclick: () => {
						this.openSlider();
						this.popupMenu.close();
					}
				});
				this.popupMenu?.destroy();
				this.popupMenu = new main_popup.PopupMenuWindow(salescenter_a11y.withMenuDefaults({
					bindElement: target,
					items: menuItems
				}, main_core.Loc.getMessage('SALESCENTER_A11Y_SENDER_MENU_ARIA')));
				salescenter_a11y.bindMenuButton(target, this.popupMenu);
				this.popupMenu.show();
			},
			onKeydown(event) {
				if (['Enter', ' ', 'ArrowDown'].includes(event.key)) {
					event.preventDefault();
					this.render(this.$refs.senderButton, this.list);
				}
			}
		},
		template: `
		<div class="salescenter-app-payment-by-sms-item-container-sms-content-info">
			<slot name="sms-sender-list-text-send-from"></slot>
			<span
				ref="senderButton"
				role="button"
				tabindex="0"
				aria-haspopup="menu"
				aria-expanded="false"
				@click="render($refs.senderButton, list)"
				@keydown="onKeydown"
			>{{selectedSenderName}}</span>
		</div>
	`
	};

	const UserAvatar = {
		props: {
			manager: {
				type: Object,
				required: true
			}
		},
		computed: {
			avatarStyle() {
				let url = this.manager.photo ? {
					'background-image': 'url(' + this.manager.photo + ')'
				} : null;
				return [url];
			}
		},
		template: `
		<div class="salescenter-app-payment-by-sms-item-container-sms-user">
			<div class="salescenter-app-payment-by-sms-item-container-sms-user-avatar" :style="avatarStyle"></div>
			<div class="salescenter-app-payment-by-sms-item-container-sms-user-name">{{manager.name}}</div>
		</div>
	`
	};

	exports.Error = Error;
	exports.MessageControl = MessageControl;
	exports.MessageEdit = MessageEdit;
	exports.MessageEditor = MessageEditor;
	exports.MessageView = MessageView;
	exports.SenderList = SenderList;
	exports.UserAvatar = UserAvatar;

})(this.BX.Salescenter.Component.StageBlock = this.BX.Salescenter.Component.StageBlock || {}, BX.Event, BX.Main, BX, BX.Salescenter.A11y, BX.Salescenter, BX);
//# sourceMappingURL=sms-message.bundle.js.map
