<?php

use Bitrix\Intranet\Infrastructure\Agent\CalcAnnualSummary;
use Bitrix\Intranet\Infrastructure\Service\AnnualSummary\PreparationControl;
use Bitrix\Intranet\Public\Event\OnInitSummaryProvidersEvent;
use Bitrix\Intranet\Public\Provider\AnnualSummary\SummaryProviderInterface;
use Bitrix\Intranet\Public\Provider\AnnualSummary\UserListProvider;
use Bitrix\Intranet\Public\Service\AnnualSummary\AdminAccess;
use Bitrix\Intranet\Public\Service\AnnualSummary\ShowControl;
use Bitrix\Intranet\Public\Service\AnnualSummary\TextPreparationControl;
use Bitrix\Main\ArgumentException;
use Bitrix\Main\Config\Option;
use Bitrix\Main\Context;
use Bitrix\Main\EventResult;
use Bitrix\Main\Loader;
use Bitrix\Main\Localization\Loc;
use Bitrix\Main\Type\Date;
use Bitrix\Main\Type\DateTime;
use Bitrix\Main\UI\Extension;
use Bitrix\Main\UI\Filter;
use Bitrix\Main\UI\PageNavigation;

require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/prolog_admin_before.php';

if (!Loader::includeModule('intranet') || !(new AdminAccess())->isAllowed())
{
	$APPLICATION->AuthForm(Loc::getMessage('ACCESS_DENIED'));
}

Loc::loadMessages(__FILE__);
CJSCore::Init(['window']);
Extension::load('intranet.annual-summary-admin');
$APPLICATION->SetTitle(Loc::getMessage('INTRANET_AS_ADMIN_TITLE'));

$request = Context::getCurrent()->getRequest();
$sessionError = false;
$gridId = 'intranet_annual_summary_users';
$filterId = 'intranet_annual_summary_users_filter';
$isGridRequest = $request->get('grid_id') === $gridId || $request->get('bxajaxid') !== null;
$showMessage = null;
$showFailed = false;
$resetShowMessage = null;
$resetShowFailed = false;
$regenerateTextsMessage = null;
$regenerateTextsFailed = false;
if (
	!$isGridRequest
	&& $request->isPost()
	&& $request->getPost('annual_summary_user_texts_action') === 'regenerate'
)
{
	if (check_bitrix_sessid())
	{
		try
		{
			$userId = filter_var(
				$request->getPost('annual_summary_user_texts_user_id'),
				FILTER_VALIDATE_INT,
				['options' => ['min_range' => 1, 'max_range' => 2147483647]],
			);
			if ($userId === false)
			{
				throw new ArgumentException('User ID must be a positive int32.', 'userId');
			}

			(new TextPreparationControl())->regenerateForUser($userId);
			$regenerateTextsMessage = 'INTRANET_AS_ADMIN_REGENERATE_USER_TEXTS_SUCCESS';
		}
		catch (\Throwable)
		{
			$regenerateTextsMessage = 'INTRANET_AS_ADMIN_REGENERATE_USER_TEXTS_FAILED';
			$regenerateTextsFailed = true;
		}
	}
	else
	{
		$sessionError = true;
	}
}
if (
	!$isGridRequest
	&& $request->isPost()
	&& $request->getPost('annual_summary_show_action') === 'reset_user_show'
)
{
	if (check_bitrix_sessid())
	{
		try
		{
			$userId = filter_var(
				$request->getPost('annual_summary_show_user_id'),
				FILTER_VALIDATE_INT,
				['options' => ['min_range' => 1, 'max_range' => 2147483647]],
			);
			if ($userId === false)
			{
				throw new ArgumentException('User ID must be a positive int32.', 'userId');
			}

			(new ShowControl())->resetUserShow($userId);
			$resetShowMessage = 'INTRANET_AS_ADMIN_RESET_USER_SHOW_SUCCESS';
		}
		catch (\Throwable)
		{
			$resetShowMessage = 'INTRANET_AS_ADMIN_RESET_USER_SHOW_FAILED';
			$resetShowFailed = true;
		}
	}
	else
	{
		$sessionError = true;
	}
}
if (
	!$isGridRequest
	&& $request->isPost()
	&& $request->getPost('annual_summary_show_action') === 'show_now'
)
{
	if (check_bitrix_sessid())
	{
		try
		{
			(new ShowControl())->showNow();
			$showMessage = 'INTRANET_AS_ADMIN_SHOW_NOW_SUCCESS';
		}
		catch (\Throwable)
		{
			$showMessage = 'INTRANET_AS_ADMIN_SHOW_NOW_FAILED';
			$showFailed = true;
		}
	}
	else
	{
		$sessionError = true;
	}
}

