(function() {
	'use strict';

	BX.namespace('BX.Grid');

	/**
	 * Updates grid
	 * @param {BX.Main.grid} parent
	 * @constructor
	 */
	BX.Grid.Updater = function(parent)
	{
		this.parent = parent;
	};

	/**
	 * Gets parent object
	 * @return {?BX.Main.grid}
	 */
	BX.Grid.Updater.prototype.getParent = function()
	{
		return this.parent;
	};

	/**
	 * Updates head rows
	 * @param {?HTMLTableRowElement[]} rows
	 */
	BX.Grid.Updater.prototype.updateHeadRows = function(rows)
	{
		let headers;

		if (BX.type.isArray(rows) && rows.length > 0)
		{
			headers = this.getParent().getHeaders();
			headers.forEach((header) => {
				header = BX.cleanNode(header);
				rows.forEach((row) => {
					if (BX.type.isDomNode(row))
					{
						header.appendChild(BX.clone(row));
					}
				});
			});
		}
	};

	/**
	 * Appends head rows
	 * @param {?HTMLTableRowElement[]} rows
	 */
	BX.Grid.Updater.prototype.appendHeadRows = function(rows)
	{
		let headers;

		if (BX.type.isArray(rows) && rows.length > 0)
		{
			headers = this.getParent().getHeaders();

			headers.forEach((header) => {
				rows.forEach((row) => {
					if (BX.type.isDomNode(row))
					{
						header.appendChild(BX.clone(row));
					}
				});
			});
		}
	};

	/**
	 * Prepends head rows
	 * @param {?HTMLTableRowElement[]} rows
	 */
	BX.Grid.Updater.prototype.prependHeadRows = function(rows)
	{
		let headers;

		if (BX.type.isArray(rows) && rows.length > 0)
		{
			headers = this.getParent().getHeaders();

			headers.forEach((header) => {
				header = BX.cleanNode(header);
				rows.forEach((row) => {
					if (BX.type.isDomNode(row))
					{
						header.prepend(BX.clone(row));
					}
				});
			});
		}
	};

	/**
	 * Updates body row by row id
	 * @param {?string|number} id
	 * @param {HTMLTableRowElement} row
	 */
	BX.Grid.Updater.prototype.updateBodyRowById = function(id, row)
	{
		if ((BX.type.isNumber(id) || BX.type.isNotEmptyString(id)) && BX.type.isDomNode(row))
		{
			const currentRow = this.getParent().getRows().getById(id);

			if (currentRow)
			{
				const currentNode = currentRow.getNode();
				BX.insertAfter(row, currentNode);
				BX.remove(currentNode);
			}
		}
	};

	/**
	 * Updates all body rows.
	 * @param {?HTMLTableRowElement[]} rows
	 */
	BX.Grid.Updater.prototype.updateBodyRows = function(rows)
	{
		if (BX.type.isArray(rows))
		{
			const body = this.getParent().getBody();
			body.innerHTML = '';

			rows.forEach((current) => {
				Boolean(current) && body.appendChild(current);
			});
		}
	};

	/**
	 * Appends body rows.
	 * @param {?HTMLTableRowElement[]} rows
	 */
	BX.Grid.Updater.prototype.appendBodyRows = function(rows)
	{
		let body;

		if (BX.type.isArray(rows))
		{
			body = this.getParent().getBody();
			rows.forEach((current) => {
				if (BX.type.isDomNode(current))
				{
					body.appendChild(current);
				}
			});
		}
	};

	/**
	 * Prepends body rows
	 * @param {?HTMLTableRowElement[]} rows
	 */
	BX.Grid.Updater.prototype.prependBodyRows = function(rows)
	{
		let body;

		if (BX.type.isArray(rows))
		{
			body = this.getParent().getBody();
			rows.forEach((current) => {
				if (BX.type.isDomNode(current))
				{
					BX.prepend(body, current);
				}
			});
		}
	};

	/**
	 * Updates table footer rows.
	 * @param {?HTMLTableRowElement[]} rows
	 */
	BX.Grid.Updater.prototype.updateFootRows = function(rows)
	{
		let foot;

		if (BX.type.isArray(rows))
		{
			foot = BX.cleanNode(this.getParent().getFoot());
			rows.forEach((current) => {
				if (BX.type.isDomNode(current))
				{
					foot.appendChild(current);
				}
			});
		}
	};

	/**
	 * Updates total rows counter
	 * @param {?HTMLElement} counter
	 */
	BX.Grid.Updater.prototype.updateCounterTotal = function(counter)
	{
		let counterCell;

		if (BX.type.isDomNode(counter))
		{
			counterCell = BX.cleanNode(this.getParent().getCounterTotal());
			counterCell.appendChild(counter);
		}
	};

	/**
	 * Updates grid pagination
	 * @param {?HTMLElement} pagination
	 */
	BX.Grid.Updater.prototype.updatePagination = function(pagination)
	{
		const paginationCell = this.getParent().getPagination().getContainer();

		if (paginationCell)
		{
			paginationCell.innerHTML = '';

			if (BX.type.isDomNode(pagination))
			{
				paginationCell.appendChild(pagination);
			}
		}
	};

	/**
	 * Updates more button
	 * @param {?HTMLElement} button
	 */
	BX.Grid.Updater.prototype.updateMoreButton = function(button)
	{
		if (BX.type.isDomNode(button))
		{
			const buttonParent = BX.Grid.Utils.closestParent(this.getParent().getMoreButton().getNode());
			buttonParent.innerHTML = '';
			buttonParent.appendChild(button);
		}
	};

	/**
	 * Updates group actions panel
	 * @param {HTMLElement} panel
	 */
	BX.Grid.Updater.prototype.updateGroupActions = function(panel)
	{
		const GroupActions = this.parent.getActionsPanel();

		if (Boolean(GroupActions) && BX.type.isDomNode(panel))
		{
			const panelNode = GroupActions.getPanel();
			const panelChild = BX.firstChild(panel);

			// An outdated response carries an already emptied panel: keeping the live one
			// is better than leaving the grid without group actions until a page reload.
			if (BX.type.isDomNode(panelNode) && BX.type.isDomNode(panelChild))
			{
				panelNode.innerHTML = '';
				panelNode.appendChild(panelChild);
			}
		}
	};

	/**
	 * Updates the markup of the column settings window.
	 * @param {?HTMLElement} responseContainer container of the grid taken from the response
	 */
	BX.Grid.Updater.prototype.updateSettingsWindow = function(responseContainer)
	{
		if (!BX.type.isDomNode(responseContainer))
		{
			return;
		}

		const parent = this.getParent();
		const className = parent.settings.get('classSettingsWindow');
		const responseWindow = BX.Grid.Utils.getByClass(responseContainer, className, true);

		if (BX.type.isDomNode(responseWindow))
		{
			const currentWindow = BX.Grid.Utils.getByClass(parent.getContainer(), className, true);

			// Once the window has been opened, the popup owns the markup: it is moved out of
			// the grid into the popup container, so there is nothing left to replace inside
			// the grid. The fresh markup then goes to the window itself, which picks it up
			// when it is released.
			if (BX.type.isDomNode(currentWindow))
			{
				currentWindow.replaceWith(responseWindow);
			}
		}

		// A window drawn by ui.dialogs.checkbox-list has no markup of its own in the response:
		// it is built from the grid params, which a script of the same response refreshes.
		const settingsWindow = parent.getSettingsWindow();

		if (settingsWindow)
		{
			settingsWindow.refresh(responseWindow);
		}
	};

	/**
	 * Updates a grid container
	 * @param {?HTMLElement} container
	 */
	BX.Grid.Updater.prototype.updateContainer = function(container)
	{
		if (BX.Type.isDomNode(container))
		{
			this.getParent().getContainer().className = container.className;
		}
	};
})();
