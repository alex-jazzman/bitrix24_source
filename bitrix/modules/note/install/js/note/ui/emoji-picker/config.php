<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/emoji-picker.bundle.js',
	'css' => './dist/emoji-picker.bundle.css',
	'rel' => [
		'main.core',
		'main.popup',
		'note.ui.theme-context',
		'ui.icon-set.api.vue',
		'ui.vue3',
		'ui.vue3.components.button',
	],
	'skip_core' => false,
];
