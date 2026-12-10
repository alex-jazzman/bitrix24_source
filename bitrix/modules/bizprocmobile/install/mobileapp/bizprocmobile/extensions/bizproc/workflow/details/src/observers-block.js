/**
 * @module bizproc/workflow/details/src/observers-block
 */
jn.define('bizproc/workflow/details/src/observers-block', (require, exports, module) => {
	const { PureComponent } = require('layout/pure-component');
	const { Avatar } = require('ui-system/blocks/avatar');
	const { Button, ButtonSize, ButtonDesign } = require('ui-system/form/buttons/button');
	const { Text4, Text5 } = require('ui-system/typography/text');
	const { Color, Indent } = require('tokens');

	const AVATAR_SIZE = 32;

	/**
	 * List of workflow observers without profile navigation. With the right to edit (`model.canEdit`) it adds
	 * "Add" after the rows and a removal at each row; both are disabled while an action is running.
	 *
	 * @class ObserversBlock
	 * @property {string} title
	 * @property {{
	 *     rows: Array<{ id: number, name: string, avatarUri: ?string, testId: string }>,
	 *     canEdit?: boolean,
	 * }} model
	 * @property {boolean} [busy]
	 * @property {string} [addText]
	 * @property {string} [removeText]
	 * @property {() => void} [onAdd]
	 * @property {(id: number) => void} [onRemove]
	 */
	class ObserversBlock extends PureComponent
	{
		get rows()
		{
			return Array.isArray(this.props.model?.rows) ? this.props.model.rows : [];
		}

		get canEdit()
		{
			return this.props.model?.canEdit === true;
		}

		get busy()
		{
			return this.props.busy === true;
		}

		render()
		{
			return View(
				{
					testId: 'workflow-observers-block',
					style: {
						marginTop: Indent.XL.toNumber(),
						paddingHorizontal: Indent.L.toNumber(),
					},
				},
				Text5({
					testId: 'workflow-observers-title',
					text: this.props.title,
					color: Color.base4,
					style: {
						marginBottom: Indent.M.toNumber(),
					},
				}),
				...this.rows.map((row) => this.renderRow(row)),
				this.canEdit && this.renderAddButton(),
			);
		}

		renderAddButton()
		{
			return View(
				{
					style: {
						flexDirection: 'row',
						paddingTop: Indent.XS.toNumber(),
					},
				},
				Button({
					testId: 'workflow-observers-add',
					text: this.props.addText,
					size: ButtonSize.S,
					design: ButtonDesign.PLAIN,
					disabled: this.busy,
					onClick: () => this.props.onAdd?.(),
				}),
			);
		}

		/**
		 * @param {number} id
		 */
		renderRemoveButton(id)
		{
			return Button({
				testId: `workflow-observers-remove-${id}`,
				text: this.props.removeText,
				size: ButtonSize.XS,
				design: ButtonDesign.PLAIN_NO_ACCENT,
				disabled: this.busy,
				onClick: () => this.props.onRemove?.(id),
			});
		}

		renderRow(row)
		{
			return View(
				{
					style: {
						flexDirection: 'row',
						alignItems: 'center',
						paddingBottom: Indent.S.toNumber(),
					},
				},
				Avatar({
					testId: row.testId,
					id: row.id,
					name: row.name,
					uri: row.avatarUri ?? undefined,
					withRedux: false,
					size: AVATAR_SIZE,
				}),
				Text4({
					text: row.name,
					color: Color.base1,
					style: {
						flex: 1,
						marginLeft: Indent.M.toNumber(),
					},
				}),
				this.canEdit && this.renderRemoveButton(row.id),
			);
		}
	}

	module.exports = {
		ObserversBlock: (props) => new ObserversBlock(props),
	};
});
