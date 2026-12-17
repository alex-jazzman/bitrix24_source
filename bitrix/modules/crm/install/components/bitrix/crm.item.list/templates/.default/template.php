<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Crm\Filter\HeaderSections;
use Bitrix\Crm\Service\Container;
use Bitrix\Crm\Tour\AutomatedSolution\CustomSectionMenu;
use Bitrix\Crm\Tour\AutomatedSolution\LeftMenu;
use Bitrix\Crm\Tour\ClientFields\AbstractClientFieldsEntityList;
use Bitrix\Crm\Tour\Grid\GridImprovements;
use Bitrix\Crm\Tour\MobilePromoter\MobilePromoterCustomSection;
use Bitrix\Main\Localization\Loc;
use Bitrix\Main\Page\Asset;
use Bitrix\Main\UI\Extension;
use Bitrix\Main\Web\Json;
use Bitrix\UI\Toolbar\Manager;

/**
 * @global CMain $APPLICATION
 * @var array $arParams
 * @var array $arResult
 */

Extension::load([
	'ui.dialogs.messagebox',
	'ui.alerts',
	'crm_common',
	'crm.settings-button-extender',
	'crm.entity-list.panel',
	'crm.activity.grid-activities-manager',
	'crm.badge',
	'crm.router',
	'ui.design-tokens',
	'ui.tooltip',
	'crm.entity-list.binder',
	'crm.grid.field.clickable-user',
]);

if (isset($arResult['jsParams']['duplicateSearchOnboarding']))
{
	Extension::load('crm.duplicate-search-onboarding');
}

$isRecurring = (bool)($arParams['isRecurring'] ?? false);

if ($arResult['customSectionId'] > 0)
{
	if (!$isRecurring)
	{
		echo MobilePromoterCustomSection::getInstance()
			->setCustomSection($arResult['customSectionId'])
			->build()
		;
	}

	if (($arResult['isImportedAutomatedSolution'] ?? false) === true)
	{
		$APPLICATION->IncludeComponent(
			'bitrix:crm.automated_solution.notify',
			'',
		);

		$targetId = $arResult['automatedSolutionCode'] ?? null;
		if ($targetId)
		{
			$targetId = 'menu_custom_section_' . $targetId;

			print CustomSectionMenu::getInstance()->setTargetId($targetId)->build();
			print LeftMenu::getInstance()->setTargetId('bx_left_menu_' . $targetId)->build();
		}
	}
}

echo GridImprovements::getInstance()->build();

$assets = Asset::getInstance();
$assets->addJs('/bitrix/js/crm/progress_control.js');
\Bitrix\Main\UI\Extension::load('crm.dialog');
$assets->addCss('/bitrix/themes/.default/crm-entity-show.css');
$assets->addJs('/bitrix/js/crm/interface_grid.js');

if ($this->getComponent()->getErrors())
{
	foreach ($this->getComponent()->getErrors() as $error)
	{
		/** @var \Bitrix\Main\Error $error */
		?>
		<div class="ui-alert ui-alert-danger">
			<span class="ui-alert-message"><?= $error->getMessage() ?></span>
		</div>
		<?php
	}

	return;
}

echo CCrmViewHelper::RenderItemStatusSettings(
	$arParams['entityTypeId'],
	$arResult['categoryId'] ?? null,
);

/** @see \Bitrix\Crm\Component\Base::addTopPanel() */
$this->getComponent()->addTopPanel($this);

/** @see \Bitrix\Crm\Component\Base::addToolbar() */
$this->getComponent()->addToolbar($this);

/** @see \Bitrix\Crm\Component\Base::addJsRouter() */
$this->getComponent()->addJsRouter($this);

if (!$isRecurring)
{
	$clientFieldsTour = AbstractClientFieldsEntityList::getInstanceByEntityTypeId($arParams['entityTypeId']);
	if ($clientFieldsTour !== null)
	{
		echo $clientFieldsTour
			->setTargetId('#crm-type-item-list-container .main-grid-interface-settings-icon')
			->build()
		;
	}
	unset($clientFieldsTour);
}

// several embedded grids may live on the same detail page, so the containers must be unique per grid
$progressBarContainerId = $arResult['jsParams']['gridId'] . '-progress-bar-container';
$errorTextContainerId = $arResult['jsParams']['gridId'] . '-error-text-container';
?>

<div class="ui-alert ui-alert-danger" style="display: none;">
	<span class="ui-alert-message" id="<?= htmlspecialcharsbx($errorTextContainerId) ?>"></span>
	<span class="ui-alert-close-btn" onclick="this.parentNode.style.display = 'none';"></span>
</div>

