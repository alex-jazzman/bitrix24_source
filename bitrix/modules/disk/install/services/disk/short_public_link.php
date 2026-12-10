<?php

if (!defined('BX_URLREWRITE') || BX_URLREWRITE !== true)
{
	http_response_code(404);
	die();
}

if (!defined('EXTRANET_NO_REDIRECT'))
{
	define('EXTRANET_NO_REDIRECT', true);
}

include_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/routing_index.php';

CHTTP::SetStatus('404 Not Found');
if (is_file($_SERVER['DOCUMENT_ROOT'] . '/404.php'))
{
	$_SERVER['REAL_FILE_PATH'] = '/404.php';
	include $_SERVER['DOCUMENT_ROOT'] . '/404.php';
}
