<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/editor.bundle.css',
	'js' => 'dist/editor.bundle.js',
	'rel' => [
		'color_picker',
		'crm.form.fields.selector',
		'crm.requisite.fieldset-viewer',
		'date',
		'main.core',
		'main.core.events',
		'main.popup',
		'sign.backend',
		'sign.document',
		'sign.tour',
		'sign.type',
		'sign.ui',
		'sign.v2.analytics',
		'sign.v2.api',
		'sign.v2.b2e.field-selector',
		'sign.v2.helper',
		'spotlight',
		'ui.buttons',
		'ui.dialogs.messagebox',
		'ui.draganddrop.draggable',
		'ui.info-helper',
		'ui.notification',
		'ui.stamp.uploader',
	],
	'skip_core' => false,
];