$agentFilter = [
	'MODULE_ID' => 'intranet',
	'=NAME' => CalcAnnualSummary::class . '::execAgent();',
	'ACTIVE' => 'Y',
];
$calculationAgent = CAgent::GetList([], $agentFilter)->Fetch();
$calculationError = null;
$startAt = $request->getPost('annual_summary_start_at');
$startAtValue = is_string($startAt) ? $startAt : '';
$calculationAction = $request->getPost('annual_summary_action');
if (
	!$isGridRequest
	&& $request->isPost()
	&& in_array($calculationAction, ['start', 'schedule', 'stop'], true)
)
{
	if (check_bitrix_sessid())
	{
		if ($calculationAction === 'stop')
		{
			if ($calculationAgent)
			{
				try
				{
					if (!CAgent::Delete((int)$calculationAgent['ID']))
					{
						$calculationError = 'INTRANET_AS_ADMIN_STOP_FAILED';
					}
				}
				catch (\Throwable)
				{
					$calculationError = 'INTRANET_AS_ADMIN_STOP_FAILED';
				}
			}
		}
		elseif (!$calculationAgent)
		{
			$delay = 1;
			if ($calculationAction === 'schedule')
			{
				$isDateValid = false;
				if (is_string($startAt) && $startAt !== '')
				{
					$dateFormat = DateTime::getFormat();
					foreach ([$dateFormat, str_replace(':s', '', $dateFormat)] as $format)
					{
						$parsedDate = date_parse_from_format($format, $startAt);
						if ($parsedDate['error_count'] === 0 && $parsedDate['warning_count'] === 0)
						{
							$isDateValid = true;

							break;
						}
					}
				}
				if (!$isDateValid)
				{
					$calculationError = 'INTRANET_AS_ADMIN_START_AT_INVALID';
				}
				else
				{
					$delay = DateTime::createFromUserTime($startAt)->getTimestamp() - time();
					if ($delay <= 0)
					{
						$calculationError = 'INTRANET_AS_ADMIN_START_AT_INVALID';
					}
				}
			}
			if ($calculationError === null)
			{
				try
				{
					CalcAnnualSummary::bind($delay);
				}
				catch (\Throwable)
				{
					$calculationError = 'INTRANET_AS_ADMIN_START_FAILED';
				}
			}
		}
		$calculationAgent = CAgent::GetList([], $agentFilter)->Fetch();
		if ($calculationAction !== 'stop' && !$calculationAgent && $calculationError === null)
		{
			$calculationError = 'INTRANET_AS_ADMIN_START_FAILED';
		}
	}
	else
	{
		$sessionError = true;
	}
}

$preparationControl = new PreparationControl();
$preparationAgent = $preparationControl->getAgent();
$preparationError = null;
$preparationAction = $request->getPost('annual_summary_preparation_action');
if (
	!$isGridRequest
	&& $request->isPost()
	&& in_array($preparationAction, ['start', 'stop'], true)
)
{
	if (check_bitrix_sessid())
	{
		try
		{
			if ($preparationAction === 'stop')
			{
				$preparationControl->stop();
			}
			else
			{
				$preparationControl->start();
			}
		}
		catch (\Throwable)
		{
			$preparationError = $preparationAction === 'stop'
				? 'INTRANET_AS_ADMIN_PREPARATION_STOP_FAILED'
				: 'INTRANET_AS_ADMIN_PREPARATION_START_FAILED';
		}
		$preparationAgent = $preparationControl->getAgent();
	}
	else
	{
		$sessionError = true;
	}
}

