<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/editor-html.bundle.js',
	'css' => './dist/editor-html.bundle.css',
	'rel' => [
		'im.v2.const',
		'main.core',
		'main.core.events',
		'main.loader',
		'pull.client',
		'ui.a11y',
		'ui.dialogs.messagebox',
		'ui.vue3',
	],
	'skip_core' => false,
];
