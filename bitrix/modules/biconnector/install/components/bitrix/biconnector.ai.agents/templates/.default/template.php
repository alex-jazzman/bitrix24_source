<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

/**
 * The section as one list of presets: the header art, the presets, each with the agents it is applied in,
 * then the three agents to connect and go to without a preset.
 *
 * @var CMain $APPLICATION
 * @var CBitrixComponent $component
 * @var array $arResult
 * @var string $templateFolder
 */

use Bitrix\BIConnector\Internal\Integration\AiAssistant\AiAgentsPresetCatalog;
use Bitrix\BIConnector\Internal\Integration\AiAssistant\AiAgentsScenarioAvailability;
use Bitrix\BIConnector\Internal\Integration\AiAssistant\AiAgentsSection;
use Bitrix\BIConnector\Internal\Integration\Vibecodeconnector\CoworkEntry;
use Bitrix\Main\Loader;
use Bitrix\Main\Localization\Loc;
use Bitrix\Main\ModuleManager;
use Bitrix\Main\UI\Extension;
use Bitrix\Main\Web\Json;
use Bitrix\UI\Typography\Headline;
use Bitrix\UI\Typography\Text;

Loader::includeModule('ui');

Extension::load([
	'ui.design-tokens',
	'ui.design-tokens.air',
	'ui.system.typography',
	'ui.system.tooltip',
	'ui.icon-set.outline',
	'ui.icon-set.solid',
	'ui.buttons',
	'biconnector.ai-agents-section',
]);

$containerId = 'biconnector-ai-presets';

$presetsShownFirst = AiAgentsPresetCatalog::SHOWN_FIRST;
$cowork = $arResult['COWORK'];
$agents = $arResult['AGENTS'];
$presets = $arResult['PRESETS'];
$availability = $arResult['SCENARIO_AVAILABILITY'];
$imageFolder = $templateFolder . '/images/';
$heroTitle = (string)Loc::getMessage('BICONNECTOR_AI_PRESETS_HERO_TITLE');
$agentsTitle = (string)Loc::getMessage('BICONNECTOR_AI_PRESETS_AGENTS_TITLE');

$availabilityParams = ['state' => (string)$availability['state']];
if ($availabilityParams['state'] === AiAgentsScenarioAvailability::STATE_TARIFF)
{
	$availabilityParams['limitCode'] = (string)$availability['restrictionCode'];
}

$prompts = [];
foreach ($presets as $preset)
{
	$prompts[$preset['id']] = ['title' => $preset['title'], 'prompt' => $preset['prompt']];
}

$chatParams = [
	'containerId' => $containerId,
	// BitrixGPT launches go the way of the scenario cards: the controls carry data-role="card" and a card id.
	'cardIds' => $arResult['CHAT_CARD_IDS'],
	'availability' => $availabilityParams,
];

$presetParams = [
	'containerId' => $containerId,
	'presets' => $prompts,
	'cowork' => $cowork,
	'coworkArt' => $imageFolder . 'cowork-plate.webp',
];

$agentCodes = [
	AiAgentsPresetCatalog::AGENT_BITRIX_GPT => 'BITRIX_GPT',
	AiAgentsPresetCatalog::AGENT_COWORK => 'COWORK',
	AiAgentsPresetCatalog::AGENT_EXTERNAL => 'EXTERNAL',
];
// The icon of Cowork came with ui 26.800.0; an older ui shows the icon of Vibe in its place.
$coworkIcon = version_compare((string)ModuleManager::getVersion('ui'), '26.800.0', '>=')
	? '--o-cowork-code'
	: '--o-vibecode'
;
$agentIcons = [
	AiAgentsPresetCatalog::AGENT_BITRIX_GPT => '--bitrix-gpt',
	AiAgentsPresetCatalog::AGENT_COWORK => $coworkIcon,
	AiAgentsPresetCatalog::AGENT_EXTERNAL => '--o-mcp',
];
$message = static fn(string $agent, string $field): string => (string)Loc::getMessage(
	'BICONNECTOR_AI_PRESETS_AGENT_' . $agentCodes[$agent] . '_' . $field,
);

// The agent tiles stand around the dashboard and the mascot.
$heroTiles = ['cowork' => 'blue', 'external' => 'orange', 'gpt' => 'purple'];

