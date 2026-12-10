<?php

use Bitrix\Main\Context;
use Bitrix\Main\Grid\Panel\Actions;
use Bitrix\Main\Grid\Panel\Types;
use Bitrix\Main\Localization\Loc;
use Bitrix\Main\Type\DateTime;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

/** @var array $arParams */
/** @var array $arResult */
/** @var CMain $APPLICATION */

if (isset($arResult['ERROR_CODE']))
{
	ShowError(Loc::getMessage('SIGN_HAND_OUT_RESULT_ACCESS_DENIED'));

	return;
}

$operation = $arResult['OPERATION'] ?? [];
$items = $arResult['ITEMS'] ?? [];

$APPLICATION->SetTitle((string)Loc::getMessage('SIGN_HAND_OUT_RESULT_TITLE'));

\Bitrix\Main\UI\Extension::load('sign.v2.grid.b2e.hand-out-result');

$archiveUrl = (string)($operation['archiveUrl'] ?? '');
$isBulkDownloadAvailable = $archiveUrl !== '';

$formatDate = static function (?string $value): string {
	if ($value === null || $value === '')
	{
		return '';
	}

	try
	{
		$date = DateTime::createFromPhp(new \DateTimeImmutable($value))->toUserTime();
	}
	catch (\Throwable)
	{
		return '';
	}

	$culture = Context::getCurrent()?->getCulture();
	$format = ($culture?->getLongDateFormat() ?? 'j F Y') . ' ' . ($culture?->getShortTimeFormat() ?? 'H:i');

	return (string)FormatDate($format, $date->getTimestamp());
};

$statusMessages = [
	'waiting' => 'SIGN_HAND_OUT_RESULT_STATUS_WAITING',
	'issued' => 'SIGN_HAND_OUT_RESULT_STATUS_ISSUED',
	'skipped' => 'SIGN_HAND_OUT_RESULT_STATUS_SKIPPED',
	'failed' => 'SIGN_HAND_OUT_RESULT_STATUS_FAILED',
];
$failureMessages = [
	'incomplete_profile' => 'SIGN_HAND_OUT_RESULT_FAILURE_INCOMPLETE_PROFILE',
	'user_inactive' => 'SIGN_HAND_OUT_RESULT_FAILURE_USER_INACTIVE',
	'build_failed' => 'SIGN_HAND_OUT_RESULT_FAILURE_BUILD_FAILED',
	'expired' => 'SIGN_HAND_OUT_RESULT_FAILURE_EXPIRED',
];

$rows = [];
foreach ($items as $item)
{
	$itemId = (int)($item['itemId'] ?? 0);
	$employeeName = (string)($item['employeeName'] ?? '');
	$avatarUrl = (string)($item['avatarUrl'] ?? '');
	$status = (string)($item['result'] ?? '');
	$failureReason = (string)($item['failureReason'] ?? '');
	$fileUrl = (string)($item['fileUrl'] ?? '');

	$employee = $avatarUrl === ''
		? htmlspecialcharsbx($employeeName)
		: sprintf(
			'<img src="%s" width="32" height="32" alt=""> %s',
			htmlspecialcharsbx($avatarUrl),
			htmlspecialcharsbx($employeeName),
		)
	;
	$download = $fileUrl === ''
		? ''
		: sprintf(
			'<a href="%s" data-testid="sign-hand-out-result-download-item-%d">%s</a>',
			htmlspecialcharsbx($fileUrl),
			$itemId,
			htmlspecialcharsbx((string)Loc::getMessage('SIGN_HAND_OUT_RESULT_DOWNLOAD')),
		)
	;

	$row = [
		'id' => $itemId,
		'columns' => [
			'EMPLOYEE' => $employee,
			'RESULT' => Loc::getMessage($statusMessages[$status] ?? '') ?? '',
			'FAILURE_REASON' => Loc::getMessage($failureMessages[$failureReason] ?? '') ?? '',
			'DATE_ISSUED' => htmlspecialcharsbx($formatDate($item['dateIssued'] ?? null)),
			'DOWNLOAD' => $download,
		],
	];
	if ($isBulkDownloadAvailable)
	{
		$row['attrs'] = [
			'data-download-available' => $fileUrl === '' ? 'false' : 'true',
		];
		$row['editable'] = true;
	}

	$rows[] = $row;
}

