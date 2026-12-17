<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

$culture = \Bitrix\Main\Context::getCurrent()->getCulture();

return [
    'js' => './dist/legal-document.bundle.js',
    'css' => './dist/legal-document.bundle.css',
    'rel' => [
		'main.core',
		'main.core.events',
		'main.date',
		'main.sidepanel',
		'ui.buttons',
		'ui.dialogs.messagebox',
		'ui.stepprocessing',
		'ui.system.checkbox',
		'ui.system.input.vue',
		'ui.system.typography.vue',
		'ui.vue3',
		'ui.vue3.components.button',
	],
    'skip_core' => false,
	'settings' => [
		'numberDecimalSeparator' => $culture->getNumberDecimalSeparator(),
		'numberThousandsSeparator' => $culture->getNumberThousandsSeparator(),
	],
];
