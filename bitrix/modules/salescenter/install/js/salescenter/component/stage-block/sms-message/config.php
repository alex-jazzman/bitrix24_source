<?
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/sms-message.bundle.css',
	'js' => 'dist/sms-message.bundle.js',
	'rel' => [
		'main.core',
		'main.core.events',
		'main.popup',
		'salescenter.a11y',
		'salescenter.manager',
		'ui.vue',
	],
	'skip_core' => false,
];