$kitName = htmlspecialcharsbx((string)($operation['kitName'] ?? ''));
$dateIssued = $formatDate($operation['dateIssued'] ?? null);
$recipientCount = (int)($operation['recipientCount'] ?? 0);
$actionPanel = [];
$actionPanelRenderTo = null;
if ($isBulkDownloadAvailable)
{
	$actionPanelRenderTo = '.sign-hand-out-result__summary';
	$actionPanel = [
		'GROUPS' => [
			[
				'ITEMS' => [
					[
						'TYPE' => Types::BUTTON,
						'ID' => 'sign-hand-out-result-bulk-action-download',
						'TEXT' => Loc::getMessage('SIGN_HAND_OUT_RESULT_DOWNLOAD'),
						'ONCHANGE' => [
							[
								'ACTION' => Actions::CALLBACK,
								'DATA' => [
									['JS' => 'handOutResultGrid.downloadSelected();'],
								],
							],
						],
					],
				],
			],
		],
	];
}
?>
<div class="sign-hand-out-result">
	<div class="ui-alert ui-alert-default sign-hand-out-result__summary">
		<span class="ui-alert-message sign-hand-out-result__summary_content">
			<strong class="sign-hand-out-result__summary_title"><?= $kitName ?></strong>
			<span class="sign-hand-out-result__summary_details">
				<?= htmlspecialcharsbx((string)Loc::getMessage('SIGN_HAND_OUT_RESULT_SUMMARY', [
					'#DATE#' => $dateIssued,
					'#COUNT#' => $recipientCount,
				])) ?>
			</span>
		</span>
	</div>
	<?php
	$APPLICATION->IncludeComponent('bitrix:main.ui.grid', '', [
		'GRID_ID' => $arParams['GRID_ID'] ?? '',
		'COLUMNS' => $arParams['COLUMNS'] ?? [],
		'ROWS' => $rows,
		'NAV_OBJECT' => $arResult['PAGE_NAVIGATION'] ?? null,
		'TOTAL_ROWS_COUNT' => $arResult['TOTAL_COUNT'] ?? 0,
		'SHOW_ROW_CHECKBOXES' => $isBulkDownloadAvailable,
		'SHOW_TOTAL_COUNTER' => true,
		'ALLOW_COLUMNS_SORT' => false,
		'ALLOW_SORT' => false,
		'ALLOW_COLUMNS_RESIZE' => true,
		'AJAX_MODE' => 'Y',
		'AJAX_OPTION_HISTORY' => 'N',
		'AJAX_OPTION_JUMP' => 'N',
		'SHOW_NAVIGATION_PANEL' => true,
		'SHOW_PAGESIZE' => false,
		'SHOW_ACTION_PANEL' => false,
		'TOP_ACTION_PANEL_RENDER_TO' => $actionPanelRenderTo,
		'TOP_ACTION_PANEL_CLASS' => $isBulkDownloadAvailable ? 'sign-hand-out-result-bulk-action-panel' : null,
		'ACTION_PANEL' => $actionPanel,
	]);
	?>
</div>
<?php

if ($isBulkDownloadAvailable):
?>
<script>
	const handOutResultGrid = new BX.Sign.V2.Grid.B2e.HandOutResultGrid({
		gridId: '<?= CUtil::JSEscape($arParams['GRID_ID'] ?? '') ?>',
		operationId: <?= (int)($operation['id'] ?? $arParams['OPERATION_ID'] ?? 0) ?>,
		downloadDisabledHint: '<?= CUtil::JSEscape(
			Loc::getMessage('SIGN_HAND_OUT_RESULT_DOWNLOAD_DISABLED_HINT') ?? '',
		) ?>',
	});
	handOutResultGrid.subscribe();
</script>
<?php endif ?>
