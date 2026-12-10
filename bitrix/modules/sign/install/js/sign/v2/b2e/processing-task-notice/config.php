<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/processing-task-notice.bundle.js',
    'rel' => [
		'main.core',
		'pull.client',
		'ui.system.alert',
		'ui.system.typography',
	],
    'skip_core' => false,
];
