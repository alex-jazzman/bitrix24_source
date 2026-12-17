<?php
if (!defined("B_PROLOG_INCLUDED") || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Main\Loader;
use Bitrix\Main\Localization\Loc;
use Bitrix\Main\UI\Extension;
use Bitrix\Main\Update\Stepper;
use Bitrix\Main\Web\Json;
use Bitrix\Tasks\Access;
use Bitrix\Tasks\Helper\Filter;
use Bitrix\Tasks\Helper\RestrictionUrl;
use Bitrix\Tasks\Integration\Bitrix24\FeatureDictionary;
use Bitrix\Tasks\Integration\Bizproc\Automation\Factory;
use Bitrix\Tasks\Promotion\ConsultationButton;
use Bitrix\Tasks\Promotion\TasksNewCard;
use Bitrix\Tasks\Promotion\TasksNewChatButton;
use Bitrix\Tasks\Promotion\TasksNewFilters;
use Bitrix\Tasks\Slider\Factory\SliderFactory;
use Bitrix\Tasks\Slider\Path\TaskPathMaker;
use Bitrix\Tasks\UI\ScopeDictionary;
use Bitrix\Tasks\Update\SortConverter;
use Bitrix\Tasks\Util\Restriction\Bitrix24Restriction\Limit;
use Bitrix\Tasks\Util\View;
use Bitrix\Tasks\V2\FormV2Feature;
use Bitrix\Tasks\V2\Internal\DI\Container;
use Bitrix\Tasks\V2\Internal\Service\Feedback\FeedbackSource;
use Bitrix\UI\Buttons;

/**
 * @global CMain $APPLICATION
 * @var array $arResult
 * @var array $arParams
 * @var CBitrixComponent $component
 */

$bodyClass = $APPLICATION->GetPageProperty('BodyClass');
$APPLICATION->SetPageProperty('BodyClass', ($bodyClass? $bodyClass.' ' : '').'pagetitle-toolbar-field-view tasks-pagetitle-view');

Extension::load([
	'ui.buttons',
	'ui.counter',
	'ui.fonts.opensans',
	'ui.hint',
	'ui.navigationpanel',
	'ui.actions-bar',
	'ui.feedback.form',
]);

$showViewMode = (isset($arParams['SHOW_VIEW_MODE']) && $arParams['SHOW_VIEW_MODE'] === 'Y');
$showNavigation = $showViewMode && !($arParams['PROJECT_VIEW'] === 'Y' && !$arParams['GROUP_ID']);
$showChatButton = FormV2Feature::isOn() && $showNavigation && $arResult['SHOW_COUNTERS'];
$isBitrix24Template = (SITE_TEMPLATE_ID === 'bitrix24' || SITE_TEMPLATE_ID === 'air');
$isExtranetUser = (bool)Bitrix\Tasks\Integration\Extranet\User::isExtranet();
$viewState = \Bitrix\Tasks\Helper\Analytics::getInstance((int)$arResult['USER_ID'], (int)($arParams['GROUP_ID'] ?? 0))->getViewStateName();
$isProjectContext =
	((int)($arParams['GROUP_ID'] ?? 0) > 0)
	|| (($arParams['PROJECT_VIEW'] ?? '') === 'Y')
	|| in_array(
		($arParams['SCOPE'] ?? ''),
		[
			ScopeDictionary::SCOPE_PROJECTS_GRID,
			ScopeDictionary::SCOPE_SCRUM_PROJECTS_GRID,
		],
		true,
	)
;
$feedbackSource = $isProjectContext ? FeedbackSource::PROJECTS : FeedbackSource::TASKS;
$feedbackParams = Json::encode(Container::getInstance()->getFeedbackService()->getParams($feedbackSource));
$isTasksGrid =
	$isBitrix24Template
	&& (!$isProjectContext || (int)($arParams['GROUP_ID'] ?? 0) > 0)
	&& ($arParams['SCOPE'] ?? '') === ScopeDictionary::SCOPE_TASKS_GRID
;
$toolbarClassName = 'ui-actions-bar task-interface-toolbar'
	. ($isTasksGrid ? ' task-interface-toolbar--tasks-grid' : '')
;

if ($isBitrix24Template)
{
	$this->SetViewTarget("below_pagetitle");
}

if (isset($arParams['GROUP_ID']) && (int)$arParams['GROUP_ID'] > 0)
{
	$context = SliderFactory::GROUP_CONTEXT;
	$ownerId = (int)$arParams['GROUP_ID'];
}
else
{
	$context = SliderFactory::PERSONAL_CONTEXT;
	$ownerId = (int)$arParams['OWNER_ID'];
}

$pathToList = (new TaskPathMaker(
	entityId: 0,
	ownerId: $ownerId,
	context: $context,
))->makeEntitiesListPath();

$tasksChatUri = null;
if ($showChatButton)
{
	if ((int)$arParams['GROUP_ID'] > 0)
	{
		$tasksChatUri = (new \Bitrix\Main\Web\Uri('/online/'))->addParams([
			'IM_COLLAB' => 'sg' . (int)$arParams['GROUP_ID'],
			'IM_RECENT_TYPE' => 'tasksTask',
		])->getUri();
	}
	else
	{
		$tasksChatUri = (new \Bitrix\Main\Web\Uri($pathToList))->addParams([
			View::STATE_PARAMETER => View::CHAT->value,
		])->getUri();
	}
}


$showNewTaskCardPopup = $showNavigation && (new TasksNewCard())->shouldShow((int)$arResult['USER_ID']);
if ($showNewTaskCardPopup)
{
	Extension::load(['tasks.v2.component.onboarding.new-card-popup']);
}
$showNewTaskChatButtonPopup = $showChatButton && (new TasksNewChatButton())->shouldShow((int)$arResult['USER_ID']);
if ($showNewTaskChatButtonPopup)
{
	Extension::load(['tasks.v2.component.onboarding.new-chat-button-popup']);
}
$showConsultationAha = $isBitrix24Template && (new ConsultationButton())->shouldShow((int)$arResult['USER_ID']);

$filterId = (string)($arParams['FILTER_ID'] ?? '');
$showNewFiltersClue =
	$showNavigation
	&& $filterId !== ''
	&& Filter::getInstance(
		(int)$arResult['OWNER_ID'],
		(int)($arParams['GROUP_ID'] ?? 0),
		$filterId,
	)->isDefaultListScope()
	&& (new TasksNewFilters())->shouldShow((int)$arResult['USER_ID'])
;
if ($showNewFiltersClue)
{
	// only the queue is needed eagerly: the hint extension itself is loaded inside the granted slot
	Extension::load(['ui.banner-dispatcher']);
}

?>

<div class="<?= $toolbarClassName ?>">
<?php if ($showNavigation):?>
	<?php
		$template = ($arParams['GROUP_ID'] > 0 ? 'PATH_TO_GROUP_TASKS' : 'PATH_TO_USER_TASKS');

		$link = CComponentEngine::makePathFromTemplate($template, [
			'user_id' => $arParams['OWNER_ID'],
			'group_id' => $arParams['GROUP_ID'],
		]);

		$items = [];

		foreach ($arResult['VIEW_LIST'] as $viewKey => $view)
		{
			$item = [];
			// kanban only for group
			if ((int)$arParams['GROUP_ID'] <= 0 && $viewKey === 'VIEW_MODE_KANBAN')
			{
				continue;
			}

			$active = array_key_exists('SELECTED', $view) && $view['SELECTED'] === 'Y';
			$state = \Bitrix\Tasks\Ui\Filter\Task::getListStateInstance()->getState();
			$url = $pathToList . '?F_STATE=sV' . CTaskListState::encodeState($view['ID']);
			if (isset($_REQUEST['IFRAME']))
			{
				$url .= '&IFRAME='.($_REQUEST['IFRAME'] === 'Y' ? 'Y' : 'N');
			}

			$item['active'] = (bool)$active;
			$item['id'] = 'tasks_' . mb_strtolower($viewKey);
			$item['title'] = $view['SHORT_TITLE'];
			$item['link']['href'] = $url;
			$items[] = $item;
		}
	?>
	<div class="ui-actions-bar__panel" id="tasks-nav-panel"></div>
<?php endif?>

<?php if ($showChatButton):?>
	<div class="ui-actions-bar__panel" id="tasks-chat-button"></div>
<?php endif; ?>

<?php if (!$isBitrix24Template):?>
	<div class="tasks-interface-toolbar-container">
<?php endif ?>
	<?php
	if ($arResult['SHOW_COUNTERS'])
	{
		$APPLICATION->IncludeComponent(
			'bitrix:tasks.interface.counters',
			'',
			[
				'USER_ID' => (int)$arResult['OWNER_ID'],
				'GROUP_ID' => (int)$arResult['GROUP_ID'],
				'ROLE' => $arResult['ROLE'],
				'GRID_ID' => $arParams['GRID_ID'],
				'COUNTERS' => ($arParams['COUNTERS'] ?? []),
				'FILTER_FIELD' => $arParams['FILTER_FIELD'],
				'TASKS_CHAT_URI' => $tasksChatUri,
				'VIEW_STATE' =>	$viewState,
			],
			$component,
		);
	}
	?>
<?php if (!$isExtranetUser):?>
		<div class="ui-actions-bar__buttons task-interface-toolbar__buttons" id="task-interface-toolbar__buttons">
			<?php

			if ($isBitrix24Template)
			{
				$button = (new Buttons\Button())
					->setText(Container::getInstance()->getFeedbackService()->getTitle())
					->setColor(Buttons\Color::LIGHT_BORDER)
					->setSize(Buttons\Size::SMALL)
					->bindEvent('click', new Buttons\JsCode(
						"BX.UI.Feedback.Form.open({$feedbackParams});"
					))
					->setCollapsedIcon(Buttons\Icon::LIST)
					->addAttribute('id', 'tasks-feedback-button')
					->render(false)
				;

				?>
				<?= $button ?>
				<?php
			}

			$robotBtnIgnoreList = [
				ScopeDictionary::SCOPE_SCRUM_PROJECTS_GRID,
			];
			if (
				($arResult['USER_ID'] === $arResult['OWNER_ID'])
				&& $arResult['SHOW_COUNTERS']
				&& !in_array($arParams['SCOPE'], $robotBtnIgnoreList, true)
				&& Loader::includeModule('bizproc')
				&& Access\TaskAccessController::can($arResult['USER_ID'], Access\ActionDictionary::ACTION_TASK_ROBOT_EDIT)
			)
			{
				$groupId = (int) ($arParams['GROUP_ID'] ?? 0);
				$projectId = ($showViewMode ? $groupId : 'this.getAttribute(\'data-project-id\')');

				$showLimitSlider = !Factory::canUseAutomation();
				$openLimitSliderAction = Limit::getLimitLockClick(FeatureDictionary::TASK_ROBOTS);
				if (!Factory::isAutomationEnabled())
				{
					$showLimitSlider = true;
					$robotsSliderId = RestrictionUrl::TASK_LIMIT_CRM_RULES_OFF_SLIDER_URL;
					$openLimitSliderAction = "top.BX.UI.InfoHelper.show('{$robotsSliderId}', {isLimit: true, limitAnalyticsLabels: {module: 'tasks'}})";
				}

				$openRobotSliderAction = "BX.SidePanel.Instance.open('/bitrix/components/bitrix/tasks.automation/slider.php?site_id='+BX.message('SITE_ID')+'&amp;project_id='+{$projectId}, {cacheable: false, customLeftBoundary: 0, loader: 'bizproc:automation-loader'});";

				$lockClass = ($showLimitSlider ? 'ui-btn-icon-lock' : 'ui-btn-icon-robots');
				$uiClass = 'ui-btn ui-btn-xs ui-btn-light-border ui-btn-no-caps ui-btn-themes ui-btn-round';
				$onClick = ($showLimitSlider ? $openLimitSliderAction : $openRobotSliderAction);
				$robotsName = Loc::getMessage('TASKS_SWITCHER_ITEM_ROBOTS');

				?><button class="<?=$uiClass?> <?=$lockClass?> task-interface-btn-toolbar --robots --small"
					aria-label="<?=htmlspecialcharsbx($robotsName)?>"
					data-testid="tasks-toolbar-robots-button"
					<?=($showViewMode ? '' : "data-project-id='{$groupId}'")?> onclick="<?=$onClick?>">
					<span class="ui-btn-text"><?=$robotsName?></span>
				</button><?php
			}

			if (Loader::includeModule('intranet'))
			{
				$APPLICATION->includeComponent(
					'bitrix:intranet.binding.menu',
					'',
					[
						'SECTION_CODE' => 'tasks_switcher',
						'MENU_CODE' => ((array_key_exists('GROUP_ID', $arParams) && $arParams['GROUP_ID']) ? 'group' : 'user'),
						'CONTEXT' => (
								(array_key_exists('GROUP_ID', $arParams) && $arParams['GROUP_ID'])
								? ['GROUP_ID' => $arParams['GROUP_ID']]
								: ['USER_ID' => $arParams['OWNER_ID']]
						),
					]
				);
			}
			?>
		</div>
<!---->
	<script>
		(new BX.UI.ActionsBar.RightButtons({
			buttonsContainer: BX('task-interface-toolbar__buttons'),
			collapsable: true,
		})).init();
	</script>
<?php endif;?>
<?php
if (!$isBitrix24Template):?>
	</div>
<?php endif?>

</div>

<?php
if ($isBitrix24Template)
{
    $this->EndViewTarget();
}
?>

<div class="tasks-interface-toolbar__steps"
	 style="<?= (isset($state['VIEW_SELECTED']['CODENAME']) && $state['VIEW_SELECTED']['CODENAME'] === 'VIEW_MODE_GANTT')
		 ? 'margin:-15px -15px 15px  -15px'
		 : ''?>"><?php
		echo Stepper::getHtml(
			['tasks' => 'Bitrix\Tasks\Update\FullTasksIndexer'],
			Loc::getMessage('TASKS_FULL_TASK_INDEXING_TITLE')
		);
		echo Stepper::getHtml([
			'tasks' => [
				'Bitrix\Tasks\Update\LivefeedIndexTask',
				'Bitrix\Tasks\Update\TasksFilterConverter',
			]
		]);
		echo SortConverter::getHtml();
	?><?php if (\Bitrix\Tasks\Internals\Counter\Queue\Queue::isInQueue((int) $arParams['USER_ID'])): ?>
		<?php \CJSCore::Init(array('update_stepper')); ?>
		<div class="main-stepper-block">
			<div class="main-stepper main-stepper-show" >
				<div class="main-stepper-info"><?= Loc::getMessage('TASKS_FULL_TASK_INDEXING_TITLE'); ?></div>
				<div class="main-stepper-inner">
					<div class="main-stepper-bar">
						<div class="main-stepper-bar-line" style="width: 0;"></div>
					</div>
					<div class="main-stepper-error-text"></div>
				</div>
			</div>
		</div>
	<?php endif; ?>
</div>

<?php
if ($arResult['SHOW_COUNTERS'])
{
	$arResult['HELPER']->initializeExtension();
}
if ($arResult['SPOTLIGHT_SIMPLE_COUNTERS'])
{
	\CJSCore::init('spotlight');
}
?>
<script>
	BX.ready(function()
	{
		const navBlock = document.getElementById('tasks-nav-panel');
		if (navBlock)
		{
			(new BX.UI.NavigationPanel({
				target: navBlock,
				items: <?= Json::encode($items ?? []) ?>,
				ariaLabel: '<?= CUtil::JSEscape(Loc::getMessage('TASKS_SWITCHER_NAME')) ?>',
			})).init();
		}

		BX.message({
			_VIEW_TYPE: '<?= $state['VIEW_SELECTED']['CODENAME'] ?? "" ?>'
		});

		var robotsBtn = document.querySelector('button[data-project-id]');
		if (robotsBtn)
		{
			BX.addCustomEvent(window, 'BX.Kanban.ChangeGroup', function(newId) {
				robotsBtn.setAttribute('data-project-id', newId);
			});
		}

		<?php if ($arResult['SPOTLIGHT_SIMPLE_COUNTERS']):?>
		const targetElement = BX('tasksSimpleCounters');
		if (targetElement)
			{
				const spotlight = new BX.SpotLight({
					id: 'tasks_simple_counters',
					targetElement: targetElement,
					content: '<?= \CUtil::jsEscape(Loc::getMessage('TASKS_TEMPLATE_SPOTLIGHT_SIMPLE_COUNTERS_MSGVER_1'))?>',
					targetVertex: 'middle-left',
					left: 24,
					autoSave: true,
					lightMode: true,
				});
				spotlight.show();
				spotlight.getPopup().getButtons()[0].setName('<?=Loc::getMessage('TASKS_TEMPLATE_SPOTLIGHT_SIMPLE_COUNTERS_BUTTON')?>');
				BX.addCustomEvent(spotlight, 'spotLightOk', function() {
					if (top.BX.Helper)
					{
						top.BX.Helper.show(`redirect=detail&code=11330068`);
					}
				});
			}
		<?php endif;?>

		<?php if ($arResult['SHOW_COUNTERS']):?>
			BX.UI.Hint.init(BX('tasksCommentsReadAll'));
		<?php endif;?>

		const toolbarCounters = document.querySelector('.task-interface-toolbar');

		if (toolbarCounters)
		{
			const toolbarCountersRobots = toolbarCounters.querySelector('.ui-actions-bar__buttons');
			if(toolbarCountersRobots)
			{
				toolbarCountersRobots.classList.add('task-interface-toolbar--item--3');
			}
		}

		// narrow viewports hide the main button label, so the menu arc keeps its own copy of that name
		const bindingMenuArc = document.getElementById('intranet_binding_menu_tasks_switcher');
		const bindingMenuMainButton = document.getElementById('intranet_binding_menu_tasks_switcher_top');
		if (bindingMenuArc && bindingMenuMainButton)
		{
			const bindingMenuName = bindingMenuMainButton.textContent.trim();
			if (bindingMenuName !== '')
			{
				bindingMenuArc.setAttribute('aria-label', bindingMenuName);
			}
		}


		<?php if ($isTasksGrid): ?>
		if (bindingMenuArc && bindingMenuMainButton)
		{
			const owner = bindingMenuArc.closest('.task-interface-toolbar--tasks-grid');
			if (owner && owner.contains(bindingMenuMainButton))
			{
				owner.tasksBindingViewport?.dispose();
				let popup = null;
				let opener = null;
				let returnFocusOnClose = false;
				const styles = new Map();
				const emitter = BX.Event.EventEmitter;
				const viewport = window.visualViewport;
				const gridId = () => BX.Tasks?.GridActions?.gridId;
				const ownsGrid = () => {
					const grid = BX.Main?.gridManager?.getInstanceById(gridId());
					return owner.isConnected && grid?.getContainer()?.closest('.tasks-task-list-grid');
				};
				const style = (node, values) => {
					if (!styles.has(node))
					{
						styles.set(node, node.getAttribute('style'));
					}
					Object.assign(node.style, values);
				};
				const bounds = () => ({
					left: window.scrollX + (viewport?.offsetLeft ?? 0) + 4,
					width: Math.max(0, (viewport?.width || document.documentElement.clientWidth || innerWidth) - 8),
				});
				const clamp = (event) => {
					const visible = bounds();
					const width = popup.getPopupContainer().getBoundingClientRect().width;
					event.left = Math.max(visible.left, Math.min(event.left, visible.left + visible.width - width));
				};
				const adjust = () => {
					if (!ownsGrid())
					{
						dispose();
						return;
					}
					if (popup?.isShown())
					{
						style(popup.getPopupContainer(), { maxWidth: `${bounds().width}px`, boxSizing: 'border-box' });
						popup.adjustPosition({ forceBindPosition: true });
					}
				};
				const listenViewport = (listen) => {
					for (const target of [window, viewport].filter(Boolean))
					{
						for (const name of ['resize', 'scroll'])
						{
							target[listen ? 'addEventListener' : 'removeEventListener'](name, adjust);
						}
					}
				};
				const detach = () => {
					listenViewport(false);
					document.removeEventListener('keyup', keyup, true);
					watchReturnFocus(false);
					returnFocusOnClose = false;
					if (popup)
					{
						popup.unsubscribe('onBeforeAdjustPosition', clamp);
						popup.unsubscribe('onClose', close);
						popup.unsubscribe('onAfterClose', afterClose);
						popup.unsubscribe('onDestroy', detach);
					}
					for (const [node, original] of styles)
					{
						if (original === null) { node.removeAttribute('style'); }
						else { node.setAttribute('style', original); }
					}
					styles.clear();
					popup = null;
				};
				const canRestoreFocus = () => {
					const active = document.activeElement;
					return active === document.body || active === opener
						|| popup?.getPopupContainer().contains(active);
				};
				const cancelReturnFocus = (event) => {
					if (event.isTrusted && (event.type !== 'focusin' || !canRestoreFocus()))
					{
						returnFocusOnClose = false;
					}
				};
				const watchReturnFocus = (listen) => {
					for (const name of ['pointerdown', 'keydown', 'click', 'focusin'])
					{
						document[listen ? 'addEventListener' : 'removeEventListener'](name, cancelReturnFocus, true);
					}
				};
				const keyup = (event) => {
					returnFocusOnClose = event.key === 'Escape';
				};
				const close = () => {
					listenViewport(false);
					document.removeEventListener('keyup', keyup, true);
				};
				const afterClose = () => {
					watchReturnFocus(false);
					if (returnFocusOnClose && opener?.isConnected && canRestoreFocus())
					{
						opener.focus({ preventScroll: true });
					}
					returnFocusOnClose = false;
				};
				const initializePopup = (event) => {
					const [id, bindElement, options] = event.getCompatData();
					if (id === 'menu-popup-intranet_binding_menu_tasks_switcher'
						&& opener && owner.contains(bindElement) && ownsGrid())
					{
						options.focusTrap = {
							initialFocus: '[role="menuitem"]',
							looped: false,
						};
					}
				};
				const show = (event) => {
					const candidate = event.getTarget();
					if (!opener || !ownsGrid() || candidate.getId() !== 'menu-popup-intranet_binding_menu_tasks_switcher')
					{
						return;
					}
					if (popup !== candidate)
					{
						detach();
						popup = candidate;
						popup.subscribe('onBeforeAdjustPosition', clamp);
						popup.subscribe('onClose', close);
						popup.subscribe('onAfterClose', afterClose);
						popup.subscribe('onDestroy', detach);
					}
					popup.setBindElement(opener);
					returnFocusOnClose = false;
					document.addEventListener('keyup', keyup, true);
					watchReturnFocus(true);
					for (const node of popup.getPopupContainer().querySelectorAll('.menu-popup-item-text'))
					{
						style(node, { whiteSpace: 'normal', overflowWrap: 'anywhere', minWidth: '0', height: 'auto' });
						style(node.closest('.menu-popup-item'), { height: 'auto', minHeight: '36px' });
					}
					listenViewport(true);
					adjust();
				};
				const click = (event) => {
					const target = event.target.closest('button');
					if (target === bindingMenuArc || target === bindingMenuMainButton)
					{
						opener = target;
					}
				};
				const observer = new MutationObserver(() => {
					if (!owner.isConnected) { dispose(); }
				});
				const dispose = () => {
					detach();
					owner.removeEventListener('click', click, true);
					emitter.unsubscribe('BX.Main.Popup:onShow', show);
					emitter.unsubscribe('BX.Main.Popup:onInit', initializePopup);
					observer.disconnect();
					delete owner.tasksBindingViewport;
				};
				owner.tasksBindingViewport = { dispose };
				owner.addEventListener('click', click, true);
				emitter.subscribe('BX.Main.Popup:onShow', show);
				emitter.subscribe('BX.Main.Popup:onInit', initializePopup);
				observer.observe(document.body, { childList: true, subtree: true });
			}
		}
		<?php endif; ?>

		if (document.location.hash === '#robots')
		{
			BX.Runtime.loadExtension('ui.tour').then(
				(exports) =>
				{
					const {Guide} = exports;

					const robotsBtn = document.querySelector('.--robots');
					if (robotsBtn)
					{
						const guide = new Guide({
							steps: [
								{
									target: robotsBtn,
									title: '<?= CUtil::JSEscape(Loc::getMessage('TASKS_TOOLBAR_COMPONENT_ROBOTS_GUIDE_TEXT')) ?>',
									text: '',
								}
							],
							onEvents: true,
						});

						guide.start();
						guide.getPopup().setAutoHide(true);
						guide.getPopup().setClosingByEsc(true);
					}
				}
			);
		}

		<?php if ($showNewTaskCardPopup): ?>
			BX.Tasks.V2.Component.Onboarding.NewCardPopup.show();
		<?php endif; ?>

		<?php if ($showNewTaskChatButtonPopup): ?>
			BX.Tasks.V2.Component.Onboarding.NewChatButtonPopup.show();
		<?php endif; ?>

		<?php if ($showNewFiltersClue): ?>
			const searchContainer = document.getElementById('<?= CUtil::JSEscape($filterId) ?>_search_container');
			// air theme collapses the search row into a button on narrow viewports
			if (searchContainer && searchContainer.offsetParent !== null && searchContainer.offsetWidth > 0)
			{
				// the place in the queue is taken synchronously, the hint bundle arrives inside the slot
				BX.UI.BannerDispatcher.normal.toQueue((onDone) => {
					let isSlotReleased = false;
					let loadTimeoutId = null;
					const releaseSlot = () => {
						if (isSlotReleased)
						{
							return;
						}

						isSlotReleased = true;
						clearTimeout(loadTimeoutId);
						onDone();
					};
					loadTimeoutId = setTimeout(releaseSlot, 10000);

					BX.Runtime.loadExtension('tasks.v2.component.onboarding.new-filters-hint')
						.then((exports) => {
							if (isSlotReleased)
							{
								return;
							}

							clearTimeout(loadTimeoutId);
							exports.NewFiltersHint.show(searchContainer, releaseSlot);
						})
						.catch(() => {
							releaseSlot();
						});
				});
			}
		<?php endif; ?>

		<?php if ($showConsultationAha): ?>
			BX.Runtime.loadExtension('tasks.v2.component.onboarding.consultation-button').then((exports) => {
					exports.ConsultationButton.show();
				});
		<?php endif; ?>
	});
</script>
