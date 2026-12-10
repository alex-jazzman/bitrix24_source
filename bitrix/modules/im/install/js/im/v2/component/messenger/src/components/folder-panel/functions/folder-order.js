// The server takes the visible folders whole and refuses a set that does not match them, and a folder can
// be deleted or created on another device while the gesture lasts. So an order is put against the folders
// as they stand at the drop: what they have lost leaves it, what they have gained joins the tail.
export const orderFolderIds = (folderIds: number[], orderedIds: number[]): number[] => {
	const known = new Set(folderIds);
	const kept = orderedIds.filter((folderId: number) => known.has(folderId));
	const keptIds = new Set(kept);

	return [...kept, ...folderIds.filter((folderId: number) => !keptIds.has(folderId))];
};

export const isSameOrder = (ids: number[], otherIds: number[]): boolean => {
	return ids.length === otherIds.length
		&& ids.every((folderId: number, index: number) => folderId === otherIds[index]);
};
