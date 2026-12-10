;(function() {

'use strict';

BX.namespace('BX.TileGrid');

BX.TileGrid.DragDrop = function(options)
{
	this.gridTile = options;
	this.draggableContainer = null;
	this.droppableItem = null;
	this.draggableItems = [];
	this.isStopping = false;
	this.isCancelled = false;
	this.pendingPosition = null;
	this.positionFrame = null;
	this.onPositionFrameHandler = this.onPositionFrame.bind(this);
};

/**
 * The number of tiles cloned into the drag container: the stack shows no more than that.
 */
BX.TileGrid.DragDrop.CLONE_LIMIT = 3;

BX.TileGrid.DragDrop.prototype =
{
	registerItem: function(object)
	{
		object.onbxdragstart = BX.proxy(this.onDragStart, this);
		object.onbxdrag = BX.proxy(this.onDrag, this);
		object.onbxdragstop = BX.proxy(this.onDragStop, this);
		object.onbxdraghover = BX.proxy(this.onDragOver, this );
		object.onbxdraghout = BX.proxy(this.onDragOut, this );
		jsDD.registerObject(object);
	},

	registerDrop: function(object, skipRefresh)
	{
		jsDD.registerDest(object, 10, skipRefresh);
	},

	unregisterItem: function(object)
	{
		jsDD.unregisterObject(object);

		delete object.onbxdragstart;
		delete object.onbxdrag;
		delete object.onbxdragstop;
		delete object.onbxdraghover;
		delete object.onbxdraghout;
	},

	unregisterDrop: function(object)
	{
		jsDD.unregisterDest(object);
	},

	isDragActive: function()
	{
		return this.draggableContainer !== null && jsDD.bStarted && !this.isStopping;
	},

	/**
	 * Stops the current drag of this grid without moving anything. Returns false if there is none.
	 */
	cancelDrag: function()
	{
		if (!this.isDragActive())
		{
			return false;
		}

		this.isCancelled = true;
		jsDD.stopCurrentDrag();

		return true;
	},

	onDragStart: function()
	{
		this.setDraggableItems();
		this.setDraggableContainer();

		var div = BX.proxy_context;
		var item = this.gridTile.getItem(div.dataset.id);

		if(!item.selected)
		{
			this.gridTile.resetSelectAllItems();
			this.draggableItems = [];
			this.draggableItems.push(item);
		}

		var widthItem = this.draggableItems[0].layout.container.offsetWidth;
		var cloneCount = Math.min(BX.TileGrid.DragDrop.CLONE_LIMIT, this.draggableItems.length);

		for (var i = 0; i < cloneCount; i++)
		{
			this.draggableContainer.appendChild(
				this.prepareClone(this.draggableItems[i].layout.container, widthItem)
			);
		}

		for (var j = 0; j < this.draggableItems.length; j++)
		{
			this.toggleActiveClass(this.draggableItems[j].layout.container);
		}

		BX.onCustomEvent(this.gridTile, "TileGrid.Grid:onItemDragStart", [this]);

		this.setPosition(jsDD.x, jsDD.y);
		document.body.appendChild(this.draggableContainer);
	},

	/**
	 * A copy of a tile for the drag container, without ids and tab stops of the original.
	 */
	prepareClone: function(node, width)
	{
		var clone = node.cloneNode(true);
		var descendants = clone.querySelectorAll('[id],[tabindex]');

		clone.removeAttribute('id');
		clone.removeAttribute('tabindex');
		for (var i = 0; i < descendants.length; i++)
		{
			descendants[i].removeAttribute('id');
			descendants[i].removeAttribute('tabindex');
		}

		clone.style.width = width + 'px';

		return clone;
	},

	onDrag: function(x, y)
	{
		this.pendingPosition = {x: x, y: y};

		if (this.positionFrame === null)
		{
			this.positionFrame = requestAnimationFrame(this.onPositionFrameHandler);
		}
	},

	onPositionFrame: function()
	{
		this.positionFrame = null;

		if (!this.draggableContainer || !this.pendingPosition)
		{
			return;
		}

		this.setPosition(this.pendingPosition.x, this.pendingPosition.y);
	},

	cancelPositionFrame: function()
	{
		if (this.positionFrame !== null)
		{
			cancelAnimationFrame(this.positionFrame);
		}

		this.positionFrame = null;
		this.pendingPosition = null;
	},

	/**
	 * Puts the centre of the drag container at the page point (x, y).
	 */
	setPosition: function(x, y)
	{
		this.draggableContainer.style.setProperty('--ui-grid-tile-drag-x', x + 'px');
		this.draggableContainer.style.setProperty('--ui-grid-tile-drag-y', y + 'px');
	},

	onDragOver: function(destination)
	{
		this.handlerDroppableClass();

		var itemId = destination.dataset.id;
		this.droppableItem = this.gridTile.getItem(itemId);

		this.handlerDroppableClass();

		BX.onCustomEvent(this.gridTile, "TileGrid.Grid:onItemDragOver", [this]);
	},

	onDragOut: function(destination)
	{
		this.handlerDroppableClass();
		this.droppableItem = null;

		BX.onCustomEvent(this.gridTile, "TileGrid.Grid:onItemDragOut", [this]);
	},

	handlerDroppableClass: function()
	{
		if(!this.droppableItem)
			return;

		BX.toggleClass(this.droppableItem.layout.container, 'ui-grid-tile-item-droppable');
	},

	onDragStop: function()
	{
		this.isStopping = true;

		try
		{
			this.gridTile.resetSelectAllItems();
			if (!this.isCancelled)
			{
				this.moveDraggableItems();
			}
			this.handlerDroppableClass();

			for (var i = 0; i < this.draggableItems.length; i++)
			{
				this.toggleActiveClass(this.draggableItems[i].layout.container)
			}

			this.cancelPositionFrame();
			this.draggableContainer.parentNode.removeChild(this.draggableContainer);
			this.draggableItems = [];
			this.droppableItem = null;
			this.draggableContainer = null;

			BX.onCustomEvent(this.gridTile, "TileGrid.Grid:onItemDragStop", [this]);
		}
		finally
		{
			this.isStopping = false;
			this.isCancelled = false;
		}
	},

	moveDraggableItems: function()
	{
		for (var z = 0; z < this.draggableItems.length; z++)
		{
			if(this.draggableItems[z] === this.droppableItem)
				return
		}

		if(!this.droppableItem)
			return;

		if(this.droppableItem.isDroppable)
		{
			this.droppableItem.animateNode();

			for (var i = 0; i < this.draggableItems.length; i++)
			{
				this.gridTile.moveItem(this.draggableItems[i], this.droppableItem);
			}
		}
	},

	setDraggableItems: function()
	{
		for (var i = 0; i < this.gridTile.items.length; i++)
		{
			this.gridTile.items[i].selected ? this.draggableItems.push(this.gridTile.items[i]) : null
		}
	},

	setDraggableContainer: function()
	{
		this.draggableContainer = BX.create('div', {
			attrs: {
				className: this.draggableItems.length <= 1 ?
					'ui-grid-tile-item-draggable-single' :
					'ui-grid-tile-item-draggable',
				'aria-hidden': 'true'
			},
			style: {
				width: this.draggableItems.length > 1 ? this.draggableItems[0].layout.container.offsetWidth + 'px' : null,
				height: this.draggableItems.length > 1 ? this.draggableItems[0].layout.container.offsetHeight + 'px' : null
			}
		});

		// BX.create drops attributes with an empty value.
		this.draggableContainer.setAttribute('inert', '');
	},

	toggleActiveClass: function(itemBlock)
	{
		itemBlock.classList.contains('ui-grid-tile-item-active') ?
			itemBlock.classList.remove('ui-grid-tile-item-active') :
			itemBlock.classList.add('ui-grid-tile-item-active')
	}
}
})();