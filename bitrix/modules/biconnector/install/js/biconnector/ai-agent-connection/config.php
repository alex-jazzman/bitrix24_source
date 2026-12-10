<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/ai-agent-connection.bundle.js',
    'css' => './dist/ai-agent-connection.bundle.css',
    'rel' => [
		'biconnector.ai-agent-connection-status',
		'biconnector.dialog-a11y',
		'biconnector.error-message',
		'main.core',
		'ui.a11y',
		'ui.buttons',
		'ui.icon-set.api.core',
		'ui.icon-set.outline',
		'ui.icon-set.solid',
		'ui.info-helper',
		'ui.system.alert',
		'ui.system.chip',
		'ui.system.dialog',
		'ui.system.input',
		'ui.system.popover',
		'ui.system.skeleton',
		'ui.system.typography',
	],
    'skip_core' => false,
];
