/* eslint-disable */
(function (main_core_events, ui_formElements_view, ui_formElements_field, main_core, ui_section) {
	'use strict';

	class AutomationPage extends ui_formElements_field.BaseSettingsPage {
		static get type() {
			return 'automation';
		}
		constructor() {
			super();
			this.titlePage = main_core.Loc.getMessage('BIZPROC_INTRANET_SETTINGS_TITLE_PAGE_AUTOMATION') ?? '';
			this.descriptionPage = main_core.Loc.getMessage('BIZPROC_INTRANET_SETTINGS_DESCRIPTION_PAGE_AUTOMATION') ?? '';
		}
		getType() {
			return this.constructor.type;
		}
		appendSections(contentNode) {
			this.#buildAdditionalSection().renderTo(contentNode);
		}
		#buildAdditionalSection() {
			if (!this.hasValue('SECTION_MAIN')) {
				return null;
			}
			const additionalSection = new ui_section.Section(this.getValue('SECTION_MAIN'));
			const sectionSettings = new ui_formElements_field.SettingsSection({
				section: additionalSection,
				parent: this
			});
			if (this.hasValue('crm_activity_wait_for_closure_task')) {
				const showQuitField = new ui_formElements_view.Checker(this.getValue('crm_activity_wait_for_closure_task'));
				this.#subscribeAnalytics(showQuitField, 'crm_activity_wait_for_closure_task');
				AutomationPage.addToSectionHelper(showQuitField, sectionSettings);
			}
			if (this.hasValue('crm_activity_wait_for_closure_comments')) {
				const newUserField = new ui_formElements_view.Checker(this.getValue('crm_activity_wait_for_closure_comments'));
				this.#subscribeAnalytics(newUserField, 'crm_activity_wait_for_closure_comments');
				AutomationPage.addToSectionHelper(newUserField, sectionSettings);
			}
			return sectionSettings;
		}
		#subscribeAnalytics(checker, tag) {
			main_core_events.EventEmitter.subscribe(checker, 'change', () => {
				this.getAnalytic()?.addEvent(`bizproc_${tag}`, {
					tool: 'crm',
					category: 'bizproc_operations',
					event: 'settings_edit',
					type: tag,
					c_element: checker.isChecked() ? 'on' : 'off'
				});
			});
		}
	}

	main_core_events.EventEmitter.subscribe(main_core_events.EventEmitter.GLOBAL_TARGET, 'BX.Intranet.Settings:onExternalPageLoaded:automation', () => new AutomationPage());

})(BX.Event, BX.UI.FormElements, BX.UI.FormElements, BX, BX.UI);
//# sourceMappingURL=index.bundle.js.map
