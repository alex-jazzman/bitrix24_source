<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/timeline.bundle.css',
	'js' => 'dist/timeline.bundle.js',
	'rel' => [
		'main.core',
		'main.core.events',
		'main.date',
		'main.loader',
		'main.popup',
		'ui.design-tokens',
		'ui.dialogs.messagebox',
		'ui.fonts.opensans',
	],
	'skip_core' => false,
];
