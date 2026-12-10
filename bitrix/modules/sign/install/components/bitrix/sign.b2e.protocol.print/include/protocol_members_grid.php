<?php

use Bitrix\Main\Localization\Loc;
use Bitrix\Sign\Item\Protocol\ProtocolRow;
use Bitrix\Sign\Type\Member\Role;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

Loc::loadMessages(__DIR__ . '/protocol_view.php');

/**
 * The columns and the rows of the list of the members, built for the grid of the library: the chrome - the
 * header, the scroll of the columns, the settings of the reader - belongs to main.ui.grid, and this file only
 * says what stands in every cell. The same renderers serve the screen and the paper, so a member is described
 * here exactly as they are described there.
 *
 * @return callable(array): array{columns: array, rows: array, hasRequisitesOfToday: bool}
 */
return static function (array $view): callable {
	$escape = $view['escape'];
	$header = $view['header'];

	$cell = static function (callable $render): string {
		ob_start();
		$render();

		return trim((string)ob_get_clean());
	};

	/** @param array $rows rows of the protocol */
	return static function (array $rows) use ($view, $escape, $header, $cell): array {
		/**
		 * The widths are given so that a name and a date keep to one line at the width of the slider: a
		 * column of the grid the reader drags stays dragged, and these are only the widths it opens with.
		 */
		$columns = [
			[
				'id' => 'MEMBER',
				'width' => 260,
				'name' => (string)Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_COLUMN_MEMBER'),
				'default' => true,
				'sort' => false,
				'editable' => false,
			],
			[
				'id' => 'ROLE',
				// the role is one word, and the procuration of a representative stands under it in full
				'width' => 220,
				'name' => (string)Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_COLUMN_ROLE'),
				'default' => true,
				'sort' => false,
				'editable' => false,
			],
			[
				'id' => 'PROVIDER',
				'width' => 130,
				'name' => (string)Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_COLUMN_PROVIDER_SHORT'),
				'default' => true,
				'sort' => false,
				'editable' => false,
			],
			[
				'id' => 'SIGNATURE_KIND',
				'width' => 270,
				'name' => (string)Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_COLUMN_SIGNATURE_KIND'),
				'default' => true,
				'sort' => false,
				'editable' => false,
			],
			[
				'id' => 'ACTED_AT',
				'width' => 170,
				'name' => (string)Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_COLUMN_ACTED_AT'),
				/**
				 * Which zone the moments are read in is a question asked once, by whoever notices that a
				 * signature of the morning is shown at night. The grid keeps a question mark by the title
				 * of a column for exactly that, and an answer nobody asked for takes no room under the list.
				 */
				'hint' => (string)Loc::getMessage(
					'SIGN_B2E_PROTOCOL_PRINT_TIME_ZONE_NOTE',
					['#ZONE#' => $view['formatTimeZone']()],
				),
				'default' => true,
				'sort' => false,
				'editable' => false,
			],
			[
				'id' => 'STATUS',
				'width' => 120,
				'name' => (string)Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_COLUMN_STATUS'),
				'default' => true,
				'sort' => false,
				'editable' => false,
			],
		];

		$gridRows = [];
		/**
		 * A member who acted before the requisites were kept is described by the profile of today. The list
		 * says nothing about it row by row - a column of service notes is read instead of the members - but
		 * the sheet still owes the reader the fact, and it stands once under the table.
		 */
		$hasRequisitesOfToday = false;
		foreach ($rows as $row)
		{
			$rowStatus = (string)($row['rowStatus'] ?? '');
			$rowName = (string)($row['name'] ?? '');
			$acted = in_array($rowStatus, ['signed', 'approved', 'filled', 'refused'], true);
			// a stop takes no snapshot either, so the profile shown is the one of today
			$requisitesOfToday = $acted || $rowStatus === 'stopped';
			if ($requisitesOfToday && (string)($row['requisitesSource'] ?? '') === 'profile')
			{
				$hasRequisitesOfToday = true;
			}
			$avatarPath = $view['getAvatarPath']($row['avatarUrl'] ?? null);
			// the card of a member names the position only: the company is the same for everybody in the list
			$place = (string)($row['position'] ?? '');
			$providerCode = (string)($row['provider'] ?? '');
			$providerLabel = $view['getProviderLabel']($providerCode);
			// the screen names days the way a person would; the digit form stays on paper
			$certificateText = $view['getCertificateText'](
				$row['cert'] ?? null,
				(bool)($row['signatureDataAvailable'] ?? false),
				$rowStatus === 'signed',
				(string)($row['certState'] ?? ProtocolRow::CERT_STATE_NOT_EXPECTED),
				true,
			);
			$procurationText = ($row['role'] ?? null) === Role::ASSIGNEE ? $view['getProcurationText'](
				$row['procuration'] ?? null,
				(bool)($row['signatureDataAvailable'] ?? false),
				$rowStatus === 'signed',
				true,
			) : null;
			// the face, the name and the position - the card of a person carries nothing else
			$memberCell = $cell(static function () use ($view, $escape, $avatarPath, $rowName, $place): void {
				?>
				<span class="sign-protocol__member-cell">
					<?php $view['renderAvatar'](
						$avatarPath,
						$rowName,
						32,
						'sign-protocol__person-avatar',
						'sign-protocol-person-avatar',
					); ?>
					<span class="sign-protocol__member-cell-main">
						<span class="ui-text --xs --accent"><?= $escape($rowName === '' ? $view['emptyValue']() : $rowName) ?></span>
						<?php if ($place !== ''): ?>
							<span class="sign-protocol__cell-sub ui-text --2xs"><?= $escape($place) ?></span>
						<?php endif; ?>
					</span>
				</span>
				<?php
			});

			$roleCell = $cell(static function () use ($view, $escape, $row, $procurationText): void {
				?>
				<span class="sign-protocol__member-cell-main">
					<span><?= $escape($view['getRoleLabel']($row['role'] ?? null)) ?></span>
					<?php if ($procurationText !== null): ?>
						<span class="sign-protocol__cell-sub ui-text --2xs">
							<?= $escape(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_COLUMN_PROCURATION')) ?>:
							<?= $escape($procurationText) ?>
						</span>
					<?php endif; ?>
				</span>
				<?php
			});

			$providerCell = $cell(static function () use ($view, $escape, $header, $providerCode, $providerLabel): void {
				if ($providerLabel === '')
				{
					?><span class="sign-protocol__cell-sub"><?= $escape($view['emptyValue']()) ?></span><?php

					return;
				}
				$isGoskey = $view['isGoskeyProvider']($providerCode, $header);
				?>
				<span class="sign-protocol__provider-chip">
					<span
						class="sign-protocol__provider-dot<?= $isGoskey ? ' sign-protocol__provider-dot--goskey' : '' ?>"
						aria-hidden="true"
					>
						<?php $view['renderProviderGlyph']($isGoskey, $isGoskey ? 16 : 12); ?>
					</span>
					<?= $escape($providerLabel) ?>
				</span>
				<?php
			});

			$kindCell = $cell(static function () use ($view, $escape, $row, $certificateText): void {
				?>
				<span class="sign-protocol__member-cell-main">
					<span><?= $escape(($row['signatureKind'] ?? null) ?? $view['emptyValue']()) ?></span>
					<?php if ($certificateText !== null): ?>
						<span class="sign-protocol__cell-sub ui-text --2xs">
							<?= $escape(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_COLUMN_CERTIFICATE')) ?>:
							<?= $escape($certificateText) ?>
						</span>
					<?php endif; ?>
				</span>
				<?php
			});

			$actedAtCell = $cell(static function () use ($view, $escape, $row, $acted): void {
				if ($acted && (string)($row['actedAt'] ?? '') !== '')
				{
					echo $escape($view['formatDateHuman']($row['actedAt']));

					return;
				}
				?><span class="sign-protocol__cell-sub"><?= $escape($view['emptyValue']()) ?></span><?php
			});

			$statusCell = $cell(static function () use ($view, $rowStatus): void {
				$view['renderChip'](
					(string)$view['getStatusLabel']($rowStatus),
					$view['getStatusTint']($rowStatus),
					'--xs',
					'sign-protocol-members-status',
				);
			});

			$gridRows[] = [
				'id' => (int)($row['memberId'] ?? 0),
				'columns' => [
					'MEMBER' => $memberCell,
					'ROLE' => $roleCell,
					'PROVIDER' => $providerCell,
					'SIGNATURE_KIND' => $kindCell,
					'ACTED_AT' => $actedAtCell,
					'STATUS' => $statusCell,
				],
			];
		}

		return [
			'columns' => $columns,
			'rows' => $gridRows,
			'hasRequisitesOfToday' => $hasRequisitesOfToday,
		];
	};
};
