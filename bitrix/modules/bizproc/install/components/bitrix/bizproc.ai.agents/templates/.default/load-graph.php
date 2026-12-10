<?php

use Bitrix\Main\UI\Extension;
use Bitrix\Main\Web\Json;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

/** @var array|null $loadGraphConfig */

if (!isset($loadGraphConfig) || !is_array($loadGraphConfig))
{
	return;
}

Extension::load('bizproc.ai-agents.load-graph');

?>
<div class="bizproc-ai-agents-load-graph" data-testid="bizproc-ai-agents-load-graph"></div>
<script>
	BX.ready(() => {
		if (BX.Bizproc?.Ai?.Agents?.LoadGraph?.mount)
		{
			BX.Bizproc.Ai.Agents.LoadGraph.mount(document.querySelector('.ai-agents-header-wrapper'), <?= Json::encode($loadGraphConfig) ?>);
		}
	});
</script>
