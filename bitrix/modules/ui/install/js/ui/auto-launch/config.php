<?
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => 'dist/auto-launch.bundle.js',
	'namespace' => 'BX.UI.AutoLaunch',
	'rel' => [
		'main.core',
		'main.core.collections',
		'main.core.events',
		'main.core.z-index-manager',
	],
	'skip_core' => false,
];
