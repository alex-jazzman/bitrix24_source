<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/row-rules.bundle.js',
    'css' => './dist/row-rules.bundle.css',
    'rel' => [
		'biconnector.dialog-a11y',
		'main.core',
		'main.core.events',
		'main.loader',
		'main.popup',
		'ui.a11y',
		'ui.date-picker',
		'ui.dialogs.messagebox',
		'ui.entity-selector',
		'ui.notification',
		'ui.system.alert',
		'ui.system.alert.vue',
		'ui.system.dialog',
		'ui.system.hint.vue',
		'ui.system.input',
		'ui.vue3',
		'ui.vue3.components.button',
		'ui.vue3.pinia',
	],
    'skip_core' => false,
];
