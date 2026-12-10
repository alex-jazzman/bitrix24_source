<?php

use Bitrix\Main\Localization\Loc;

use Bitrix\UI\Buttons\AirButtonStyle;
use Bitrix\UI\Toolbar;
use Bitrix\UI\Buttons;
use Bitrix\UI\Typography\Text;
use Bitrix\UI\Typography\Headline;

use Bitrix\Bizproc\Internal\Integration\UI\ConsultationButtonFactory;
use Bitrix\BizprocDesigner\Infrastructure\Enum\StartTrigger;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

/** @var array $arParams */
/** @var array $arResult */
/** @var $APPLICATION */
/** @var CBitrixComponentTemplate $this */

\Bitrix\Main\UI\Extension::load([
	'main.pagination.lazyloadtotalcount',
	'bizproc.ai-agents.grid',
	'ui.system.typography',
	'ui.icon-set.api.core',
	'ui.tooltip',
	'ui.info-helper',
]);

$APPLICATION->clearViewContent('above_pagetitle');

$headerMenuSortIndex = 100;
$this->setViewTarget('above_pagetitle', $headerMenuSortIndex);

$menuItems = $arResult['MENU_ITEMS'] ?? [];

$APPLICATION->includeComponent(
	'bitrix:main.interface.buttons',
	'',
	[
		'ID' => 'ai-agents-menu',
		'ITEMS' => $menuItems,
		'THEME' => 'air',
	],
);

$this->endViewTarget();

$APPLICATION->setTitle(htmlspecialcharsbx(Loc::getMessage('BIZPROC_AI_AGENTS_PAGE_TITLE')));

$addButton = (new Buttons\Button())
	->setUniqId($arResult['AI_AGENTS_HEADER_ADD_BUTTON_UNIQUE_ID'])
	->setText(Loc::getMessage('BIZPROC_AI_AGENTS_HEADER_ADD_BUTTON_TEXT'))
	->setStyle(AirButtonStyle::FILLED_SUCCESS)
;

$addButton->addAttribute('data-test-id', 'bizproc-ai-agents-header-add-button');

Toolbar\Facade\Toolbar::setTitle(htmlspecialcharsbx(Loc::getMessage('BIZPROC_AI_AGENTS_PAGE_TITLE')));

if (!empty($arResult['IS_BP_EDITOR_OPEN']))
{
	Toolbar\Facade\Toolbar::addButton($addButton, Toolbar\ButtonLocation::AFTER_TITLE);
}

Toolbar\Facade\Toolbar::addFavoriteStar();

if (is_array($arResult['CONSULTATION_FORM_CONFIG'] ?? null))
{
	Toolbar\Facade\Toolbar::addButton(
		(new ConsultationButtonFactory())->create($arResult['CONSULTATION_FORM_CONFIG']),
		Toolbar\ButtonLocation::RIGHT,
	);
}

$filterOptions = \Bitrix\Main\Filter\Component\ComponentParams::get(
	$arResult['GRID_FILTER'],
	[
		'GRID_ID' => $arResult['GRID_ID'],
	],
);

Toolbar\Facade\Toolbar::addFilter([
	'FILTER_ID' => $filterOptions['FILTER_ID'],
	'GRID_ID' => $filterOptions['GRID_ID'],
	'FILTER' => $filterOptions['FILTER'],
	'FILTER_PRESETS' => $filterOptions['FILTER_PRESETS'] ?? [],
	'DISABLE_SEARCH' => true,
	'ENABLE_LIVE_SEARCH' => false,
	'ENABLE_LABEL' => true,
	'RESET_TO_DEFAULT_MODE' => true,
]);

$gridContainerId = $arResult['GRID_ID'] . '-container';
$availableAiAgentsCount = $arResult['AVAILABLE_AI_AGENTS_COUNT'] ?? 0;

// The copy the address of the page names (API C4): the link of a notification about a request for
// access brings the owner here. The component has already answered whether the value names a copy at
// all, so the list is rendered the usual way and only the wizard is asked for on top of it.
$setupTemplateId = (int)($arResult['SETUP_TEMPLATE_ID'] ?? 0);

