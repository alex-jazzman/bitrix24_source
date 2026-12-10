<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/playback.bundle.js',
    'css' => './dist/playback.bundle.css',
    'rel' => [
		'im.v2.application.core',
		'im.v2.const',
		'im.v2.lib.analytics',
		'im.v2.lib.local-storage',
		'im.v2.lib.user',
		'main.core',
		'main.core.events',
		'ui.vue3',
	],
    'skip_core' => false,
];
