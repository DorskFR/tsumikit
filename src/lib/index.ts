// @dorsk/tsumikit — public API.
//
// Styles are NOT auto-imported (so consumers control bundling). Import once at
// your app root:
//   import '@dorsk/tsumikit/styles/app.css';
// then use the components below.

export type { AnchorAttributes } from './anchor';
export { announce } from './announce';
export { artworkGradient, artworkHue, initials } from './artwork';
export { autoresize } from './autoresize';
export { avatarHue, avatarInitial } from './avatar';
export { type Breakpoint, breakpoints, breakpointsPx, maxWidth, minWidth } from './breakpoints';
export { copyToClipboard } from './clipboard';
export { default as Artwork } from './components/atoms/Artwork.svelte';
export { default as Avatar } from './components/atoms/Avatar.svelte';
export { default as Badge } from './components/atoms/Badge.svelte';
export { default as Button } from './components/atoms/Button.svelte';
export { default as Card } from './components/atoms/Card.svelte';
export { default as Checkbox } from './components/atoms/Checkbox.svelte';
export { default as Divider } from './components/atoms/Divider.svelte';
export { default as Dot } from './components/atoms/Dot.svelte';
export { default as Gauge, type GaugeTone } from './components/atoms/Gauge.svelte';
export { default as Heading } from './components/atoms/Heading.svelte';
export type { IconName } from './components/atoms/Icon.svelte';
export { default as Icon } from './components/atoms/Icon.svelte';
export { default as Input } from './components/atoms/Input.svelte';
export { default as Kbd } from './components/atoms/Kbd.svelte';
export { default as Link } from './components/atoms/Link.svelte';
export { default as Progress } from './components/atoms/Progress.svelte';
export { default as Scrim } from './components/atoms/Scrim.svelte';
export {
	default as SegmentedProgress,
	type ProgressSegment,
} from './components/atoms/SegmentedProgress.svelte';
export type { SelectOption } from './components/atoms/Select.svelte';
export { default as Select } from './components/atoms/Select.svelte';
export { default as Skeleton } from './components/atoms/Skeleton.svelte';
export { default as Slider } from './components/atoms/Slider.svelte';
export type { SpinnerVariant } from './components/atoms/Spinner.svelte';
export { default as Spinner } from './components/atoms/Spinner.svelte';
export { default as Swatch } from './components/atoms/Swatch.svelte';
export { default as Switch } from './components/atoms/Switch.svelte';
// ---- atoms ----
export { default as Text } from './components/atoms/Text.svelte';
export type { TextareaSegment } from './components/atoms/Textarea.svelte';
export { default as Textarea } from './components/atoms/Textarea.svelte';
export { default as Thinking } from './components/atoms/Thinking.svelte';
export { default as TimeDisplay } from './components/atoms/TimeDisplay.svelte';
export { default as VoiceBead } from './components/atoms/VoiceBead.svelte';
// ---- layouts ----
export { default as AppShell } from './components/layouts/AppShell.svelte';
export { default as AutoGrid } from './components/layouts/AutoGrid.svelte';
export { default as Backdrop } from './components/layouts/Backdrop.svelte';
export { default as Cluster } from './components/layouts/Cluster.svelte';
export { default as Container } from './components/layouts/Container.svelte';
export { default as MasterDetail } from './components/layouts/MasterDetail.svelte';
export { default as NavBar, type NavBarItem } from './components/layouts/NavBar.svelte';
export { default as NavItem } from './components/layouts/NavItem.svelte';
export { default as NavSection } from './components/layouts/NavSection.svelte';
export { default as PageShell } from './components/layouts/PageShell.svelte';
export { default as ReadingSurface, type Paper } from './components/layouts/ReadingSurface.svelte';
export { default as ResizablePanel } from './components/layouts/ResizablePanel.svelte';
export {
	type ResizeHandleParams,
	resizeHandle,
} from './components/layouts/resizable-panel-frame.js';
export { default as Stack } from './components/layouts/Stack.svelte';
export { default as TabBar, type TabBarItem } from './components/layouts/TabBar.svelte';
export { default as Toolbar } from './components/layouts/Toolbar.svelte';
export {
	type AccordionHeaderContext,
	type AccordionItem,
	type AccordionVariant,
	default as Accordion,
} from './components/molecules/Accordion.svelte';
export {
	type Attachment,
	type AttachmentProgress,
	default as AttachmentList,
} from './components/molecules/AttachmentList.svelte';
export {
	type BreadcrumbItem,
	default as Breadcrumb,
} from './components/molecules/Breadcrumb.svelte';
export { default as ButtonGroup } from './components/molecules/ButtonGroup.svelte';
export { default as Callout } from './components/molecules/Callout.svelte';
export { default as CapBar } from './components/molecules/CapBar.svelte';
export { default as Carousel } from './components/molecules/Carousel.svelte';
export { default as ChatBubble } from './components/molecules/ChatBubble.svelte';
export { default as CodeBlock } from './components/molecules/CodeBlock.svelte';
export { default as Combobox } from './components/molecules/Combobox.svelte';
export { default as Composer } from './components/molecules/Composer.svelte';
export { default as ConfirmModal } from './components/molecules/ConfirmModal.svelte';
export { default as CopyButton } from './components/molecules/CopyButton.svelte';
export {
	applyTrigger,
	comboboxAction,
	findTrigger,
	nextComboboxIndex,
} from './components/molecules/combobox-keyboard.js';
export {
	type DisclosureChevron,
	type DisclosureHeaderContext,
	type DisclosureSize,
	default as Disclosure,
} from './components/molecules/Disclosure.svelte';
export { default as Drawer } from './components/molecules/Drawer.svelte';
export { default as Dropzone } from './components/molecules/Dropzone.svelte';
export { default as EmojiPicker } from './components/molecules/EmojiPicker.svelte';
export { default as EmptyState } from './components/molecules/EmptyState.svelte';
// ---- molecules ----
export { default as Field } from './components/molecules/Field.svelte';
export { default as Fieldset } from './components/molecules/Fieldset.svelte';
export { default as FileButton } from './components/molecules/FileButton.svelte';
export {
	default as FilterChips,
	type FilterChipOption,
} from './components/molecules/FilterChips.svelte';
export {
	default as FilterInput,
	type FilterInputContext,
} from './components/molecules/FilterInput.svelte';
export { default as FontScalePicker } from './components/molecules/FontScalePicker.svelte';
export {
	type DiffStats,
	default as GitRef,
	type PrState,
	type PullRequest,
} from './components/molecules/GitRef.svelte';
export {
	default as GlyphStack,
	type GlyphStackItem,
} from './components/molecules/GlyphStack.svelte';
export { default as IconButton } from './components/molecules/IconButton.svelte';
export { default as InputGroup } from './components/molecules/InputGroup.svelte';
export {
	default as KeyValue,
	type KeyValueRow,
	type KeyValueTone,
} from './components/molecules/KeyValue.svelte';
export { default as LoadMore } from './components/molecules/LoadMore.svelte';
export { default as LookPicker } from './components/molecules/LookPicker.svelte';
export { default as Menu, type MenuItem } from './components/molecules/Menu.svelte';
export { default as Meter } from './components/molecules/Meter.svelte';
export {
	default as Metric,
	// StatTile is an alias for Metric — same component, dashboard-friendly name.
	default as StatTile,
	type MetricSegment,
} from './components/molecules/Metric.svelte';
export { default as Modal } from './components/molecules/Modal.svelte';
export { default as MotionSettings } from './components/molecules/MotionSettings.svelte';
export {
	default as NotificationItem,
	type NotificationAction,
	type NotificationData,
	type NotificationIcon,
	type NotificationTone,
} from './components/molecules/NotificationItem.svelte';
export { default as OptionButton } from './components/molecules/OptionButton.svelte';
export { default as Pagination } from './components/molecules/Pagination.svelte';
export { default as Popover } from './components/molecules/Popover.svelte';
export { default as Prose } from './components/molecules/Prose.svelte';
export { default as PullToRefresh } from './components/molecules/PullToRefresh.svelte';
export {
	default as RadialMenu,
	type RadialArc,
} from './components/molecules/RadialMenu.svelte';
export {
	default as RadioGroup,
	type RadioOption,
} from './components/molecules/RadioGroup.svelte';
export {
	default as RichSelect,
	type RichSelectOptionContext,
} from './components/molecules/RichSelect.svelte';
export { default as SectionHeader } from './components/molecules/SectionHeader.svelte';
export { default as SeekSlider } from './components/molecules/SeekSlider.svelte';
export {
	default as SegmentedControl,
	type SegmentOption,
} from './components/molecules/SegmentedControl.svelte';
export { default as SelectButton } from './components/molecules/SelectButton.svelte';
export { default as SettingRow } from './components/molecules/SettingRow.svelte';
export {
	default as SortableList,
	SORTABLE_LIST_MESSAGES,
	type SortableListMessages,
	type SortableListMove,
	type SortableListRowContext,
} from './components/molecules/SortableList.svelte';
export { default as SoundSettings } from './components/molecules/SoundSettings.svelte';
export { default as SpeechBubble } from './components/molecules/SpeechBubble.svelte';
export { default as SplitButton } from './components/molecules/SplitButton.svelte';
export { default as StatusBar } from './components/molecules/StatusBar.svelte';
export { default as SwipeRow, type SwipeAction } from './components/molecules/SwipeRow.svelte';
export { default as Tabs, type TabItem } from './components/molecules/Tabs.svelte';
export { default as ThemePicker } from './components/molecules/ThemePicker.svelte';
export { default as Timestamp } from './components/molecules/Timestamp.svelte';
export { default as Toaster } from './components/molecules/Toaster.svelte';
export { default as Toggle } from './components/molecules/Toggle.svelte';
export {
	default as ToggleGroup,
	type ToggleGroupItem,
} from './components/molecules/ToggleGroup.svelte';
export { default as Tooltip } from './components/molecules/Tooltip.svelte';
export { default as Truncate } from './components/molecules/Truncate.svelte';
export { default as VolumeSlider } from './components/molecules/VolumeSlider.svelte';
export { default as WorkingDir } from './components/molecules/WorkingDir.svelte';
// ---- organisms ----
export { default as ActionBar } from './components/organisms/ActionBar.svelte';
export {
	ACTION_TIERS,
	type ActionPlan,
	checkActions,
	duplicateActions,
	type PageAction,
	planActions,
} from './components/organisms/action-plan';
export { default as ConversationFeed } from './components/organisms/ConversationFeed.svelte';
export { default as ConversationPanel } from './components/organisms/ConversationPanel.svelte';
export {
	type Column,
	default as DataTable,
	type RowAction,
	type RowTone,
} from './components/organisms/DataTable.svelte';
export { default as DetailHeader } from './components/organisms/DetailHeader.svelte';
export { default as FilterSearchBar } from './components/organisms/FilterSearchBar.svelte';
export { default as NotificationCenter } from './components/organisms/NotificationCenter.svelte';
export {
	dayLabel,
	type NotificationFilter,
	type NotificationHeaderAction,
} from './components/organisms/notification-center';
export { formatCount, hasCount } from './count';
export { EMOJI_GROUPS, type EmojiEntry, type EmojiGroup, searchEmoji } from './emoji';
export {
	FIELD_KEY,
	type FieldContext,
	getFieldContext,
	setFieldContext,
	warnUnlabelled,
} from './field-context';
export {
	DEFAULT_FX,
	FX,
	FX_FAMILIES,
	type FxFamily,
	type FxSettings,
	type FxVariant,
	fxAttr,
	fxDiff,
	fxPrepaint,
	isFxVariant,
	parseFx,
} from './fx';
export { DEFAULT_LABELS, type KitLabels, kitLabel, setLabels } from './labels.svelte';
export {
	escapeHtml,
	type Highlight,
	type RenderMarkdownOptions,
	renderMarkdown,
	renderTrustedMarkdown,
	stripAnsi,
} from './markdown';
export { type Media, media, mq } from './media.svelte';
export { describeMediaTime, formatMediaTime, isLiveDuration } from './media-time';
export {
	PENDING_DELAY_MS,
	PENDING_MIN_MS,
	type Pending,
	type PendingOptions,
	pending,
} from './pending.svelte';
export { trackPointer } from './pointer';
// ---- query core (headless: schema / parser / AST / suggest / compilers) ----
export * as filterQuery from './query';
export {
	type AndNode,
	activeToken,
	compilePredicate,
	defaultOperator,
	type ExprNode,
	type FieldDef,
	type FieldType,
	type FilterNode,
	filters,
	findField,
	freeText,
	type LeafNode,
	type NotNode,
	OPERATORS,
	type Operator,
	type OperatorId,
	type OrNode,
	operatorByCode,
	operatorById,
	operatorsFor,
	parse,
	type Query,
	type QueryNode,
	resolveValues,
	type Schema,
	type Suggestion,
	type SuggestKind,
	type SuggestState,
	serialize,
	serializeFilter,
	singleQuery,
	suggest,
	suggestSingle,
	type TextNode,
	toSql,
	type ValueContext,
	type ValueOption,
	type ValueProvider,
	walk,
} from './query';
export { type OptionSection, sectionOptions } from './select-options';
export type { ControlSize } from './size';
export { playSound, type SoundMuted, type SoundName } from './sound';
export { fontScale, SCALE_LEVELS, type ScaleLevel } from './stores/fontscale.svelte';
export { FX_PREPAINT, FX_PREPAINT_HASH, fx } from './stores/fx.svelte';
// ---- stores / actions ----
export { sound } from './stores/sound.svelte';
export type { PersistOptions } from './stores/storage';
export {
	type Mode,
	THEME_PREPAINT,
	THEME_PREPAINT_HASH,
	THEMES,
	theme,
} from './stores/theme.svelte';
export {
	type Toast,
	type ToastAction,
	type ToastOptions,
	type ToastPatch,
	type ToastStatusOptions,
	type ToastTone,
	type ToastToneInput,
	toasts,
	UNDO_FAIL_MESSAGE,
	type UndoOptions,
} from './stores/toast.svelte';
export {
	AUTO_THEME,
	chooseTheme,
	DEFAULT_LOOK,
	DEFAULT_THEME_PREFERENCE,
	LOOKS,
	type LookId,
	type LookStatus,
	parseLook,
	pickerValue,
	preferenceFrom,
	resolveTheme,
	type SlotOf,
	type ThemeChoice,
	type ThemePreference,
	type ThemeSlot,
	themePrepaint,
} from './theme-mode';
export {
	formatTimestamp,
	localTimeZone,
	relativeTime,
	type TimeInput,
	type TimestampMode,
} from './timestamp';
export { canonicalTone, type Tone } from './tone';
export { pathCandidates, type TruncateMode, type TruncateOptions, truncate } from './truncate';
export {
	type HTMLValue,
	type SanitizeOptions,
	TRUSTED_TYPES_POLICY,
	type TrustedHTML,
} from './trusted-html';
export { isModifiedClick, type UrlState, type UrlStateOptions, urlState } from './url-state.svelte';
export type { VoiceState } from './voice-bead';
export { normalizeWorkingDir, type WorkingDirOptions, workingDirCandidates } from './working-dir';
