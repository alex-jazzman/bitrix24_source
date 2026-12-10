<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/hand-out-recipients.bundle.css',
	'js' => 'dist/hand-out-recipients.bundle.js',
	'rel' => [
		'main.core',
		'main.core.events',
		'main.popup',
		'sign.v2.api',
		'ui.entity-selector',
		'ui.hint',
		'ui.switcher',
	],
	'skip_core' => false,
];
