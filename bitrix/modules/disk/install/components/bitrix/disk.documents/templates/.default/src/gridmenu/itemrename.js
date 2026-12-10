import {Text} from 'main.core';
import {Options as GridOptions} from '../options';
import Item from './item';
import Backend from "../backend";
import {keepFocusThroughMenuClose} from "../utils";

export default class ItemRename extends Item
{
	constructor(trackedObjectId, itemData)
	{
		super(trackedObjectId, itemData);

		if (!this.data['onclick'])
		{
			this.data['onclick'] = this.rename.bind(this);
		}
	}

	rename()
	{
		const grid = BX.Main.gridManager
			.getInstanceById(GridOptions.getGridId());

		const row = grid
			.getRows()
			.getById(this.trackedObjectId);
		row.edit();

		const editorContainer = BX.Grid.Utils.getByClass(
			row.getNode(), 'main-grid-editor-container', true);
		const input = editorContainer.querySelector('input');

		if (input)
		{
			const onBlur = function(event) {
				onBeforeSend(event);
			}.bind(this);

			const onBeforeSend = (event) => {
				event.stopPropagation();
				event.preventDefault();
				const fullName = input.value;
				Backend
					.renameAction(this.trackedObjectId, fullName)
					.then(({data: {object: {name}}}) => {
						if (fullName !== name)
						{
							row.getNode().querySelector('#disk_obj_' + this.trackedObjectId).innerHTML = Text.encode(name);
							row.editData['NAME'] = name;
						}
					});

				input.removeEventListener('blur', onBlur);
				row.getNode().querySelector('#disk_obj_' + this.trackedObjectId).innerHTML = Text.encode(fullName);
				row.editData['NAME'] = fullName;

				row.editCancel();
			};

			input.addEventListener('keydown', function(event) {
				if(event.key === 'Enter')
				{
					onBeforeSend(event);
				}
				else if(event.key === 'Escape')
				{
					input.removeEventListener('blur', onBlur);
					row.editCancel();
				}
			}.bind(this));
			input.addEventListener('blur', onBlur);
			keepFocusThroughMenuClose(() => {
				BX.focus(input);

				const extensionPosition = input.value.lastIndexOf('.');
				const selectionEnd = extensionPosition > 0 ? extensionPosition : input.value.length;
				input.setSelectionRange(0, selectionEnd);
			});
		}
	}

	static detect(itemData)
	{
		return itemData['id'] === 'rename';
	}
}
