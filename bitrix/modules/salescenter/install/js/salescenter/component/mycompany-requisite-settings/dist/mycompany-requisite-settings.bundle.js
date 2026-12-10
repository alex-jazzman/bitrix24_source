/* eslint-disable */
this.BX = this.BX || {};
this.BX.Salescenter = this.BX.Salescenter || {};
(function (exports, ui_vue, salescenter_manager) {
	'use strict';

	const RequisiteBlock = {
		props: ['companyId', 'isNewCompany'],
		computed: {
			loc() {
				return ui_vue.Vue.getFilteredPhrases('SC_MYCOMPANY_SETTINGS_');
			}
		},
		methods: {
			openSlider() {
				if (this.isNewCompany) {
					let url = '/crm/configs/mycompany/';
					window.open(url);
				} else {
					let url = '/crm/company/details/' + this.companyId + '/?init_mode=edit';
					salescenter_manager.Manager.openSlider(url).then(() => this.onSettings());
				}
			},
			onSettings() {
				this.$emit('on-mycompany-requisite-settings');
			}
		},
		template: `   
			<div>
				<div class="salescenter-company-contacts-text">{{loc.SC_MYCOMPANY_SETTINGS_COMPANY_REQUISITE_INFO_V2}}</div>
				<button
					type="button"
					class="salescenter-company-contacts-text salescenter-company-contacts-text--link
						salescenter-requisite-edit-button salescenter-a11y-focusable"
					@click="openSlider"
				>{{loc.SC_MYCOMPANY_SETTINGS_COMPANY_REQUISITE_EDIT}}</button>
			</div>`
	};

	exports.RequisiteBlock = RequisiteBlock;

})(this.BX.Salescenter.Component = this.BX.Salescenter.Component || {}, BX, BX.Salescenter);
//# sourceMappingURL=mycompany-requisite-settings.bundle.js.map