$providers = [];
$event = new OnInitSummaryProvidersEvent(
	new Date('01.01.2026', 'd.m.Y'),
	new Date('01.12.2026', 'd.m.Y'),
);
$event->send();
foreach ($event->getResults() as $result)
{
	if ($result->getType() === EventResult::SUCCESS)
	{
		$provider = $result->getParameters()['provider'] ?? [];
		if ($provider instanceof SummaryProviderInterface)
		{
			$providers[$provider->getId()] = $provider;
		}
	}
}
$providersError = false;
if (
	!$isGridRequest
	&& $request->isPost()
	&& $request->getPost('annual_summary_action') === 'save_providers'
	&& $request->getPost('annual_summary_providers_present') === 'Y'
)
{
	if (check_bitrix_sessid())
	{
		try
		{
			$rows = $request->getPost('annual_summary_providers');
			if ($rows === null && $providers === [])
			{
				$rows = [];
			}
			if (!is_array($rows) || !array_is_list($rows) || count($rows) !== count($providers))
			{
				throw new ArgumentException('Invalid provider selection.');
			}

			$knownIds = [];
			foreach ($providers as $provider)
			{
				$knownIds[] = $provider->getId();
			}
			$seenIds = [];
			$disabledIds = [];
			foreach ($rows as $row)
			{
				if (
					!is_array($row)
					|| count($row) !== 2
					|| !isset($row['id'], $row['enabled'])
					|| !is_string($row['id'])
					|| !is_string($row['enabled'])
					|| !in_array($row['enabled'], ['Y', 'N'], true)
					|| !in_array($row['id'], $knownIds, true)
					|| in_array($row['id'], $seenIds, true)
				)
				{
					throw new ArgumentException('Invalid provider selection.');
				}
				$seenIds[] = $row['id'];
				if ($row['enabled'] === 'N')
				{
					$disabledIds[] = $row['id'];
				}
			}

			$json = json_encode($disabledIds);
			if ($json === false)
			{
				throw new ArgumentException('Invalid provider selection encoding.');
			}
			Option::set('intranet', 'annual_summary_disabled_provider_ids', $json);
		}
		catch (ArgumentException)
		{
			$providersError = true;
		}
	}
	else
	{
		$sessionError = true;
	}
}
$disabledProviderIds = json_decode(Option::get('intranet', 'annual_summary_disabled_provider_ids', '[]'));
if (!is_array($disabledProviderIds) || !array_is_list($disabledProviderIds))
{
	$disabledProviderIds = [];
}
foreach ($disabledProviderIds as $id)
{
	if (!is_string($id))
	{
		$disabledProviderIds = [];

		break;
	}
}