$rootClasses = ['biconnector-ai-presets', '--ui-context-content-light'];
if ($arResult['IS_SLIDER'])
{
	$rootClasses[] = '--in-slider';
	$bodyClass = (string)$APPLICATION->GetPageProperty('BodyClass');
	$APPLICATION->SetPageProperty('BodyClass', trim($bodyClass . ' no-all-paddings biconnector-ai-presets-slider'));
}
else
{
	$this->setViewTarget('above_pagetitle');
	$APPLICATION->IncludeComponent('bitrix:biconnector.apachesuperset.control_panel', '', [], $component);
	$this->endViewTarget();
}

?>
<div
	class="<?= htmlspecialcharsbx(implode(' ', $rootClasses)) ?>"
	id="<?= $containerId ?>"
	data-testid="ai-presets-section"
>
	<main class="biconnector-ai-presets__window" aria-label="<?= htmlspecialcharsbx($heroTitle) ?>">
		<div class="biconnector-ai-presets__scroller">
			<div class="biconnector-ai-presets__hero" aria-hidden="true">
				<div class="biconnector-ai-presets-stage">
					<img
						class="biconnector-ai-presets-stage__dashboard"
						src="<?= htmlspecialcharsbx($imageFolder . 'hero-dashboard.svg') ?>"
						alt=""
					>
					<img
						class="biconnector-ai-presets-stage__mascot"
						src="<?= htmlspecialcharsbx($imageFolder . 'hero-zephyr.webp') ?>"
						alt=""
					>
					<?php foreach ($heroTiles as $agent => $color): ?>
						<img
							class="biconnector-ai-presets__tile"
							data-agent="<?= $agent ?>"
							src="<?= htmlspecialcharsbx($imageFolder . 'hero-tile-' . $color . '.webp') ?>"
							alt=""
						>
					<?php endforeach; ?>
				</div>
			</div>
			<header class="biconnector-ai-presets__head">
				<?= Headline::render(
					size: 'xl',
					accent: true,
					tag: 'h1',
					className: 'biconnector-ai-presets__title',
					content: $heroTitle,
				) ?>
				<?= Text::render(
					size: 'lg',
					tag: 'p',
					className: 'biconnector-ai-presets__lead',
					content: (string)Loc::getMessage('BICONNECTOR_AI_PRESETS_LEAD'),
				) ?>
			</header>
			<ul class="biconnector-ai-presets__list" id="<?= $containerId ?>-list" data-testid="ai-presets-list">
				<?php foreach ($presets as $index => $preset): ?>
					<li
						class="biconnector-ai-presets-preset"
						data-role="preset"
						data-preset-id="<?= htmlspecialcharsbx($preset['id']) ?>"
						data-testid="ai-presets-item-<?= htmlspecialcharsbx($preset['id']) ?>"
						<?php if ($index >= $presetsShownFirst): ?>
							data-more="true"
							hidden
						<?php endif; ?>
					>
						<span class="biconnector-ai-presets-preset__tile" aria-hidden="true">
							<span class="ui-icon-set --<?= htmlspecialcharsbx($preset['icon']) ?>"></span>
						</span>
						<span class="biconnector-ai-presets-preset__text">
							<?= Text::render(
								size: 'lg',
								accent: true,
								tag: 'h2',
								className: 'biconnector-ai-presets-preset__title',
								content: $preset['title'],
							) ?>
							<?= Text::render(
								size: 'sm',
								tag: 'p',
								className: 'biconnector-ai-presets__dim',
								content: $preset['description'],
							) ?>
						</span>
						<span class="biconnector-ai-presets-preset__apply">
							<?php foreach ($preset['agents'] as $agent): ?>
								<button
									type="button"
									class="biconnector-ai-presets-apply"
									<?php if ($agent === AiAgentsPresetCatalog::AGENT_BITRIX_GPT): ?>
										data-role="card"
										data-card-id="<?= htmlspecialcharsbx($preset['id']) ?>"
									<?php else: ?>
										data-role="apply"
									<?php endif; ?>
									data-agent="<?= $agent ?>"
									data-preset-id="<?= htmlspecialcharsbx($preset['id']) ?>"
									data-testid="ai-presets-apply-<?= htmlspecialcharsbx($preset['id'] . '-' . $agent) ?>"
									aria-label="<?= htmlspecialcharsbx(
										$message($agent, 'SHORT') . ' — ' . $message($agent, 'APPLY') . ': ' . $preset['title']
									) ?>"
									data-apply-hint="<?= htmlspecialcharsbx($message($agent, 'APPLY')) ?>"
								>
									<span
										class="biconnector-ai-presets-apply__icon ui-icon-set <?= $agentIcons[$agent] ?>"
										data-role="agent-icon"
										aria-hidden="true"
									></span>
									<span class="biconnector-ai-presets-apply__label ui-text --sm" aria-hidden="true"><?=
										htmlspecialcharsbx($message($agent, 'SHORT'))
									?></span>
								</button>
							<?php endforeach; ?>
						</span>
					</li>
				<?php endforeach; ?>
			</ul>
			<?php if (count($presets) > $presetsShownFirst): ?>
				<div class="biconnector-ai-presets__more">
					<button
						type="button"
						class="ui-btn --air ui-btn-md --style-plain ui-btn-no-caps"
						data-role="presets-more"
						data-label-less="<?= htmlspecialcharsbx((string)Loc::getMessage('BICONNECTOR_AI_PRESETS_LESS')) ?>"
						aria-controls="<?= $containerId ?>-list"
						aria-expanded="false"
						data-testid="ai-presets-more"
					><span class="ui-btn-text"><span class="ui-btn-text-inner"><?=
						htmlspecialcharsbx((string)Loc::getMessage('BICONNECTOR_AI_PRESETS_MORE'))
					?></span></span></button>
				</div>
			<?php endif; ?>
			<section
				class="biconnector-ai-presets__connect"
				aria-label="<?= htmlspecialcharsbx($agentsTitle) ?>"
				data-testid="ai-presets-agents"
			>
				<div class="biconnector-ai-presets__connect-head">
					<?= Headline::render(
						size: 'sm',
						accent: true,
						tag: 'h2',
						className: 'biconnector-ai-presets__subtitle',
						content: $agentsTitle,
					) ?>
					<?= Text::render(
						size: 'sm',
						tag: 'p',
						className: 'biconnector-ai-presets__lead',
						content: (string)Loc::getMessage('BICONNECTOR_AI_PRESETS_AGENTS_LEAD'),
					) ?>
				</div>
				<div class="biconnector-ai-presets__agents">
					<?php foreach ($agents as $agent): ?>
						<button
							type="button"
							class="biconnector-ai-presets-agent"
							<?php if ($agent === AiAgentsPresetCatalog::AGENT_BITRIX_GPT): ?>
								data-role="card"
								data-card-id="<?= AiAgentsPresetCatalog::NEW_CHAT_ID ?>"
							<?php else: ?>
								data-role="agent"
							<?php endif; ?>
							data-agent="<?= $agent ?>"
							data-testid="ai-presets-open-<?= $agent ?>"
						>
							<span
								class="biconnector-ai-presets-agent__icon ui-icon-set <?= $agentIcons[$agent] ?>"
								data-role="agent-icon"
								aria-hidden="true"
							></span>
							<span class="biconnector-ai-presets-agent__text">
								<span class="ui-text --md --accent"><?= htmlspecialcharsbx($message($agent, 'NAME')) ?></span>
								<span class="biconnector-ai-presets__dim ui-text --xs" data-role="agent-kind">
									<?= htmlspecialcharsbx(
										// A connected Cowork needs no install: its tile only opens it.
										$agent === AiAgentsPresetCatalog::AGENT_COWORK && $cowork['state'] === CoworkEntry::STATE_READY
											? (string)Loc::getMessage('BICONNECTOR_AI_PRESETS_AGENT_COWORK_KIND_READY')
											: $message($agent, 'KIND')
									) ?>
								</span>
							</span>
							<span
								class="biconnector-ai-presets-agent__arrow ui-icon-set <?=
									$agent === AiAgentsPresetCatalog::AGENT_BITRIX_GPT ? '--arrow-right-m' : '--go-to-m'
								?>"
								aria-hidden="true"
							></span>
						</button>
					<?php endforeach; ?>
				</div>
			</section>
		</div>
	</main>
</div>

<script>
	BX.ready(function() {
		<?php if ($arResult['IS_SLIDER']): ?>
		BX.BIConnector.AiAgentsSliderFrame.adapt(<?= Json::encode([
			'width' => AiAgentsSection::SLIDER_WIDTH,
			'keepLabels' => true,
		]) ?>);
		<?php endif; ?>
		BX.BIConnector.AiAgentsSection.init(<?= Json::encode($chatParams) ?>);
		BX.BIConnector.AiAgentsPresets.init(<?= Json::encode($presetParams) ?>);
	});
</script>
