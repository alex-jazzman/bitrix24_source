<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/settings.bundle.css',
	'js' => 'dist/settings.bundle.js',
	'rel' => [
		'catalog.external-catalog-placement',
		'catalog.store-a11y',
		'catalog.store-enable-wizard',
		'catalog.tool-availability-manager',
		'main.core',
		'main.core.events',
		'main.popup',
		'ui.alerts',
		'ui.buttons',
		'ui.form-elements.field',
		'ui.form-elements.view',
		'ui.icon-set.crm',
		'ui.icon-set.editor',
		'ui.label',
		'ui.notification',
		'ui.progressbar',
		'ui.section',
	],
	'skip_core' => false,
];
