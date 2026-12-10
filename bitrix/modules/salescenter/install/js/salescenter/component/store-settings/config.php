<?
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/store-settings.bundle.css',
	'js' => 'dist/store-settings.bundle.js',
	'rel' => [
		'main.core',
		'main.popup',
		'rest.client',
		'salescenter.component.mycompany-requisite-settings',
		'salescenter.component.store-preview',
		'salescenter.manager',
		'ui.design-tokens',
		'ui.fonts.opensans',
		'ui.vue',
	],
	'skip_core' => false,
];