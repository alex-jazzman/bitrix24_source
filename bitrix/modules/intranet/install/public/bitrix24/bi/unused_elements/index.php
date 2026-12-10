<?php

require($_SERVER['DOCUMENT_ROOT'] . '/bitrix/header.php');

use Bitrix\BIConnector\Configuration\Feature;
use Bitrix\Main\Loader;

/**
 * @var CMain $APPLICATION
 */
if (
	!Loader::includeModule('biconnector')
	|| !method_exists('\Bitrix\BIConnector\Configuration\Feature', 'isExternalEntitiesEnabled')
	|| !Feature::isExternalEntitiesEnabled()
)
{
	LocalRedirect('/');
}
else
{
	$APPLICATION->IncludeComponent(
		'bitrix:ui.sidepanel.wrapper',
		'',
		[
			'POPUP_COMPONENT_NAME' => 'bitrix:biconnector.apachesuperset.workspace_analytic.controller',
			'POPUP_COMPONENT_TEMPLATE_NAME' => '',
			'POPUP_COMPONENT_PARAMS' => [
				'SEF_MODE' => 'Y',
				'SEF_FOLDER' => '/',
				'SEF_URL_TEMPLATES' => [
					'table' => 'bi/table/',
					'source' => 'bi/source/',
					'statistics' => 'bi/statistics/',
					'unused_elements' => 'bi/unused_elements/',
					'row_rules' => 'bi/rls/',
				],
			],
			'USE_UI_TOOLBAR' => 'Y',
			'USE_PADDING' => true,
			'PLAIN_VIEW' => false,
			'PAGE_MODE' => false,
			'PAGE_MODE_OFF_BACK_URL' => '/bi/dashboard/',
			'POPUP_COMPONENT_USE_BITRIX24_THEME' => 'Y',
		]
	);
}

require($_SERVER['DOCUMENT_ROOT'] . '/bitrix/footer.php');
