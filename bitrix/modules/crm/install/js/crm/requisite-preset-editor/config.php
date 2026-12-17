<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/requisite-preset-editor.bundle.js',
	'css' => './dist/requisite-preset-editor.bundle.css',
	'rel' => [
		'main.core',
		'main.popup',
		'ui.buttons',
		'ui.entity-selector',
		'ui.system.checkbox',
		'ui.system.dialog',
		'ui.system.input.vue',
		'ui.system.radiobutton',
		'ui.system.typography.vue',
		'ui.vue3',
		'ui.vue3.components.button',
	],
	'skip_core' => false,
];
