<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/implementation-section.bundle.js',
    'css' => './dist/implementation-section.bundle.css',
    'namespace' => 'BX.Intranet.LicenseWidgetImplementationSection',
    'rel' => [
		'intranet.implementation-section.format',
		'main.core',
		'main.core.events',
		'main.sidepanel',
		'pull.client',
		'ui.system.skeleton',
	],
    'skip_core' => false,
];
