<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/push-to-talk.bundle.js',
    'rel' => [
		'call.lib.media-log',
		'main.core',
	],
    'skip_core' => false,
];
