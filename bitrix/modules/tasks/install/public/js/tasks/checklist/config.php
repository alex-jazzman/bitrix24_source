<?
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => '/bitrix/js/tasks/checklist/dist/check-list-item.bundle.css',
	'js' => '/bitrix/js/tasks/checklist/dist/check-list-item.bundle.js',
	'rel' => [
		'main.core',
		'main.core.events',
		'ui.a11y',
		'ui.design-tokens',
		'ui.icon-set.api.core',
		'ui.icon-set.outline',
	],
	'skip_core' => false,
];
