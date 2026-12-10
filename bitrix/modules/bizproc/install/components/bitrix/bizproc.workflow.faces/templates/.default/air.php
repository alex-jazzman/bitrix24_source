<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

/** @var array $arResult */

use Bitrix\Main\Loader;
use Bitrix\Main\Localization\Loc;
use Bitrix\Main\Page\Asset;
use Bitrix\Main\UI\Extension;
use Bitrix\Main\Web\Json;
use Bitrix\UI\Typography\Text;

Loc::loadMessages(__DIR__ . '/template.php');
Loader::includeModule('ui');

Extension::load(['bizproc.workflow.faces.compact']);
Asset::getInstance()->addJs('/bitrix/js/bizproc/tools.js');

if (empty($arResult['WORKFLOW_ID'])):
	echo Text::render(size: 'sm', tag: 'p', content: (string)Loc::getMessage('BPWLFC_WORKFLOW_NOT_FOUND'));
else:
	?><div
		class="bp-air-faces"
		data-role="bp-air-faces"
		data-faces="<?= htmlspecialcharsbx(Json::encode($arResult['AIR_DATA'] ?? [])) ?>"
	></div><?php
endif;
