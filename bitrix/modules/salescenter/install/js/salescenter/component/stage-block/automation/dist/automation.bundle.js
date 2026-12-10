/* eslint-disable */
this.BX = this.BX || {};
this.BX.Salescenter = this.BX.Salescenter || {};
this.BX.Salescenter.Component = this.BX.Salescenter.Component || {};
(function (exports, main_core, main_popup, salescenter_a11y) {
	'use strict';

	const SelectArrow = {
		template: `
			<span class="salescenter-app-payment-by-sms-item-container-select-arrow" /> 
`
	};

	const OPEN_KEYS = new Set(['Enter', ' ', 'ArrowDown']);
	const StageList = {
		props: {
			stages: {
				type: Array,
				required: true
			},
			editable: {
				type: Boolean,
				required: true
			}
		},
		components: {
			'select-arrow-block': SelectArrow
		},
		computed: {
			selectedStage() {
				return this.stages.find(stage => stage.selected) ?? null;
			},
			classesObject() {
				return {
					'salescenter-app-payment-by-sms-item-container-select-inner': true
				};
			}
		},
		methods: {
			styleObject(stage) {
				return {
					background: stage.color
				};
			},
			showSelectPopup(target, options, focusOnShow = false) {
				if (!target || !this.editable) {
					return;
				}
				if (this.selectPopup && this.selectPopup.isShown()) {
					return;
				}
				const content = this.getSelectPopupContent(options);
				const popup = new main_popup.Popup(null, target, salescenter_a11y.withMenuDefaults({
					role: 'menu',
					// A menu keeps the focus on its button and is left with Tab, so it has no focus trap.
					focusTrap: false,
					closeByEsc: true,
					autoHide: true,
					width: 250,
					offsetTop: 5,
					events: {
						onPopupClose: () => {
							popup.destroy();
						}
					},
					content
				}, main_core.Loc.getMessage('SALESCENTER_A11Y_STAGE_MENU_ARIA')));
				salescenter_a11y.bindMenuButton(target, popup);
				popup.subscribe('onClose', () => {
					if (content.contains(document.activeElement)) {
						target.focus();
					}
				});
				this.selectPopup = popup;
				this.selectPopup.show();
				if (focusOnShow) {
					this.focusSelectedOption();
				}
			},
			focusSelectedOption() {
				const selectOptions = this.getSelectOptions();
				const selectedId = this.selectedStage ? String(this.selectedStage.id) : null;
				const selectedIndex = selectOptions.findIndex(option => option.getAttribute('data-item-value') === selectedId);
				this.focusOption(Math.max(selectedIndex, 0));
			},
			onButtonKeydown(event) {
				if (!this.editable) {
					return;
				}
				const isShown = Boolean(this.selectPopup && this.selectPopup.isShown());
				if (!isShown) {
					if (OPEN_KEYS.has(event.key)) {
						event.preventDefault();
						this.showSelectPopup(event.currentTarget, this.stages, true);
					}
					return;
				}
				switch (event.key) {
					case 'ArrowDown':
						event.preventDefault();
						this.focusOption(0);
						break;
					case 'ArrowUp':
						event.preventDefault();
						this.focusOption(-1);
						break;
					case 'Enter':
					case ' ':
						event.preventDefault();
						this.selectPopup.close();
						break;
					case 'Tab':
						this.selectPopup.close();
						break;
				}
			},
			getSelectOptions() {
				return this.selectPopupContent ? [...this.selectPopupContent.querySelectorAll('[role="menuitem"]')] : [];
			},
			focusOption(index) {
				const selectOptions = this.getSelectOptions();
				if (selectOptions.length === 0) {
					return;
				}
				const normalizedIndex = (index + selectOptions.length) % selectOptions.length;
				selectOptions[normalizedIndex].focus();
			},
			onPopupKeydown(event) {
				const selectOptions = this.getSelectOptions();
				const currentIndex = selectOptions.indexOf(document.activeElement);
				switch (event.key) {
					case 'ArrowDown':
						event.preventDefault();
						this.focusOption(currentIndex + 1);
						break;
					case 'ArrowUp':
						event.preventDefault();
						this.focusOption(currentIndex < 0 ? -1 : currentIndex - 1);
						break;
					case 'Home':
						event.preventDefault();
						this.focusOption(0);
						break;
					case 'End':
						event.preventDefault();
						this.focusOption(-1);
						break;
					case 'Enter':
					case ' ':
						event.preventDefault();
						if (currentIndex >= 0) {
							selectOptions[currentIndex].click();
						}
						break;
					case 'Tab':
						this.selectPopup?.close();
						break;
				}
			},
			getSelectPopupContent(options) {
				if (!this.selectPopupContent) {
					this.selectPopupContent = main_core.Tag.render`<div class="salescenter-app-payment-by-sms-select-popup"></div>`;
					main_core.Event.bind(this.selectPopupContent, 'keydown', this.onPopupKeydown.bind(this));
					const onClickOptionHandler = event => {
						this.onChooseSelectOption(event);
					};
					for (let i = 0; i < options.length; i++) {
						const option = main_core.Tag.render`
						<div
							data-item-value="${options[i].id}"
							role="menuitem"
							tabindex="-1"
							class="salescenter-app-payment-by-sms-select-popup-option"
							style="background-color:${options[i].color ? options[i].color : ''};"
							onclick="${onClickOptionHandler.bind(this)}"
						>
							${main_core.Text.encode(options[i].name)}
						</div>
					`;
						if (options[i].colorText === 'light') {
							option.style.color = '#fff';
						}
						main_core.Dom.append(option, this.selectPopupContent);
					}
				}
				return this.selectPopupContent;
			},
			onChooseSelectOption(event) {
				const currentOption = this.$refs.selectedOptions;
				currentOption.textContent = event.currentTarget.textContent;
				currentOption.style.color = event.currentTarget.style.color;
				currentOption.nextElementSibling.style.borderColor = event.currentTarget.style.color;
				currentOption.parentNode.style.background = event.currentTarget.style.backgroundColor;
				this.$emit('on-choose-select-option', {
					data: event.currentTarget.getAttribute('data-item-value')
				});
				this.selectPopup.close();
			}
		},
		template: `
		<div class="salescenter-app-payment-by-sms-item-container-select">
			<div class="salescenter-app-payment-by-sms-item-container-select-text">
				<slot name="stage-list-text"/>
			</div>
			<template v-if="selectedStage">
				<div 
					:class="classesObject" 
					:style="styleObject(selectedStage)"
					:role="editable ? 'button' : null"
					:tabindex="editable ? 0 : null"
					:aria-haspopup="editable ? 'menu' : null"
					:aria-expanded="editable ? 'false' : null"
					v-on:click="showSelectPopup($event.currentTarget, stages)"
					v-on:keydown="onButtonKeydown"
				>
					<div
						ref="selectedOptions"
						class="salescenter-app-payment-by-sms-item-container-select-item"
					>{{selectedStage.name}}</div>
					<select-arrow-block/>
				</div>
			</template>
		</div>
	`
	};

	exports.StageList = StageList;

})(this.BX.Salescenter.Component.StageBlock = this.BX.Salescenter.Component.StageBlock || {}, BX, BX.Main, BX.Salescenter.A11y);
//# sourceMappingURL=automation.bundle.js.map
