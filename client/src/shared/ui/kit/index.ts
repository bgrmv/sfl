export * from './feature';
export * from './primitives';
export * from './steady-loading';
export * from './charts';
export * from './game-charts';
export * from './goal-feed';
export * from './icon';
export * from './more-menu';
export * from './table';
export * from './flip';
export * from './ribbon';
export * from './ribbon-mark';
export * from './saturday-picker';
export * from './position-choice';
export * from './position-select';
export * from './position-badge';
export * from './position-tile';
export * from './position-grid';
export * from './beach-pitch';
export * from './role-badge';
export * from './select';
export * from './filter-chips';
export * from './icon-select';
export * from './season-list';
export * from './date-input';
export * from './select-options';
export * from './rule-mark';
export * from './metric-tile';
export * from './mvp-medal';
export * from './shirt';
export * from './team-name';
export * from './metric-hint';
export * from './stat-chips';
export * from './system-switch';
export * from './layout';
export * from './keep-place';
export * from './info-tip';
export * from './name-tip';
export * from './top-layer';
export * from './person-directory';
export * from './person-name';
export * from './people-text';
export * from './picture-url';
export * from './fan-mark';
export * from './memorial-ribbon';

import { FeatureDirective, PageDirective, PageLinkPipe } from './feature';
import { KeepPlaceDirective } from './keep-place';
import { HeightVarDirective, ScrollEdgesDirective } from './layout';
import { InfoTipComponent } from './info-tip';
import { NameTipComponent } from './name-tip';
import { PersonNameComponent } from './person-name';
import { PeopleTextComponent } from './people-text';
import {
  AvatarComponent,
  BadgeComponent,
  ButtonDirective,
  CardComponent,
  FormDotsComponent,
  PageHeadComponent,
  SectionComponent,
  SegmentedComponent,
  SplitBarComponent,
  StateComponent,
  StatComponent,
} from './primitives';
import {
  BarsComponent,
  MonthComponent,
  PitchComponent,
  RadarComponent,
  ScoreboardComponent,
  SparklineComponent,
} from './charts';
import { PairedBarsComponent, ScoreStepsComponent } from './game-charts';
import { GoalFeedComponent, GoalLegendComponent } from './goal-feed';
import { IconComponent } from './icon';
import { MoreMenuComponent } from './more-menu';
import { FanMarkComponent } from './fan-mark';
import { MvpMedalComponent } from './mvp-medal';
import { ShirtComponent } from './shirt';
import { TeamNameComponent } from './team-name';
import { MemorialRibbonComponent } from './memorial-ribbon';
import { FlipDigitsComponent } from './flip';
import { SeasonRibbonComponent } from './ribbon';
import {
  RibbonIconComponent,
  RibbonLegendComponent,
  RibbonMarkComponent,
} from './ribbon-mark';
import { SaturdayPickerComponent } from './saturday-picker';
import { PositionSelectComponent } from './position-select';
import { PositionBadgeComponent } from './position-badge';
import { PositionTileComponent } from './position-tile';
import { RoleBadgeComponent } from './role-badge';
import { RuleMarkComponent, RuleNoteComponent } from './rule-mark';
import { MetricTileComponent } from './metric-tile';
import { MetricHintComponent } from './metric-hint';
import { StatChipsComponent } from './stat-chips';
import { SystemSwitchComponent } from './system-switch';
import { SelectComponent } from './select';
import { FilterChipsComponent } from './filter-chips';
import { IconSelectComponent } from './icon-select';
import { SeasonListComponent } from './season-list';
import { DateInputComponent } from './date-input';
import {
  FilterBarComponent,
  ReadyFiltersComponent,
  SortHeaderComponent,
  SortSelectComponent,
} from './table';

/** One import for every page: `imports: [...KIT]`. */
export const KIT = [
  FeatureDirective,
  PageDirective,
  PageLinkPipe,
  ScrollEdgesDirective,
  HeightVarDirective,
  KeepPlaceDirective,
  InfoTipComponent,
  PersonNameComponent,
  PeopleTextComponent,
  NameTipComponent,
  StatChipsComponent,
  SystemSwitchComponent,
  ButtonDirective,
  CardComponent,
  SectionComponent,
  BadgeComponent,
  AvatarComponent,
  FormDotsComponent,
  StatComponent,
  SegmentedComponent,
  PageHeadComponent,
  StateComponent,
  SplitBarComponent,
  SparklineComponent,
  BarsComponent,
  RadarComponent,
  PitchComponent,
  ScoreboardComponent,
  ScoreStepsComponent,
  PairedBarsComponent,
  GoalFeedComponent,
  GoalLegendComponent,
  MonthComponent,
  IconComponent,
  MoreMenuComponent,
  FanMarkComponent,
  MvpMedalComponent,
  ShirtComponent,
  TeamNameComponent,
  MemorialRibbonComponent,
  SortHeaderComponent,
  FilterBarComponent,
  ReadyFiltersComponent,
  SortSelectComponent,
  FlipDigitsComponent,
  SeasonRibbonComponent,
  RibbonIconComponent,
  RibbonMarkComponent,
  RibbonLegendComponent,
  SaturdayPickerComponent,
  PositionSelectComponent,
  PositionBadgeComponent,
  PositionTileComponent,
  RoleBadgeComponent,
  RuleMarkComponent,
  RuleNoteComponent,
  MetricTileComponent,
  MetricHintComponent,
  SelectComponent,
  FilterChipsComponent,
  IconSelectComponent,
  SeasonListComponent,
  DateInputComponent,
] as const;
