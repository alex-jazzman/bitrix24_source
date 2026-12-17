<?
if (!defined("B_PROLOG_INCLUDED") || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => [
		'./dist/notifier.bundle.js',
	],
	'rel' => [
		'im.v2.application.core',
		'im.v2.const',
		'im.v2.lib.collab',
		'im.v2.lib.folder',
		'im.v2.lib.logger',
		'im.v2.lib.sticker',
		'main.core',
		'main.core.events',
		'ui.a11y',
		'ui.notification',
	],
	'skip_core' => false,
];