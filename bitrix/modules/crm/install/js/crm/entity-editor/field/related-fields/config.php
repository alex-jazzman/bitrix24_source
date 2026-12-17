<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/related-fields.bundle.js',
	'css' => './dist/related-fields.bundle.css',
	'rel' => [
		'core_money_editor',
		'crm.entity-editor.field.address.base',
		'crm.entity-editor.field.phone-number-input',
		'currency.money-editor',
		'date',
		'main.core',
		'main.popup',
		'ui.buttons',
		'ui.dialogs.checkbox-list',
		'ui.entity-selector',
		'ui.icon-set.outline',
		'ui.system.dialog',
		'ui.system.input',
		'ui.system.skeleton',
		'ui.system.typography',
	],
	'skip_core' => false,
	'settings' => [
		// the ui.icon-set icon of a multifield value type; OTHER is for a value type not listed
		'valueTypeIcons' => [
			'PHONE' => [
				'WORK' => '--o-company',
				'MOBILE' => '--o-mobile',
				'HOME' => '--o-home',
				'FAX' => '--o-printer',
				'PAGER' => '--o-telephony',
				'MAILING' => '--o-mail-send',
				'OTHER' => '--o-phone-up',
			],
			'EMAIL' => [
				'WORK' => '--o-company',
				'HOME' => '--o-home',
				'MAILING' => '--o-mail-send',
				'OTHER' => '--o-mail',
			],
		],
	],
];
