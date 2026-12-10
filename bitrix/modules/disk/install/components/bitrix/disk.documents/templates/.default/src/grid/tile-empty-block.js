import { Tag, Loc } from 'main.core';

export function generateTileEmptyBlock()
{
	if (BX.Disk.Documents.isBoardsPage === true)
	{
		return generateBoardsEmptyBlock();
	}

	return generateDocumentsEmptyBlock();
}

export function generateDocumentsEmptyBlock()
{
	return Tag.render`
		<div class="disk-folder-list-no-data-inner" data-testid="disk-documents-tile-empty-documents">
			<h2 class="disk-folder-list-no-data-inner-message">
				${Loc.getMessage('DISK_DOCUMENTS_GRID_TILE_EMPTY_DOCUMENTS_TITLE')}
			</h2>
		</div>`;
}

export function generateBoardsEmptyBlock()
{
	return Tag.render`
		<div class="disk-folder-list-no-data-inner disk-documents-tile-empty-block" data-testid="disk-documents-tile-empty-boards">
			<h2 class="disk-folder-list-no-data-inner-message">
				${Loc.getMessage('DISK_DOCUMENTS_GRID_TILE_EMPTY_BOARDS_TITLE')}
			</h2>
			<div class="disk-folder-list-no-data-inner-variable">
				<button type="button" class="disk-folder-list-no-data-inner-create-file" data-testid="disk-documents-tile-empty-create-board-btn" onclick="BX.Disk.Documents.Toolbar.createBoard('boards_page');">
					${Loc.getMessage('DISK_DOCUMENTS_GRID_TILE_EMPTY_BOARDS_CREATE')}</button>
			</div>
		</div>`;
}
