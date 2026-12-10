<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

/**
 * @var CMain $APPLICATION
 * @var CBitrixComponent $component
 * @var array $arResult
 * @var string $templateFolder
 */

use Bitrix\BIConnector\Internal\Integration\AiAssistant\AiAgentsScenarioAvailability;
use Bitrix\BIConnector\Internal\Integration\AiAssistant\AiAgentsScenarioCatalog;
use Bitrix\BIConnector\Internal\Integration\AiAssistant\AiAgentsSection;
use Bitrix\Main\Loader;
use Bitrix\Main\Localization\Loc;
use Bitrix\Main\UI\Extension;
use Bitrix\Main\Web\Json;
use Bitrix\UI\Typography\Headline;
use Bitrix\UI\Typography\Text;

Loader::includeModule('ui');

$containerId = 'biconnector-ai-agents';

$availability = $arResult['SCENARIO_AVAILABILITY'] ?? null;
$cards = $arResult['SHOW_SCENARIO_CARDS'] ? $arResult['SCENARIO_CARDS'] : [];
$hasCards = $cards !== [] && $availability !== null;

$extensions = [
	'ui.design-tokens',
	'ui.design-tokens.air',
	'ui.system.typography',
	'biconnector.ai-agents-section',
];

Extension::load($extensions);

$groupTitles = [
	AiAgentsScenarioCatalog::GROUP_BUILD => Loc::getMessage('BICONNECTOR_AI_AGENTS_SECTION_GROUP_BUILD'),
	AiAgentsScenarioCatalog::GROUP_ANALYZE => Loc::getMessage('BICONNECTOR_AI_AGENTS_SECTION_GROUP_ANALYZE'),
];

$cardsByGroup = [];
foreach ($cards as $card)
{
	$cardsByGroup[$card['group']][] = $card;
}

if ($hasCards)
{
	$availabilityParams = ['state' => (string)$availability['state']];
	if ($availabilityParams['state'] === AiAgentsScenarioAvailability::STATE_TARIFF)
	{
		$availabilityParams['limitCode'] = (string)$availability['restrictionCode'];
	}

	$sectionParams = [
		'containerId' => $containerId,
		'cardIds' => array_column($cards, 'id'),
		'availability' => $availabilityParams,
	];
}

$rootClasses = ['biconnector-ai-agents'];
if ($arResult['IS_SLIDER'])
{
	/* In the slider the dark window fills the frame; only the cards scroll inside it. */
	$rootClasses[] = '--in-slider';
	$bodyClass = (string)$APPLICATION->GetPageProperty('BodyClass');
	$APPLICATION->SetPageProperty('BodyClass', trim($bodyClass . ' no-all-paddings biconnector-ai-agents-slider'));
}
$rootClasses[] = '--ui-context-content-dark';

/* The control panel selects the active item from the request path. A slider is left by closing it. */
if (!$arResult['IS_SLIDER'])
{
	$this->setViewTarget('above_pagetitle');
	$APPLICATION->IncludeComponent('bitrix:biconnector.apachesuperset.control_panel', '', [], $component);
	$this->endViewTarget();
}

$cardArtFolder = $templateFolder . '/images/cards/';
// The art of this template: the 3D plate images/cards/<name>.webp of each scenario of the catalogue.
$cardIcons = [
	'prepare_report' => 'report',
	'configure_dashboard' => 'dashboard',
	'work_with_datasets' => 'datasets',
	'describe_metrics' => 'metrics',
	'find_anomalies' => 'anomalies',
	'explain_trends' => 'dynamics',
	'prepare_insights' => 'conclusions',
	'test_hypotheses' => 'hypotheses',
];

?>
<div
	class="<?= htmlspecialcharsbx(implode(' ', $rootClasses)) ?>"
	id="<?= $containerId ?>"
	data-testid="ai-agents-section"
