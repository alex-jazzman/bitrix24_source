<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Main\UI\Extension;
use Bitrix\Main\Web\Json;

Extension::load('vibecodeconnector.ai-limits');
?>
<div id="vibecodeconnector-ai-limits-company-usage-page"></div>
<script>
BX.ready(function() {
	BX.Vibecodeconnector.mountCompanyUsagePage(
		document.getElementById('vibecodeconnector-ai-limits-company-usage-page'),
		<?= Json::encode($arResult['WINDOW_ID']) ?>,
		<?= Json::encode($arResult['INITIAL_USAGE']) ?>
	);
});
</script>
