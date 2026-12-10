<?
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => '/bitrix/js/salescenter/manager/dist/manager.bundle.css',
	'js' => '/bitrix/js/salescenter/manager/dist/manager.bundle.js',
	'rel' => [
		'clipboard',
		'loadext',
		'main.core',
		'popup',
		'rest.client',
		'sidepanel',
		'ui.a11y',
		'ui.feedback.form',
	],
	'skip_core' => false,
];
