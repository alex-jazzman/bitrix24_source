<?
if (!defined("B_PROLOG_INCLUDED") || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => [
		'./dist/message.bundle.js',
	],
	'rel' => [
		'im.v2.application.core',
		'im.v2.const',
		'im.v2.lib.analytics',
		'im.v2.lib.channel',
		'im.v2.lib.copilot',
		'im.v2.lib.copilot-simple-status',
		'im.v2.lib.feature',
		'im.v2.lib.logger',
		'im.v2.lib.notifier',
		'im.v2.lib.permission',
		'im.v2.lib.rest',
		'im.v2.lib.user',
		'im.v2.lib.utils',
		'main.core',
		'main.core.events',
	],
	'skip_core' => false,
];
