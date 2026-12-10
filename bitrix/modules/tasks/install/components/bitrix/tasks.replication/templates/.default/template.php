<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

/** @var array $arResult */
/** @var array $arParams */
/** @var CBitrixComponent $component */

use Bitrix\Main\Localization\Loc;
use Bitrix\Main\UI\Extension;
use Bitrix\Main\Web\Json;
use Bitrix\UI\Buttons\AirButtonStyle;
use Bitrix\UI\Buttons\Button;
use Bitrix\UI\Buttons\Color;
use Bitrix\UI\Buttons\Icon;
use Bitrix\UI\Buttons\JsCode;
use Bitrix\UI\Buttons\Size;
use Bitrix\UI\Toolbar\ButtonLocation;
use Bitrix\UI\Toolbar\Facade\Toolbar;

Loc::loadMessages(__FILE__);

Extension::load([
	'tasks.v2.application.replication',
	'tasks.v2.application.task-card',
]);

// Штатный тулбар раздела: фильтр (роль/«Активные»/поиск) + кнопка «Создать» (AC-S-002).
Toolbar::addFilter([
	'FILTER_ID' => $arResult['filterId'],
	'GRID_ID' => $arResult['gridId'],
	'FILTER' => $arResult['FILTER']['FIELDS'],
	'FILTER_PRESETS' => $arResult['FILTER']['PRESETS'],
	'ENABLE_LABEL' => true,
	'ENABLE_LIVE_SEARCH' => true,
	'RESET_TO_DEFAULT_MODE' => true,
]);

if ($arResult['canCreate'])
{
	// Открывает форму нового правила силами приложения раздела: карточка показывается сразу
	// с раскрытым полем повтора, а после закрытия обновляется грид.
	$createButton = new Button([
		'text' => Loc::getMessage('TASKS_REPLICATION_SECTION_CREATE'),
		'color' => Color::SUCCESS,
		'click' => new JsCode('BX.Tasks?.V2?.ReplicationCreate?.open?.();'),
	]);
	$createButton->addAttribute('data-testid', 'tasks-replication-create-btn');
	Toolbar::addButton($createButton, ButtonLocation::AFTER_TITLE);
}

// Кнопка ролевого среза «Роли» (первый ряд тулбара, после «Создать») — по образцу
// кнопки «Все роли» списка задач. Меню ролей строит приложение (RoleSelect на
// ui.system.menu); подпись — восстановленная роль из user options.
$rolesButton = (new Button())
	->setText($arResult['roleName'])
	->setCollapsedIcon(Icon::TWO_PERSONS)
	->setStyle(AirButtonStyle::OUTLINE)
	->setDropdown()
	->addAttribute('data-role', 'tasks-replication-role-button')
	->addAttribute('data-testid', 'tasks-replication-role-btn')
;
Toolbar::addButton($rolesButton, ButtonLocation::AFTER_TITLE);

$settingsButtonId = 'tasks-replication-popup-menu-options';
$settingsMenuId = 'tasks-replication-popup-menu';
$settingsButton = new Button([
	'color' => Color::LIGHT_BORDER,
	'icon' => Icon::SETTING,
]);
$settingsButton
	->addClass('ui-btn-themes webform-cogwheel')
	->addAttribute('id', $settingsButtonId)
	->addAttribute('data-role', 'tasks-replication-section-settings')
	->addAttribute('data-testid', 'tasks-replication-settings-btn')
	->addAttribute('aria-label', Loc::getMessage('TASKS_V2_REPLICATION_SECTION_SETTINGS'))
	->addAttribute('aria-haspopup', 'menu')
	->addAttribute('aria-expanded', 'false')
	->addAttribute('aria-controls', $settingsMenuId)
	->bindEvent('click', new JsCode('BX.Tasks?.V2?.ReplicationSettings?.open?.();'))
;
Toolbar::addButton($settingsButton, ButtonLocation::RIGHT);

