<?php

use Bitrix\BIConnector\Internal\Integration\AiAssistant\AiAgentsSection;
use Bitrix\Iblock\Component\Tools;
use Bitrix\Main\Loader;

require($_SERVER['DOCUMENT_ROOT'] . '/bitrix/header.php');
global $APPLICATION;

// The class check keeps the page safe on a portal whose biconnector is older than this file: the module loads,
// but the section code is not there yet, and without the section there is no page.
if (
	!Loader::includeModule('biconnector')
	|| !class_exists(AiAgentsSection::class)
	|| !AiAgentsSection::isAvailable()
)
{
	Tools::process404('', true, true, true);
}
else
{
	$APPLICATION->IncludeComponent(
		'bitrix:ui.sidepanel.wrapper',
		'',
		[
			'POPUP_COMPONENT_NAME' => 'bitrix:biconnector.ai.agents',
			'POPUP_COMPONENT_TEMPLATE_NAME' => '',
			'POPUP_COMPONENT_PARAMS' => [],
			'USE_PADDING' => true,
			'USE_BACKGROUND_CONTENT' => false,
			'PLAIN_VIEW' => false,
			'PAGE_MODE' => false,
			// The reports list of the same site: a portal may live in a folder of the site, not in its root.
			'PAGE_MODE_OFF_BACK_URL' => rtrim(SITE_DIR, '/') . '/bi/dashboard/',
			'POPUP_COMPONENT_USE_BITRIX24_THEME' => 'Y',
		]
	);
}

require($_SERVER['DOCUMENT_ROOT'] . '/bitrix/footer.php');