?>

<div class="ai-agents-header-wrapper">
	<div class="ai-agents-header-container">
		<div class="ai-agents-title-container">
			<div class="ui-icon-set --o-ai-stars ai-agents-icon-container" style="--ui-icon-set__icon-size: 40px"></div>
			<?= Headline::render(
				size: 'lg',
				content: Loc::getMessage('BIZPROC_AI_AGENTS_HEADER_TEXT'),
			) ?>
		</div>

		<?= Text::render(
			size: 'sm',
			className: 'ai-agents-header-description',
			content: Loc::getMessage('BIZPROC_AI_AGENTS_HEADER_DESCRIPTION'),
		) ?>

		<div class="ai-agents-available-container">
			<?php if ($arResult['SHOW_AVAILABLE_AGENTS_COUNT']): ?>
				<?= Text::render(
					size: 'md',
					accent: true,
					content: Loc::getMessage('BIZPROC_AI_AGENTS_HEADER_AVAILABLE'),
				) ?>
				<?= Text::render(
					size: 'xl',
					accent: true,
					content: $availableAiAgentsCount,
				) ?>
				<?= Text::render(
					size: 'md',
					accent: true,
					content: Loc::getMessagePlural('BIZPROC_AI_AGENTS_HEADER_AVAILABLE_AGENTS', $availableAiAgentsCount),
				) ?>
			<?php endif ?>
		</div>
	</div>

	<div class="ai-agents-graph-placeholder ai-agents-header-graph-grid"></div>
	<div class="ai-agents-graph-placeholder ai-agents-header-graph-stub-black-and-white"></div>
	<div class="ai-agents-graph-placeholder ai-agents-header-graph-stub"></div>
	<div class="ai-agents-graph-placeholder with-blur"></div>
<?php $loadGraphConfig = $arResult['LOAD_GRAPH_CONFIG'] ?? null; include __DIR__ . '/load-graph.php'; ?>
</div>


<span class="bizproc-ai-agents-grid-container" id="<?= htmlspecialcharsbx($gridContainerId) ?>"><?php
	if (!empty($arResult))
	{
		$APPLICATION->IncludeComponent(
			'bitrix:main.ui.grid',
			'',
			$arResult['GRID_PARAMS'],
		);
	}
	?></span>

<script>
	BX.ready(function ()
	{
		(new BX.Main.Pagination.Lazyloadtotalcount()).register();

		new BX.Bizproc.Ai.Agents.AiAgentsPage({
			agentsGridId: '<?= CUtil::JSEscape($arResult['GRID_ID']) ?>',
			headerAddButtonUniqId: '<?= CUtil::JSEscape($arResult['AI_AGENTS_HEADER_ADD_BUTTON_UNIQUE_ID']) ?>',
			baseDesignerUri: '<?= CUtil::JSEscape($arResult['BASE_BIZPROC_DESIGNER_URI']) ?>',
			startTrigger: '<?= CUtil::JSEscape(StartTrigger::AiAgent->value) ?>',
			isAiAgentsAvailableByTariff: '<?= CUtil::JSEscape($arResult['IS_AI_AGENTS_AVAILABLE_BY_TARIFF']) ?>',
			aiAgentsTariffSliderCode: '<?= CUtil::JSEscape($arResult['AI_AGENTS_TARIFF_SLIDER_CODE']) ?>',
			isExistingRunsWarningSpent: <?= CUtil::PhpToJSObject($arResult['IS_EXISTING_RUNS_WARNING_SPENT']) ?>,
		});

		<?php if ($setupTemplateId > 0): ?>
		// The page is already initialized above, so the manager of the grid is the same instance.
		void BX.Bizproc.Ai.Agents.GridManager
			.getInstance('<?= CUtil::JSEscape($arResult['GRID_ID']) ?>')
			.openSetupTemplate(<?= $setupTemplateId ?>)
		;
		<?php endif ?>
	});
</script>