// Types of the components of the picker itself. The shapes of the destination domain live beside them in
// `destination.d.ts`: those are the server's, these are the drawer's own.

// The disk the pick stands in. The root folder is kept because it is the only way to tell a disk that is
// gone from a folder that is gone: the server reports both as its folder.
type DestinationPickedDisk = {
	id: number;
	rootFolderId: number;
	avatar: DestinationDiskAvatar;
};

// What the chip of the disk is drawn with. The chip draws what it was given and asks nothing about the
// kind of the disk: which of the two sources a picture came from is the drawer's business.
type DestinationDiskAvatar = {
	// photo of the owner for a personal disk, picture of the server for a disk of a group, null for a disk
	// that has neither
	uri: string | null;
	// name of the disk, drawn as its letters whenever there is no picture
	name: string;
	// hexagon for the disk of a collab, circle for any other: the list of the disks draws it the same way
	shape: AvatarShape;
};

type DestinationSearchBarProps = {
	// the query the drawer holds, shown as the person typed it
	query: string;
	// reported on every keystroke: whether the typing has settled is the drawer's own question
	onChange: (query: string) => void;
	// the cross of the field; the query is taken away by the drawer and not by the field
	onClear: () => void;
};

type DestinationDiskDrawerProps = {
	objectId: number;
	operation: DestinationOperation;
	// marks the disk the path of the place drawer stands in; null until the disk of the object is resolved
	selectedStorageId: number | null;
	// the list as the drawer of the place remembered it from the previous opening; null until one arrived
	groups: Array<DestinationStorageGroup> | null;
	// hands the loaded list over to the drawer of the place, which outlives this one
	onLoad: (groups: Array<DestinationStorageGroup>) => void;
	onSelect: (storage: DestinationStorage) => void;
};

type DestinationDiskDrawerState = {
	groups: Array<DestinationStorageGroup>;
	loading: boolean;
	// the list could not be loaded, or it holds no disk to pick at all
	failed: boolean;
};

type DestinationCreateFolderDrawerProps = {
	objectId: number;
	operation: DestinationOperation;
	// the folder the new one is created in: the place the picker stands in and nothing else about it
	parentFolderId: number;
	// the created folder and the verdict it arrived with, both as the access layer handed them over
	onCreate: (folder: DestinationFolder, placeOutcome: DestinationOutcome) => void;
};

type DestinationCreateFolderDrawerState = {
	// goes to the server as it was typed; empty is the one thing the drawer judges on its own
	name: string;
	pending: boolean;
	// id of the wording the field shows under itself; null while the name has nothing against it
	errorId: string | null;
	// only a name the server refused locks the repeat: every other refusal is worth asking again
	nameRejected: boolean;
};

type DestinationNameConflictDrawerProps = {
	objectIsFolder: boolean;
	// both names are shown as they are: the drawer speaks about two objects of the same kind
	objectName: string;
	folderName: string;
	onKeepBoth: () => void;
};
