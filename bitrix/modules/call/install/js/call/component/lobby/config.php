<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/lobby.bundle.css',
	'js' => 'dist/lobby.bundle.js',
	'rel' => [
		'call.lib.background-blur',
		'call.lib.media-log',
		'main.core',
		'main.core.events',
		'ui.vue3',
	],
	'skip_core' => false,
];
