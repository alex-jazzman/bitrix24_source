/**
 * @module im/messenger/controller/request-template-library/src/picker
 */
jn.define('im/messenger/controller/request-template-library/src/picker', (require, exports, module) => {
	const { Color, Indent } = require('tokens');
	const { ScrollView } = require('layout/ui/scroll-view');
	const { Text4, Text5 } = require('ui-system/typography/text');

	const { Loc } = require('im/messenger/loc');
	const {
		SCREEN_PADDING,
		AllScenariosTile,
		GroupLabel,
		ScenarioTile,
		SheetTitle,
	} = require('im/messenger/controller/request-template-library/src/common');

	const GAP = Indent.M.toNumber();

	/** Up to three records in the quick pick; the fourth tile is "All scenarios". */
	const QUICK_PICK_LIMIT = 3;

	/**
	 * @desc First go the records launched last, the free places are filled by the recommended ones.
	 *       Both lists come ready — the chat counts neither the launches nor the order.
	 * @param {?CatalogResponse} catalog
	 * @return {{records: ScenarioRecord[], isRecentShown: boolean}}
	 */
	const toQuickPickRecords = (catalog) => {
		const recent = (catalog?.sections?.recent ?? []).slice(0, QUICK_PICK_LIMIT);
		const picked = [...recent];

		(catalog?.sections?.recommended ?? []).forEach((id) => {
			if (picked.length < QUICK_PICK_LIMIT && !picked.includes(id))
			{
				picked.push(id);
			}
		});

		return {
			records: picked.map((id) => catalog?.items?.[id]).filter(Boolean),
			isRecentShown: recent.length > 0,
		};
	};

	/**
	 * @desc A row of the grid: two tiles in a line with a gap between them. An incomplete row is filled
	 *       by an empty cell — a tile does not stretch to the whole width.
	 * @param {Array<object>} cells
	 * @param {boolean} isLast
	 */
	const Row = (cells, isLast) => View(
		{
			style: {
				flexDirection: 'row',
				flexShrink: 0,
				paddingHorizontal: SCREEN_PADDING,
				marginBottom: isLast ? 0 : GAP,
			},
		},
		...cells.map((cell, index) => View(
			{ style: { flex: 1, marginLeft: index === 0 ? 0 : GAP } },
			cell,
		)),
		cells.length === 1 && View({ style: { flex: 1, marginLeft: GAP } }),
	);

	/**
	 * @desc The quick pick — the content of the collapsed sheet: the last records as tiles 2×2 on the
	 *       light gradient of BitrixGPT, the fourth tile is "All scenarios" with a counter.
	 * @param {{catalog: ?CatalogResponse, onRun: Function, onOpenAll: Function, onCreate?: Function}} props
	 */
	const ScenarioPicker = ({ catalog, onRun, onOpenAll, onCreate }) => {
		const { records, isRecentShown } = toQuickPickRecords(catalog);
		const title = Loc.getMessage('IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_TITLE');

		/* The library is empty as a whole — a rare case: the tiles are not drawn, but the way into the
		   catalog and the creation stay. */
		if (records.length === 0)
		{
			return View(
				{ testId: 'scenario-picker', style: { flex: 1 } },
				SheetTitle({ text: title, onCreate }),
				View(
					{
						testId: 'scenario-picker-empty',
						style: {
							paddingHorizontal: SCREEN_PADDING,
							paddingTop: Indent.M.toNumber(),
							paddingBottom: Indent.XL.toNumber(),
						},
					},
					Text4({
						text: Loc.getMessage('IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_EMPTY_PICKER_TITLE'),
						color: Color.base1,
						accent: true,
					}),
					Text5({
						text: Loc.getMessage('IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_EMPTY_PICKER_DESCRIPTION'),
						color: Color.base3,
						style: { marginTop: Indent.XS.toNumber() },
					}),
				),
			);
		}

		const cells = [
			...records.map((record, index) => ScenarioTile({
				record,
				index,
				onClick: () => onRun?.(record),
			})),
			AllScenariosTile({
				count: Object.keys(catalog?.items ?? {}).length,
				onClick: onOpenAll,
			}),
		];

		const rows = [];
		for (let i = 0; i < cells.length; i += 2)
		{
			rows.push(cells.slice(i, i + 2));
		}

		return View(
			{ testId: 'scenario-picker', style: { flex: 1 } },
			SheetTitle({ text: title, onCreate }),
			ScrollView(
				{
					style: { flex: 1 },
					bounces: false,
				},
				GroupLabel({
					text: isRecentShown
						? Loc.getMessage('IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_PICKER_RECENT')
						: Loc.getMessage('IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_SECTION_RECOMMENDED'),
				}),
				...rows.map((rowCells, index) => Row(rowCells, index === rows.length - 1)),
				// space below: the bottom tile must not run into the edge of the sheet
				View({ style: { height: Indent.XL3.toNumber(), flexShrink: 0 } }),
			),
		);
	};

	module.exports = { ScenarioPicker, toQuickPickRecords, QUICK_PICK_LIMIT };
});