$filterFields = [
	[
		'id' => 'ID',
		'name' => Loc::getMessage('INTRANET_AS_ADMIN_GRID_ID'),
		'type' => 'string',
		'default' => true,
	],
	[
		'id' => 'LESS_THAN_FIVE',
		'name' => Loc::getMessage('INTRANET_AS_ADMIN_FILTER_LESS_THAN_FIVE'),
		'type' => 'checkbox',
		'default' => true,
	],
];
$userFilter = array_intersect_key(
	(new Filter\Options($filterId))->getFilter($filterFields),
	['ID' => true, 'FIND' => true, 'LESS_THAN_FIVE' => true],
);
$navigation = new PageNavigation($gridId);
$navigation->allowAllRecords(false)->setPageSizes([20])->setPageSize(20)->initFromUri();
if ($request->get('clear_nav') === 'Y')
{
	$navigation->setCurrentPage(1);
}
$page = (new UserListProvider())->getPage($navigation->getLimit(), $navigation->getOffset(), $userFilter);
$navigation->setRecordCount($page['totalCount']);
$gridRows = [];
foreach ($page['rows'] as $row)
{
	$gridRows[] = [
		'id' => $row['user']['ID'],
		'actions' => [
			[
				'text' => Loc::getMessage('INTRANET_AS_ADMIN_SHOW_USER_SUMMARY'),
				'onclick' => 'BX.Intranet.AnnualSummaryAdmin.open(' . (int)$row['user']['ID'] . ');',
				'default' => true,
			],
			[
				'text' => Loc::getMessage('INTRANET_AS_ADMIN_EDIT_USER_METRICS'),
				'onclick' => 'BX.Intranet.AnnualSummaryAdmin.edit(' . (int)$row['user']['ID'] . ');',
			],
			[
				'text' => Loc::getMessage('INTRANET_AS_ADMIN_RESET_USER_SHOW'),
				'onclick' => "(function(form){form.elements['annual_summary_show_user_id'].value="
					. (int)$row['user']['ID'] . ";form.submit();})(document.forms['annual_summary_reset_show']);",
			],
			[
				'text' => Loc::getMessage('INTRANET_AS_ADMIN_REGENERATE_USER_TEXTS'),
				'onclick' => "(function(form){form.elements['annual_summary_user_texts_user_id'].value="
					. (int)$row['user']['ID'] . ";form.submit();})(document.forms['annual_summary_user_texts']);",
			],
		],
		'columns' => [
			'ID' => (int)$row['user']['ID'],
			'NAME' => htmlspecialcharsbx(CUser::FormatName(CSite::GetNameFormat(), $row['user'], true, false)),
			'METRIC_CODES' => implode(', ', array_map('htmlspecialcharsbx', $row['metricCodes'])),
			'METRIC_COUNT' => (int)$row['metricCount'],
		],
	];
}

$tabControl = new CAdminTabControl('annualSummaryTabs', [
	[
		'DIV' => 'annual_summary_users',
		'TAB' => Loc::getMessage('INTRANET_AS_ADMIN_TAB_USERS'),
		'TITLE' => Loc::getMessage('INTRANET_AS_ADMIN_TAB_USERS'),
	],
	[
		'DIV' => 'annual_summary_providers',
		'TAB' => Loc::getMessage('INTRANET_AS_ADMIN_TAB_PROVIDERS'),
		'TITLE' => Loc::getMessage('INTRANET_AS_ADMIN_PROVIDERS_TITLE'),
	],
	[
		'DIV' => 'annual_summary_generation',
		'TAB' => Loc::getMessage('INTRANET_AS_ADMIN_TEXTS_TAB'),
		'TITLE' => Loc::getMessage('INTRANET_AS_ADMIN_TEXTS_TAB'),
	],
], true, true);

require $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/prolog_admin_after.php';

if ($sessionError)
{
	CAdminMessage::ShowMessage([
		'MESSAGE' => Loc::getMessage('MAIN_SESSION_EXPIRED'),
		'TYPE' => 'ERROR',
		'DETAILS' => '',
	]);
}
if ($showMessage !== null)
{
	CAdminMessage::ShowMessage([
		'MESSAGE' => htmlspecialcharsbx(Loc::getMessage($showMessage)),
		'TYPE' => $showFailed ? 'ERROR' : 'OK',
		'DETAILS' => '',
	]);
}
if ($resetShowMessage !== null)
{
	CAdminMessage::ShowMessage([
		'MESSAGE' => htmlspecialcharsbx(Loc::getMessage($resetShowMessage)),
		'TYPE' => $resetShowFailed ? 'ERROR' : 'OK',
		'DETAILS' => '',
	]);
}
if ($regenerateTextsMessage !== null)
{
	CAdminMessage::ShowMessage([
		'MESSAGE' => htmlspecialcharsbx(Loc::getMessage($regenerateTextsMessage)),
		'TYPE' => $regenerateTextsFailed ? 'ERROR' : 'OK',
		'DETAILS' => '',
	]);
}
if ($providersError)
{
	CAdminMessage::ShowMessage([
		'MESSAGE' => htmlspecialcharsbx(Loc::getMessage('INTRANET_AS_ADMIN_PROVIDERS_INVALID')),
		'TYPE' => 'ERROR',
		'DETAILS' => '',
	]);
}
if ($calculationError !== null)
{
	CAdminMessage::ShowMessage([
		'MESSAGE' => htmlspecialcharsbx(Loc::getMessage($calculationError)),
		'TYPE' => 'ERROR',
		'DETAILS' => '',
	]);
}
if ($preparationError !== null)
{
	CAdminMessage::ShowMessage([
		'MESSAGE' => htmlspecialcharsbx(Loc::getMessage($preparationError)),
		'TYPE' => 'ERROR',
		'DETAILS' => '',
	]);
}
?>
<p data-testid="intranet-annual-summary-admin-intro">
	<?= htmlspecialcharsbx(Loc::getMessage('INTRANET_AS_ADMIN_INTRO')) ?>
