<?
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => 'dist/settings.bundle.js',
	'rel' => [
		'main.core',
		'main.core.events',
		'main.loader',
		'tasks.scrum.dod',
		'ui.a11y',
		'ui.dialogs.messagebox',
		'ui.entity-selector',
		'ui.forms',
		'ui.layout-form',
		'ui.notification',
		'ui.sidepanel.layout',
	],
	'skip_core' => false,
];