// Тумблер боковой панели «Расписание» (AC-S-016, макет ControlsBar.tsx:44-49):
// живёт на уровне панели периода (below_pagetitle), рядом с переключателем масштаба;
// клик открывает/закрывает панель приложения (BX.Tasks.V2.ReplicationSchedule.toggle),
// активное состояние подсвечивает app. Рендерится ниже, в хосте периода.
// Кнопка вне тулбара, поэтому air-дизайн включаем явно (тулбар делает это за свои
// кнопки сам, см. ui.toolbar); стиль — как у outline-кнопок раздела.
$scheduleButton = (new Button())
	->setText(Loc::getMessage('TASKS_V2_REPLICATION_SCHEDULE_TOGGLE'))
	->setAirDesign()
	->setStyle(AirButtonStyle::OUTLINE)
	->setSize(Size::SMALL)
	->setIcon(Icon::LIST)
	->addAttribute('data-role', 'tasks-replication-schedule-toggle')
	->bindEvent('click', new JsCode('BX.Tasks?.V2?.ReplicationSchedule?.toggle?.();'))
;

// Grid-mode убирает боковые паддинги workarea — раздел работает во всю ширину (AC-S-002).
$GLOBALS['APPLICATION']->SetPageProperty(
	'BodyClass',
	trim($GLOBALS['APPLICATION']->GetPageProperty('BodyClass') . ' grid-mode'),
);

// Панель периода (День/Неделя/Месяц/Год) — штатный NavigationPanel под заголовком раздела
// (view-target below_pagetitle → .page__actions). Приложение монтирует панель в хост по id.
$periodPanelId = 'tasks-replication-period-' . mt_rand();

// Host for the "Schedule graph" switch, on the left next to the period panel.
$graphSwitchId = 'tasks-replication-graph-switch-' . mt_rand();

// Хост панели навигации по времени («Сегодня» ‹ › + подпись) — рядом с панелью периода
$navPanelId = 'tasks-replication-nav-' . mt_rand();

$containerId = 'tasks-replication-section-' . mt_rand();

$params = [
	'gridId' => $arResult['gridId'],
	'userId' => (int)$arResult['userId'],
	'rights' => [
		'canCreate' => (bool)$arResult['canCreate'],
	],
	'templateAddUrl' => (string)$arResult['templateAddUrl'],
	'tzOffset' => (int)$arResult['tzOffset'],
	'period' => (string)$arResult['period'],
	'scheduleEnabled' => (bool)$arResult['scheduleEnabled'],
	'roleId' => (string)$arResult['roleId'],
	'sectionSettings' => $arResult['sectionSettings'],
	'settingsButtonId' => $settingsButtonId,
	'periodPanelId' => $periodPanelId,
	'graphSwitchId' => $graphSwitchId,
	'navPanelId' => $navPanelId,
];
?>

<?php $this->SetViewTarget('below_pagetitle'); ?>
<div class="tasks-replication-section-toolbar" data-testid="tasks-replication-toolbar">
	<div class="tasks-replication-section-toolbar-controls">
		<div
			id="<?= htmlspecialcharsbx($periodPanelId) ?>"
			class="tasks-replication-section-period-host"
			data-testid="tasks-replication-period-panel"
		></div>
		<div id="<?= htmlspecialcharsbx($graphSwitchId) ?>" class="tasks-replication-section-graph-switch-host"></div>
	</div>
	<div class="tasks-replication-section-toolbar-actions">
		<div id="<?= htmlspecialcharsbx($navPanelId) ?>" class="tasks-replication-section-nav-host"></div>
		<?= $scheduleButton->render() ?>
	</div>
</div>
<?php $this->EndViewTarget(); ?>

<div id="<?= htmlspecialcharsbx($containerId) ?>" class="tasks-replication-section-host"></div>

<script>
	BX.ready(() => {
		const container = document.getElementById('<?= CUtil::JSEscape($containerId) ?>');
		if (container)
		{
			(new BX.Tasks.V2.Application.Replication(<?= Json::encode($params) ?>)).mount(container);
		}
	});
</script>
