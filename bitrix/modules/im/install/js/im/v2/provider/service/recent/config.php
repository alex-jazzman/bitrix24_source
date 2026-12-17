<?
if (!defined("B_PROLOG_INCLUDED") || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => [
		'./dist/registry.bundle.js',
	],
	'rel' => [
		'im.v2.application.core',
		'im.v2.const',
		'im.v2.lib.chat',
		'im.v2.lib.copilot',
		'im.v2.lib.feature',
		'im.v2.lib.layout',
		'im.v2.lib.logger',
		'im.v2.lib.recent',
		'im.v2.lib.rest',
		'im.v2.lib.user',
		'im.v2.lib.utils',
		'im.v2.provider.service.message',
		'main.core',
	],
	'skip_core' => false,
];
