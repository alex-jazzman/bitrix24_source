<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/message-menu-audience.bundle.js',
	'css' => './dist/message-menu-audience.bundle.css',
	'rel' => [
		'im.v2.application.core',
		'im.v2.const',
		'im.v2.lib.analytics',
		'im.v2.lib.date-formatter',
		'im.v2.lib.rest',
		'im.v2.lib.user',
		'im.v2.lib.utils',
		'main.core',
		'ui.icon-set.api.core',
		'ui.icon-set.outline',
		'ui.reaction.item',
		'ui.reaction.picker',
		'ui.system.skeleton',
	],
	'skip_core' => false,
];