>
	<div class="biconnector-ai-agents__window">
		<header class="biconnector-ai-agents__hero" data-role="hero" data-testid="ai-agents-tasks-line">
			<?php include __DIR__ . '/hero.php'; ?>
			<div class="biconnector-ai-agents__intro">
				<?= Headline::render(
					size: 'xl',
					accent: true,
					tag: 'h2',
					className: 'biconnector-ai-agents__title',
					content: (string)Loc::getMessage('BICONNECTOR_AI_AGENTS_SECTION_HERO_TITLE'),
				) ?>
				<p class="biconnector-ai-agents__agent" data-testid="ai-agents-agent-caption">
					<span class="ui-text --xs --accent"><?=
						htmlspecialcharsbx((string)Loc::getMessage('BICONNECTOR_AI_AGENTS_SECTION_AGENT_LABEL'))
					?></span>
					<span class="ui-headline --xs --accent"><?= htmlspecialcharsbx($arResult['AGENT_NAME']) ?></span>
				</p>
			</div>
		</header>
		<div class="biconnector-ai-agents__divider" aria-hidden="true"></div>
		<?php if ($hasCards): ?>
			<div class="biconnector-ai-agents__groups">
				<?php foreach ($cardsByGroup as $group => $groupCards): ?>
					<section
						class="biconnector-ai-agents__group"
						data-testid="ai-agents-group-<?= htmlspecialcharsbx($group) ?>"
					>
						<?php if (isset($groupTitles[$group])): ?>
							<h3 class="biconnector-ai-agents__group-title ui-headline --sm --accent">
								<?= htmlspecialcharsbx($groupTitles[$group]) ?>
							</h3>
						<?php endif; ?>
						<div class="biconnector-ai-agents__card-list">
							<?php foreach ($groupCards as $card): ?>
								<?php
								$cardTitleId = $containerId . '-' . $card['id'] . '-title';
								$cardTextId = $containerId . '-' . $card['id'] . '-text';
								$cardIcon = $cardIcons[$card['id']] ?? '';
								?>
								<button
									type="button"
									class="biconnector-ai-agents-card --group-<?= htmlspecialcharsbx($card['group']) ?>"
									data-role="card"
									data-testid="ai-agents-card"
									data-card-id="<?= htmlspecialcharsbx($card['id']) ?>"
									aria-labelledby="<?= htmlspecialcharsbx($cardTitleId) ?>"
									aria-describedby="<?= htmlspecialcharsbx($cardTextId) ?>"
								>
									<span
										class="biconnector-ai-agents-card__icon"
										data-role="card-icon"
										data-icon="<?= htmlspecialcharsbx($cardIcon) ?>"
										aria-hidden="true"
									>
										<?php if ($cardIcon !== ''): ?>
										<img
											class="biconnector-ai-agents-card__art"
											src="<?= htmlspecialcharsbx($cardArtFolder . $cardIcon . '.webp') ?>"
											width="96"
											height="96"
											alt=""
										>
										<?php endif; ?>
									</span>
									<span class="biconnector-ai-agents-card__body">
										<span
											class="biconnector-ai-agents-card__title ui-headline --md --accent"
											id="<?= htmlspecialcharsbx($cardTitleId) ?>"
										>
											<?= htmlspecialcharsbx($card['title']) ?>
										</span>
										<span
											class="biconnector-ai-agents-card__text ui-text --md"
											id="<?= htmlspecialcharsbx($cardTextId) ?>"
										>
											<?= htmlspecialcharsbx($card['description']) ?>
										</span>
										<span class="biconnector-ai-agents-card__state" data-role="card-state"></span>
									</span>
								</button>
							<?php endforeach; ?>
						</div>
					</section>
				<?php endforeach; ?>
			</div>
			<footer class="biconnector-ai-agents__footer">
				<?php
				/* Keep separate persistent regions for polite and assertive announcements. */
				?>
				<div
					class="biconnector-ai-agents__status"
					data-role="section-status"
					data-testid="ai-agents-status"
					role="status"
					tabindex="-1"
				></div>
				<div
					class="biconnector-ai-agents__status"
					data-role="section-alert"
					data-testid="ai-agents-alert"
					role="alert"
					tabindex="-1"
				></div>
				<?php
				/* Interactive actions stay outside live regions to retain their announced roles. */
				?>
				<div class="biconnector-ai-agents__action" data-role="section-action"></div>
				<section class="biconnector-ai-agents__banner" data-testid="ai-agents-external-banner">
					<?= Text::render(
						size: 'md',
						tag: 'p',
						className: 'biconnector-ai-agents__banner-text',
						content: (string)Loc::getMessage(
							'BICONNECTOR_AI_AGENTS_SECTION_EXTERNAL_TEXT',
							['#NAME#' => $arResult['COPILOT_NAME']],
						),
					) ?>
					<?php
					/*
					 * The extension owns the slot: it mounts the button and the validity chip into it.
					 * The white button keeps its dark text on the blue plate in the light context.
					 */
					?>
					<div
						class="biconnector-ai-agents__external --ui-context-content-light"
						data-role="external-agent"
					></div>
				</section>
			</footer>
		<?php endif; ?>
	</div>
</div>

<script>
	BX.ready(function() {
		<?php if ($arResult['IS_SLIDER']): ?>
		BX.BIConnector.AiAgentsSliderFrame.adapt(<?= Json::encode(['width' => AiAgentsSection::SLIDER_WIDTH]) ?>);
		<?php endif; ?>
		BX.BIConnector.AiAgentsHero.init(<?= Json::encode(['containerId' => $containerId]) ?>);
		<?php if ($hasCards): ?>
		BX.BIConnector.AiAgentsSection.init(<?= Json::encode($sectionParams) ?>);
		<?php endif; ?>
	});
</script>
