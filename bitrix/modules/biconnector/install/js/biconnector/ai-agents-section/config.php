<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/ai-agents-section.bundle.js',
    'rel' => [
		'biconnector.apache-superset-analytics',
		'clipboard',
		'main.core',
		'ui.buttons',
		'ui.icon-set.api.core',
		'ui.info-helper',
		'ui.notification',
		'ui.system.dialog',
		'ui.system.tooltip',
		'ui.system.typography',
	],
    'skip_core' => false,
];