<div class="crm-type-item-list-wrapper" id="crm-type-item-list-wrapper">
	<div
		id="crm-type-item-list-container"
		class="crm-type-item-list-container<?= $arResult['grid'] ? ' crm-type-item-list-grid' : '' ?>"
	>
		<?php
		if ($arResult['grid'])
		{
			$isEmbeddedListLayout = ($arParams['isEmbedded'] ?? false) === true;

			if ($isEmbeddedListLayout)
			{
				$toolbarId = sprintf('crm-item-list-embedded-toolbar-%d', $arParams['entityTypeId']);
				$toolbar = Manager::getInstance()->createToolbar($toolbarId, []);

				if (!empty($arResult['filter']))
				{
					$toolbar->addFilter($arResult['filter']);
				}

				foreach ($arResult['interfaceToolbar']['buttons'] as $button)
				{
					$toolbar->addButton($button, \Bitrix\UI\Toolbar\ButtonLocation::AFTER_TITLE);
				}

				$toolbar->hideTitle();
			?>
				<div class="crm-list-top-toolbar">
				<?php
 					$GLOBALS["APPLICATION"]->IncludeComponent(
						'bitrix:ui.toolbar',
						'',
						[
							'TOOLBAR_ID' => $toolbarId,
						],
					);
				?>
				</div>
			<?php
			}

			if ($isEmbeddedListLayout)
			{
				echo '<div class="crm-list-embedded-grid-block">';
			}

			echo '<div id="' . htmlspecialcharsbx($progressBarContainerId) . '"></div>';

			$navigationHtml = '';
			if (isset($arResult['pagination']) && is_array($arResult['pagination']))
			{
				ob_start();
				$APPLICATION->IncludeComponent(
					'bitrix:crm.pagenavigation',
					'',
					$arResult['pagination'],
				);
				$navigationHtml = ob_get_clean();
			}

			$arResult['grid']['NAV_STRING'] = $navigationHtml;
			$arResult['grid']['HEADERS_SECTIONS'] = HeaderSections::getInstance()
				->filterGridSupportedSections($arResult['grid']['HEADERS_SECTIONS'] ?? [])
			;

			\Bitrix\Crm\Component\EntityList\SystemFieldFilterHint::show(
				(bool)($arResult['isAnySystemFieldConditionDropped'] ?? false),
			);

			$APPLICATION->IncludeComponent(
				'bitrix:main.ui.grid',
				'',
				$arResult['grid'],
			);

			if ($isEmbeddedListLayout)
			{
				echo '</div>';
			}
		}
		?>
	</div>
</div>

<?php

$messages = array_merge(Container::getInstance()->getLocalization()->loadMessages(), Loc::loadLanguageFile(__FILE__));

if (!empty($arResult['restrictedFieldsEngine']))
{
	Extension::load(['crm.restriction.filter-fields']);

	echo $arResult['restrictedFieldsEngine'];
}
?>

<script>
	BX.ready(() => {
		BX.message(<?= Json::encode($messages) ?>);

		const params = <?= CUtil::PhpToJSObject($arResult['jsParams'], false, false, true) ?>;
		params.errorTextContainer = document.getElementById('<?= CUtil::JSEscape($errorTextContainerId) ?>');
		params.progressBarContainerId = '<?= CUtil::JSEscape($progressBarContainerId) ?>';
		(new BX.Crm.ItemListComponent(params)).init();

		<?php if (isset($arResult['RESTRICTED_VALUE_CLICK_CALLBACK'])): ?>
			BX.addCustomEvent(window, 'onCrmRestrictedValueClick', () => {
				<?= $arResult['RESTRICTED_VALUE_CLICK_CALLBACK'] ?>
			});
		<?php endif; ?>

		<?php if (isset($arParams['PARENT_ENTITY_TYPE_ID'])): ?>
			BX.Crm.Binder.Manager.Instance.initializeBinder(
				<?= $arParams['PARENT_ENTITY_TYPE_ID'] ?>,
				<?= $arParams['PARENT_ENTITY_ID'] ?>,
				<?= CUtil::JSEscape($arResult['jsParams']['entityTypeId']) ?>,
				'<?= CUtil::JSEscape($arResult['jsParams']['gridId']) ?>'
			);
		<?php endif; ?>

		const urlParams = new URLSearchParams(window.location.search);
		if (urlParams.get('modeNotAvailable') === 'Y')
		{
			BX.UI.Notification.Center.notify({
				content: BX.Loc.getMessage('CRM_KANBAN_MODE_ACTIVITIES_DISABLED'),
				autoHideDelay: 5000,
			});
		}

		if (urlParams.get('openTypeDetailSlider') === 'Y')
		{
			const typeDetailQueryParams = {};
			const analyticsSubSection = urlParams.get('c_sub_section');
			if (analyticsSubSection)
			{
				typeDetailQueryParams.c_sub_section = analyticsSubSection;
			}

			BX.Crm.Router.Instance.openTypeDetail(params.entityTypeId, null, typeDetailQueryParams);

			urlParams.delete('openTypeDetailSlider');
			urlParams.delete('c_sub_section');
			const queryString = urlParams.toString();
			window.history.replaceState(
				{},
				document.title,
				`${window.location.pathname}${queryString ? `?${queryString}` : ''}${window.location.hash}`,
			);
		}
	});
</script>
