<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/companies-manager.bundle.css',
	'js' => 'dist/companies-manager.bundle.js',
	'rel' => [
		'humanresources.hcmlink.api',
		'humanresources.hcmlink.company-connect-page',
		'main.core',
		'main.popup',
		'ui.a11y',
		'ui.buttons',
		'ui.icon-set.api.core',
		'ui.icon-set.outline',
		'ui.notification',
		'ui.sidepanel.layout',
		'ui.system.dialog',
		'ui.system.menu',
		'ui.system.typography',
	],
	'skip_core' => false,
];