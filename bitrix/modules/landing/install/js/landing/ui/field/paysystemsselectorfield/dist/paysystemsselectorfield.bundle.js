/* eslint-disable */
this.BX = this.BX || {};
this.BX.Landing = this.BX.Landing || {};
this.BX.Landing.Ui = this.BX.Landing.Ui || {};
(function (exports, landing_ui_field_basefield, main_loader, main_core, landing_loc, landing_ui_field_smallswitch) {
	'use strict';

	var defaultPaySystemImage = "/bitrix/js/landing/ui/field/paysystemsselectorfield/dist/assets/default-pay-system-image.svg";

	class PaySystemsSelectorField extends landing_ui_field_basefield.BaseField {
		#disabledPaySystems;
		#allPaySystems = {
			active: [],
			recommended: []
		};
		#onFetchPaySystemsError;
		#showMorePaySystemsBtn;
		#morePaySystemsBtnSidePanelPath;
		// in milliseconds
		#minLoaderShowTime = 3000;
		constructor(options = {}) {
			super(options);
			this.#disabledPaySystems = Reflect.has(options, 'disabledPaySystems') ? options.disabledPaySystems : [];
			this.#onFetchPaySystemsError = Reflect.has(options, 'onFetchPaySystemsError') ? options.onFetchPaySystemsError : () => {};
			this.#showMorePaySystemsBtn = Reflect.has(options, 'showMorePaySystemsBtn') ? options.showMorePaySystemsBtn : false;
			this.#morePaySystemsBtnSidePanelPath = Reflect.has(options, 'morePaySystemsBtnSidePanelPath') ? options.morePaySystemsBtnSidePanelPath : '';
			main_core.Dom.clean(this.getLayout());
			this.#updateAndRenderPaySystems(true);
		}
		#getPaySystemsList() {
			return BX.ajax.runAction('crm.api.form.paysystem.list', {
				json: {}
			}).then(response => {
				return response.data;
			});
		}
		#updatePaySystems() {
			return this.#getPaySystemsList().then(paySystems => {
				const oldPaySystemIds = this.#allPaySystems.active.map(ps => ps.id).sort();
				const newPaySystemIds = paySystems.active.map(ps => ps.id).sort();
				this.#allPaySystems = paySystems;
				const result = {
					paySystems: paySystems,
					isUpdated: false
				};
				if (oldPaySystemIds.length !== newPaySystemIds.length) {
					result.isUpdated = true;
					return result;
				}
				for (let index = 0; index < oldPaySystemIds.length; index++) {
					if (oldPaySystemIds[index] !== newPaySystemIds[index]) {
						result.isUpdated = true;
						return result;
					}
				}
				return result;
			}).catch(response => {
				this.#onFetchPaySystemsError(response.errors);
			});
		}
		#updateAndRenderPaySystems(useLoaderOnFetchStart = true, minLoaderShowTime = 0) {
			if (useLoaderOnFetchStart) {
				main_core.Dom.clean(this.getLayout());
				this.#getLoader().show();
			}
			let loaderEndTime = useLoaderOnFetchStart ? Date.now() + minLoaderShowTime : null;
			return this.#updatePaySystems().then(async ({
				paySystems,
				isUpdated
			}) => {
				if (isUpdated) {
					main_core.Dom.clean(this.getLayout());
					this.#getLoader().show();
					loaderEndTime = loaderEndTime !== null ? loaderEndTime : Date.now() + minLoaderShowTime;
					await new Promise(resolve => setTimeout(resolve, loaderEndTime - Date.now()));
					this.#getLoader().hide();
					this.#renderLayout();
				}
				return paySystems;
			});
		}
		#renderLayout() {
			main_core.Dom.clean(this.getLayout());
			this.#renderActivePaySystems();
			this.#renderRecommendedPaySystems();
			if (this.#showMorePaySystemsBtn && this.#morePaySystemsBtnSidePanelPath) {
				this.#renderShowMorePaySystemsBtn();
			}
		}
		#renderRecommendedPaySystems() {
			this.#allPaySystems.recommended.forEach(paySystem => {
				main_core.Dom.append(this.#getRecommendedPaySystemsLayout(paySystem), this.getLayout());
			});
		}
		#renderShowMorePaySystemsBtn() {
			main_core.Dom.append(this.#getShowMorePaySystemsBtn(), this.getLayout());
		}
		#getShowMorePaySystemsBtn() {
			return this.cache.remember('showMorePaySystemsBtn', () => {
				const btnLayout = main_core.Tag.render`
			<button type="button" class="landing-ui-content-pay-system-more-ps">
				<span class="landing-ui-content-pay-system-more-ps-text">
					${landing_loc.Loc.getMessage('LANDING_FORM_PAY_SYSTEMS_CONNECT_OTHER_PAY_SYSTEM')}
				</span>
			</button>
			`;
				btnLayout.onclick = () => {
					BX.SidePanel.Instance.open(this.#morePaySystemsBtnSidePanelPath, {
						events: {
							onCloseComplete: event => this.#onMorePaySystemSliderClose(event)
						}
					});
				};
				return btnLayout;
			});
		}
		#getRecommendedPaySystemsLayout(paySystemData) {
			return this.cache.remember('recommendedPaySystem:' + paySystemData.id, () => {
				const paySystemLayout = this.#getDefaultPaySystemLayout(paySystemData.title, paySystemData.image);
				const connectBtnLayout = main_core.Tag.render`
					<div class="landing-ui-field-pay-system-selector-connect-recommended">
						${landing_loc.Loc.getMessage('LANDING_FORM_PAY_SYSTEMS_CONNECT_RECOMMENDED_PAY_SYSTEM_TEXT')}
					</div>
				`;
				main_core.Event.bind(connectBtnLayout, 'click', () => BX.SidePanel.Instance.open(paySystemData.editPath, {
					events: {
						onCloseComplete: event => {
							this.#onRecommendedSliderClose(event);
						}
					}
				}));
				main_core.Dom.append(connectBtnLayout, paySystemLayout);
				return paySystemLayout;
			});
		}
		#getActivePaySystemLayout(paySystemData) {
			return this.cache.remember('formPaySystem:' + paySystemData.id, () => {
				const paySystemLayout = this.#getDefaultPaySystemLayout(paySystemData.title, paySystemData.image ?? defaultPaySystemImage);
				const switcher = new landing_ui_field_smallswitch.SmallSwitch({
					value: this.#isPaySystemActiveInForm(paySystemData.id)
				});
				main_core.Dom.addClass(switcher.getLayout(), 'landing-ui-field-pay-system-selector-ps-switch');
				main_core.Dom.append(switcher.getLayout(), paySystemLayout);
				switcher.subscribe('onChange', () => this.#onPaySystemSwitchChange(paySystemData));
				return paySystemLayout;
			});
		}
		getValue() {
			return {
				allPaySystems: {
					...this.#allPaySystems
				},
				disabledPaySystems: [...this.#disabledPaySystems]
			};
		}
		#onRecommendedSliderClose(event) {
			this.#updateAndRenderPaySystems(false, this.#minLoaderShowTime);
		}
		#renderActivePaySystems() {
			const paySystemSortRule = (paySystem1, paySystem2) => {
				// sort by active status
				const paySystem1ActivationStatus = this.#isPaySystemActiveInForm(paySystem1.id);
				const paySystem2ActivationStatus = this.#isPaySystemActiveInForm(paySystem2.id);
				if (paySystem1ActivationStatus !== paySystem2ActivationStatus) {
					return paySystem1ActivationStatus ? -1 : 1;
				}

				// sort by id
				return paySystem2.id - paySystem1.id;
			};
			this.#allPaySystems.active.sort(paySystemSortRule).forEach(paySystem => {
				main_core.Dom.append(this.#getActivePaySystemLayout(paySystem), this.getLayout());
			});
		}
		#isPaySystemActiveInForm(paySystemId) {
			return !this.#disabledPaySystems.includes(paySystemId);
		}
		#onPaySystemSwitchChange(paySystemData) {
			if (this.#isPaySystemActiveInForm(paySystemData.id)) {
				this.#disabledPaySystems.push(paySystemData.id);
			} else {
				this.#disabledPaySystems.splice(this.#disabledPaySystems.indexOf(paySystemData.id), 1);
			}
			this.emit('onChange');
		}
		#getDefaultPaySystemLayout(title, image) {
			const paySystemLayout = main_core.Tag.render`
			<div class="landing-ui-field-pay-system-selector-ps-wrapper">
				<div class="landing-ui-field-pay-system-selector-ps-img"></div>
			</div>
		`;
			main_core.Dom.append(main_core.Tag.render`<img src="${image}">`, paySystemLayout.children[0]);
			main_core.Dom.append(main_core.Tag.render`<div class="landing-ui-field-pay-system-ps-title">${main_core.Text.encode(title)}</div>`, paySystemLayout);
			return paySystemLayout;
		}
		#getLoader() {
			return this.cache.remember('loader', () => new main_loader.Loader({
				target: this.layout,
				size: 50,
				mode: 'inline',
				offset: {
					top: '5px',
					left: '250px'
				}
			}));
		}
		#onMorePaySystemSliderClose(event) {
			this.#updateAndRenderPaySystems(false, this.#minLoaderShowTime);
		}
	}

	exports.PaySystemsSelectorField = PaySystemsSelectorField;

})(this.BX.Landing.Ui.Field = this.BX.Landing.Ui.Field || {}, BX.Landing.UI.Field, BX, BX, BX.Landing, BX.Landing.UI.Field);
//# sourceMappingURL=paysystemsselectorfield.bundle.js.map
