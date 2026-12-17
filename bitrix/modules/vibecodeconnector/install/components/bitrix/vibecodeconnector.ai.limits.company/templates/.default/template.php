<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Main\UI\Extension;
use Bitrix\Main\Web\Json;
use Bitrix\Vibecodeconnector\Public\Provider\AiLimits\AiLimitsUrlProvider;

$view = $arResult['VIEW'];

Extension::load('vibecodeconnector.ai-limits');
?>
<div id="vibecodeconnector-ai-limits-company-page"></div>
<script>
BX.ready(function() {
	BX.Vibecodeconnector.mountCompanyPage(
		document.getElementById('vibecodeconnector-ai-limits-company-page'),
		<?= Json::encode($view) ?>,
		<?= Json::encode((new AiLimitsUrlProvider())->getPersonalUrl()) ?>,
		<?= Json::encode((new AiLimitsUrlProvider())->getCompanyUrl()) ?>
	);
});
</script>