</p>
<?php if ($calculationAgent): ?>
	<p>
		<?= htmlspecialcharsbx(Loc::getMessage('INTRANET_AS_ADMIN_NEXT_EXEC', [
			'#DATE#' => $calculationAgent['NEXT_EXEC'],
		])) ?>
	</p>
<?php endif; ?>
<form name="annual_summary_calculation" method="post" action="<?= htmlspecialcharsbx($APPLICATION->GetCurPage()) ?>">
	<?= bitrix_sessid_post() ?>
	<input type="hidden" name="lang" value="<?= htmlspecialcharsbx(LANGUAGE_ID) ?>">
	<p>
		<button
			class="adm-btn"
			type="submit"
			name="annual_summary_action"
			value="start"
			<?= $calculationAgent ? 'disabled' : '' ?>
		>
			<?= htmlspecialcharsbx(Loc::getMessage('INTRANET_AS_ADMIN_START')) ?>
		</button>
	</p>
	<p>
		<label for="annual_summary_start_at">
			<?= htmlspecialcharsbx(Loc::getMessage('INTRANET_AS_ADMIN_START_AT')) ?>
		</label>
		<?= str_replace(
			'name="annual_summary_start_at"',
			'id="annual_summary_start_at" name="annual_summary_start_at"',
			CalendarDate('annual_summary_start_at', htmlspecialcharsbx($startAtValue), 'annual_summary_calculation', 20),
		) ?>
		<button
			class="adm-btn"
			type="submit"
			name="annual_summary_action"
			value="schedule"
			<?= $calculationAgent ? 'disabled' : '' ?>
		>
			<?= htmlspecialcharsbx(Loc::getMessage('INTRANET_AS_ADMIN_SCHEDULE')) ?>
		</button>
	</p>
	<?php if ($calculationAgent): ?>
		<p>
			<button class="adm-btn" type="submit" name="annual_summary_action" value="stop">
				<?= htmlspecialcharsbx(Loc::getMessage('INTRANET_AS_ADMIN_STOP')) ?>
			</button>
		</p>
	<?php endif; ?>
</form>
<form name="annual_summary_show" method="post" action="<?= htmlspecialcharsbx($APPLICATION->GetCurPage()) ?>">
	<?= bitrix_sessid_post() ?>
	<input type="hidden" name="lang" value="<?= htmlspecialcharsbx(LANGUAGE_ID) ?>">
	<p>
		<button class="adm-btn" type="submit" name="annual_summary_show_action" value="show_now">
			<?= htmlspecialcharsbx(Loc::getMessage('INTRANET_AS_ADMIN_SHOW_NOW')) ?>
		</button>
	</p>
	<p>
		<?= htmlspecialcharsbx(Loc::getMessage('INTRANET_AS_ADMIN_SHOW_NOW_HINT')) ?>
	</p>
</form>
<form name="annual_summary_reset_show" method="post" action="<?= htmlspecialcharsbx($APPLICATION->GetCurPage()) ?>">
	<?= bitrix_sessid_post() ?>
	<input type="hidden" name="lang" value="<?= htmlspecialcharsbx(LANGUAGE_ID) ?>">
	<input type="hidden" name="annual_summary_show_action" value="reset_user_show">
	<input type="hidden" name="annual_summary_show_user_id" value="">
