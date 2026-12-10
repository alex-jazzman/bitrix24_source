<?php

use Bitrix\Bizproc\Integration\Intranet\ToolsManager;

require($_SERVER["DOCUMENT_ROOT"] . "/bitrix/header.php");

if (
	\Bitrix\Main\Loader::includeModule('bizproc')
	&& \Bitrix\Main\Config\Feature::isDisabled(\Bitrix\Bizproc\Public\Feature\AiAgent\AiAgentSectionFlag::class)
)
{
	localRedirect('/');
	return;
}

if (
	\Bitrix\Main\Loader::includeModule('bizproc')
	&& method_exists(ToolsManager::class, 'isAiAgentsAvailable')
	&& !ToolsManager::getInstance()->isAiAgentsAvailable()
)
{
	echo ToolsManager::getInstance()->getAiAgentsUnavailableContent();
}
elseif (
	\Bitrix\Main\Loader::includeModule('bizproc')
	&& class_exists(ToolsManager::class)
	&& !ToolsManager::getInstance()->isBizprocAvailable()
)
{
	echo ToolsManager::getInstance()->getBizprocUnavailableContent();
}
else
{
	$APPLICATION->IncludeComponent(
		"bitrix:bizproc.ai.agents",
		"",
		[
		]
	);
}

require($_SERVER["DOCUMENT_ROOT"] . "/bitrix/footer.php");
