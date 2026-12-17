export const Panel = Object.freeze({
	ExtensionName: 'crm.entity-editor.description-language-panel',
	SliderUrl: 'crm:system-field-description-language-panel',
	SliderWidth: 700,
});

export const ClassName = Object.freeze({
	Content: 'crm-system-field-lang-panel',
	Confirming: 'crm-system-field-lang-panel--confirming',
	Header: 'crm-system-field-lang-panel__header',
	Warning: 'crm-system-field-lang-panel__warning',
	Rows: 'crm-system-field-lang-panel__rows',
	Row: 'crm-system-field-lang-panel__row',
	RowLabel: 'crm-system-field-lang-panel__row-label',
	RowError: 'crm-system-field-lang-panel__row-error',
	RowMeta: 'crm-system-field-lang-panel__row-meta',
	RowCounter: 'crm-system-field-lang-panel__row-counter',
	RowState: 'crm-system-field-lang-panel__row-state',
	RowNote: 'crm-system-field-lang-panel__row-note',
	Picker: 'crm-system-field-lang-panel__picker',
	PickerList: 'crm-system-field-lang-panel__picker-list',
	PickerEmpty: 'crm-system-field-lang-panel__picker-empty',
	FooterGap: 'crm-system-field-lang-panel__footer-gap',
	FooterReset: 'crm-system-field-lang-panel__footer-reset',
	FooterResetConfirm: 'crm-system-field-lang-panel__footer-reset-confirm',
	FooterResetCancel: 'crm-system-field-lang-panel__footer-reset-cancel',
});

/**
 * The class the product draws the message of a field with (`ui.entity-editor`). The panel opens over
 * the form of the settings of a field, so the stylesheet of the editor of entities is on the page
 * already and no dependency of our own is added for it.
 */
export const ProductClassName = Object.freeze({
	FieldError: 'ui-entity-editor-user-field-setting-error-text',
});

/** The state of a row of a language (ALG-40). */
export const RowState = Object.freeze({
	Current: 'current',
	Filled: 'filled',
	ProductDefault: 'productDefault',
	Empty: 'empty',
});