</form>
<form name="annual_summary_user_texts" method="post" action="<?= htmlspecialcharsbx($APPLICATION->GetCurPage()) ?>">
	<?= bitrix_sessid_post() ?>
	<input type="hidden" name="lang" value="<?= htmlspecialcharsbx(LANGUAGE_ID) ?>">
	<input type="hidden" name="annual_summary_user_texts_action" value="regenerate">
	<input type="hidden" name="annual_summary_user_texts_user_id" value="">
</form>
<?php
$tabControl->Begin();
$tabControl->BeginNextTab();
?>
<tr>
	<td colspan="2">
		<p>
			<?= htmlspecialcharsbx(Loc::getMessage('INTRANET_AS_ADMIN_GRID_ELIGIBILITY')) ?>
		</p>
<?php
$columns = [];
foreach (['ID', 'NAME', 'METRIC_CODES', 'METRIC_COUNT'] as $columnId)
{
	$columns[] = [
		'id' => $columnId,
		'name' => Loc::getMessage('INTRANET_AS_ADMIN_GRID_' . $columnId),
		'default' => true,
	];
}
$APPLICATION->IncludeComponent('bitrix:main.ui.filter', '', [
	'FILTER_ID' => $filterId,
	'GRID_ID' => $gridId,
	'FILTER' => $filterFields,
	'ENABLE_LIVE_SEARCH' => true,
	'ENABLE_LABEL' => true,
	'MESSAGES' => [
		'MAIN_UI_FILTER__PLACEHOLDER_DEFAULT' => Loc::getMessage('INTRANET_AS_ADMIN_FILTER_FIND'),
	],
]);
$APPLICATION->IncludeComponent('bitrix:main.ui.grid', '', [
	'GRID_ID' => $gridId,
	'COLUMNS' => $columns,
	'ROWS' => $gridRows,
	'NAV_OBJECT' => $navigation,
	'TOTAL_ROWS_COUNT' => $page['totalCount'],
	'NAV_PARAM_NAME' => $navigation->getId(),
	'CURRENT_PAGE' => $navigation->getCurrentPage(),
	'PAGE_COUNT' => $navigation->getPageCount(),
	'SHOW_NAVIGATION_PANEL' => true,
	'SHOW_PAGINATION' => true,
	'AJAX_MODE' => 'Y',
	'AJAX_ID' => CAjax::getComponentID('bitrix:main.ui.grid', '.default', ''),
	'AJAX_OPTION_JUMP' => 'N',
	'AJAX_OPTION_STYLE' => 'N',
	'AJAX_OPTION_HISTORY' => 'N',
	'ALLOW_SORT' => false,
	'SHOW_MORE_BUTTON' => false,
	'SHOW_PAGESIZE' => false,
	'SHOW_ROW_CHECKBOXES' => false,
	'SHOW_CHECK_ALL_CHECKBOXES' => false,
	'SHOW_ROW_ACTIONS_MENU' => true,
	'SHOW_ACTION_PANEL' => false,
]);
?>
	</td>
