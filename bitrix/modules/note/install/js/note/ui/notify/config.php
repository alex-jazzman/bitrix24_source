<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/notify.bundle.js',
	'rel' => [
		'main.core',
		'note.ui.mobile-bridge',
		'ui.a11y',
		'ui.notification',
	],
	'skip_core' => false,
];
