import { Dom, Tag } from 'main.core';

import './tree-item.css';

export type TreeItemObject = {
	id: number | string,
	name: string,
	hasSubFolders: boolean,
	canAdd: boolean,
};

export type TreeItemState = {
	level: number,
	selected: boolean,
	tabbable: boolean,
};

const NAME_ID_PREFIX = 'bx-disk-tree-item-name-';

// One folder may stand in several trees on a page at once, so the identifier of its name cannot be
// built from the identifier of the folder alone.
let nameCounter = 0;

/**
 * Builds the node of the folder tree of the move and copy windows. The classes and the data
 * attributes are the ones the tree, the windows and the styles read, and the node carries no
 * handlers: the tree listens on its own container.
 */
export function renderTreeItem(object: TreeItemObject, state: TreeItemState): HTMLLIElement
{
	nameCounter++;
	const nameId = `${NAME_ID_PREFIX}${nameCounter}`;

	// The layout table stays as it was for the styles, while the roles take it out of the tree of
	// accessibility: the item is named by its own name only, not by the names of its children.
	const node: HTMLLIElement = Tag.render`
		<li class="bx-disk-folder-container bx-disk-parent bx-disk-close" role="treeitem">
			<div class="bx-disk-folder-container">
				<table role="presentation">
					<tr role="presentation">
						<td class="bx-disk-wf-arrow" role="presentation"></td>
						<td class="bx-disk-wf-folder-icon" role="presentation"><span aria-hidden="true"></span></td>
						<td class="bx-disk-wf-folder-name disk-unselectable" role="presentation"><span></span></td>
					</tr>
				</table>
			</div>
		</li>
	`;

	Dom.addClass(node, object.canAdd ? 'bx-disk-can-select' : 'bx-disk-only-view');

	node.dataset.objectId = String(object.id);
	node.dataset.hasSubFolders = object.hasSubFolders ? '1' : '';
	node.dataset.canAdd = object.canAdd ? '1' : '';

	Dom.attr(node, {
		'aria-level': String(state.level),
		'aria-labelledby': nameId,
		'aria-selected': state.selected ? 'true' : 'false',
		tabindex: state.tabbable ? '0' : '-1',
	});

	if (object.hasSubFolders)
	{
		Dom.attr(node, 'aria-expanded', 'false');
		const arrow = node.querySelector('.bx-disk-wf-arrow') as HTMLElement;
		Dom.append(Tag.render`<span aria-hidden="true"></span>`, arrow);
	}

	if (state.tabbable)
	{
		Dom.attr(node, 'data-autofocus', '');
	}

	// The name is user data, so it goes in as text.
	const name = node.querySelector('.bx-disk-wf-folder-name > span') as HTMLElement;
	name.id = nameId;
	name.textContent = object.name;

	return node;
}