</tr>
<?php $tabControl->BeginNextTab(); ?>
<tr>
	<td colspan="2">
		<form id="annual-summary-providers-form" method="post" action="<?= htmlspecialcharsbx($APPLICATION->GetCurPage()) ?>">
			<?= bitrix_sessid_post() ?>
			<input type="hidden" name="lang" value="<?= htmlspecialcharsbx(LANGUAGE_ID) ?>">
			<input type="hidden" name="annualSummaryTabs_active_tab" value="annual_summary_providers">
			<input type="hidden" name="annual_summary_action" value="save_providers">
			<input type="hidden" name="annual_summary_providers_present" value="Y">
			<p>
				<button class="adm-btn" type="button" data-provider-enabled="Y">
					<?= htmlspecialcharsbx(Loc::getMessage('INTRANET_AS_ADMIN_PROVIDERS_SELECT_ALL')) ?>
				</button>
				<button class="adm-btn" type="button" data-provider-enabled="N">
					<?= htmlspecialcharsbx(Loc::getMessage('INTRANET_AS_ADMIN_PROVIDERS_CLEAR_ALL')) ?>
				</button>
			</p>
			<table>
				<thead>
					<tr>
						<th scope="col"><?= htmlspecialcharsbx(Loc::getMessage('INTRANET_AS_ADMIN_PROVIDER_ID')) ?></th>
						<th scope="col"><?= htmlspecialcharsbx(Loc::getMessage('INTRANET_AS_ADMIN_PROVIDER_ENABLED')) ?></th>
					</tr>
				</thead>
				<tbody>
					<?php foreach (array_values($providers) as $index => $provider): ?>
						<?php $providerId = $provider->getId(); ?>
						<tr>
							<td>
								<label for="annual-summary-provider-<?= $index ?>"><?= htmlspecialcharsbx($providerId) ?></label>
								<input
									type="hidden"
									name="annual_summary_providers[<?= $index ?>][id]"
									value="<?= htmlspecialcharsbx($providerId) ?>"
								>
							</td>
							<td>
								<input
									type="hidden"
									name="annual_summary_providers[<?= $index ?>][enabled]"
									value="N"
								>
								<input
									class="js-annual-summary-provider-enabled"
									id="annual-summary-provider-<?= $index ?>"
									type="checkbox"
									name="annual_summary_providers[<?= $index ?>][enabled]"
									value="Y"
									<?php if (!in_array($providerId, $disabledProviderIds, true)): ?>
										checked
									<?php endif; ?>
								>
							</td>
						</tr>
					<?php endforeach; ?>
				</tbody>
			</table>
			<input type="submit" value="<?= htmlspecialcharsbx(Loc::getMessage('INTRANET_AS_ADMIN_PROVIDERS_SAVE')) ?>">
		</form>
	</td>
</tr>
<?php
$tabControl->BeginNextTab();
?>
<tr>
	<td colspan="2">
		<h2><?= htmlspecialcharsbx(Loc::getMessage('INTRANET_AS_ADMIN_PREPARATION_TITLE')) ?></h2>
		<form
			name="annual_summary_preparation"
			data-testid="intranet-annual-summary-preparation-form"
			method="post"
			action="<?= htmlspecialcharsbx($APPLICATION->GetCurPage()) ?>"
		>
			<?= bitrix_sessid_post() ?>
			<input type="hidden" name="lang" value="<?= htmlspecialcharsbx(LANGUAGE_ID) ?>">
			<input type="hidden" name="annualSummaryTabs_active_tab" value="annual_summary_generation">
			<?php if ($preparationAgent): ?>
				<p>
					<?= htmlspecialcharsbx(Loc::getMessage('INTRANET_AS_ADMIN_PREPARATION_NEXT_EXEC', [
						'#DATE#' => $preparationAgent['NEXT_EXEC'],
					])) ?>
				</p>
			<?php endif; ?>
			<p>
				<button
					class="adm-btn"
					type="submit"
					name="annual_summary_preparation_action"
					value="start"
					<?= $preparationAgent ? 'disabled' : '' ?>
				>
					<?= htmlspecialcharsbx(Loc::getMessage('INTRANET_AS_ADMIN_PREPARATION_START')) ?>
				</button>
			</p>
			<?php if ($preparationAgent): ?>
				<p>
					<button class="adm-btn" type="submit" name="annual_summary_preparation_action" value="stop">
						<?= htmlspecialcharsbx(Loc::getMessage('INTRANET_AS_ADMIN_PREPARATION_STOP')) ?>
					</button>
				</p>
			<?php endif; ?>
		</form>
	</td>
</tr>
<?php
$tabControl->EndTab();
$tabControl->End();
?>
<script>
	BX.ready(() => {
		const form = document.getElementById('annual-summary-providers-form');
		form.querySelectorAll('button[data-provider-enabled]').forEach((button) => {
			button.addEventListener('click', () => {
				form.querySelectorAll('.js-annual-summary-provider-enabled').forEach((checkbox) => {
					checkbox.checked = button.dataset.providerEnabled === 'Y';
				});
			});
		});
	});
</script>
<?php
require $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/epilog_admin.php';
