export { HmiProvider, useAlarms, useConnection, useHmi, useI18n, usePoint, usePointValues, useReadable, type HmiServices } from "./context.tsx";
export { reactMessages } from "./messages.ts";
export { reactMessagesPtBR } from "./messages.pt-BR.ts";
export { LanguagePicker } from "./widgets/LanguagePicker.tsx";

// shell
export { AppShell, Footer, Header, bannerAlarm, roleKey, type AppShellProps, type Crumb, type FooterProps, type HeaderProps, type NavItem } from "./shell/shell.tsx";
export { BottomNav, type BottomNavProps } from "./shell/BottomNav.tsx";
export { COMPACT_QUERY, useCompact } from "./shell/compact.ts";

// symbols
export * from "./symbols/types.ts";
export { AlarmShape, LockBadge, NoteBadge, TagBadge } from "./symbols/parts.tsx";
export { Breaker, Busbar, Disconnector, EarthingSwitch, Generator, Line, Load, Transformer2W, type LineProps, type TransformerProps } from "./symbols/electrical.tsx";
export { TURBINE_CODES, WindIndicator, WindTurbine, type TurbineState, type WindIndicatorProps } from "./symbols/wind.tsx";
export { BoundBreaker, BoundDisconnector, BoundEarthingSwitch, BoundWindTurbine, turbineStateOf } from "./symbols/bound.tsx";
export { SymbolSvg } from "./symbols/SymbolSvg.tsx";
export { useEnergization } from "./topology/useEnergization.ts";

export { PanZoom, type PanZoomProps } from "./panzoom/PanZoom.tsx";

// widgets
export { AlarmIndicator, AnalogBar, AnalogValue, StatusDot, alarmIndication, type AnalogBarProps, type AnalogValueProps, type Connectivity } from "./widgets/widgets.tsx";
export { TurbineTile, type TurbineTileProps } from "./widgets/TurbineTile.tsx";

// interlocks
export { InterlockPanel, type InterlockPanelProps } from "./interlock/InterlockPanel.tsx";
export { InterlockLadder, type InterlockLadderProps } from "./interlock/InterlockLadder.tsx";
export { useInterlock } from "./interlock/useInterlock.ts";
export { useInterlockStates } from "./interlock/useInterlockStates.ts";
export { layoutLadder, DEFAULT_METRICS, type Ladder, type LadderMetrics, type GateBox, type FrameBox, type Wire } from "./interlock/layout.ts";
export { describeCondition, currentValueText, OP_SYMBOL, type ConditionText } from "./interlock/labels.ts";

// alarms
export { FilterBar, type FilterBarProps } from "./alarms/FilterBar.tsx";
export { AlarmList, type AlarmListProps, type AreaFilter } from "./alarms/AlarmList.tsx";
export { AckForm, SHELVE_MINUTES, ShelveForm } from "./alarms/AlarmActions.tsx";
export { ShelvedAlarmList, type ShelvedAlarmListProps } from "./alarms/ShelvedAlarmList.tsx";
export { AlarmHistoryList, commandText, journalSubject, journalToCsv, type AlarmHistoryListProps } from "./alarms/AlarmHistoryList.tsx";

// faceplate and commands
export { Faceplate, type FaceplateProps, type FaceplateTab } from "./faceplate/Faceplate.tsx";
export { EquipmentNotes } from "./faceplate/EquipmentNotes.tsx";
export { useNoteCounts, type NoteCounts } from "./faceplate/useNoteCounts.ts";
export { CommandDialog, type CommandDialogProps } from "./faceplate/CommandDialog.tsx";
export { CommandButton, type CommandButtonProps } from "./faceplate/CommandButton.tsx";

// trends
export { Sparkline, TrendChart, niceTicks, useTrend, type SparklineProps, type TrendChartProps, type TrendSeries, type TrendState } from "./trend/trend.tsx";

// sign-in
export { AccessDenied, AuthGate, LoginScreen, SessionExpired, gateView, type GateView } from "./auth/AuthGate.tsx";
