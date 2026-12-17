/* eslint-disable */
(function (main_core, main_sidepanel) {
	'use strict';

	main_core.Event.bind(document, 'click', event => {
		const target = event.target;
		if (!main_core.Type.isElementNode(target)) {
			return;
		}
		if (!target.matches('input[name="cancel"]')) {
			return;
		}
		const formId = target.closest('form')?.id;
		if (formId !== 'form_CRM_TAX_EDIT_FORM' && formId !== 'form_CRM_VAT_EDIT') {
			return;
		}
		const slider = main_sidepanel.SidePanel.Instance.getSliderByWindow(window);
		if (!slider?.isOpen()) {
			return;
		}
		event.preventDefault();
		event.stopPropagation();
		slider.close();
	}, true);

})(BX, BX.SidePanel);
//# sourceMappingURL=tax-form-cancel.bundle.js.map
