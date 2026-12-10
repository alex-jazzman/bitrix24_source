<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/user-party-counters.bundle.css',
	'js' => 'dist/user-party-counters.bundle.js',
	'rel' => [
		'main.core',
		'main.popup',
		'sign.tour',
		'ui.icon-set.api.core',
	],
	'skip_core' => false,
];
