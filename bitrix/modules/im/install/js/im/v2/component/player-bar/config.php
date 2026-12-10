<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/player-bar.bundle.js',
    'css' => './dist/player-bar.bundle.css',
    'rel' => [
		'main.polyfill.core',
		'im.v2.const',
		'im.v2.css.classes',
		'im.v2.lib.playback',
		'im.v2.lib.utils',
		'ui.a11y',
		'ui.icon-set.animated',
		'ui.icon-set.api.vue',
		'ui.icon-set.outline',
		'ui.icon-set.solid',
		'ui.system.typography.vue',
		'ui.vue3.components.button',
	],
    'skip_core' => true,
];
