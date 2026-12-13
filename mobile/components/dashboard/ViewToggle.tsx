import type { ViewMode } from '../../stores/useAppStore';
import { SegmentedControl } from '../ui';

interface ViewToggleProps {
  value: ViewMode;
  onChange: (mode: ViewMode) => void;
}

export function ViewToggle({ value, onChange }: ViewToggleProps) {
  return (
    <SegmentedControl
      testID="dashboard-view-toggle"
      value={value}
      onChange={onChange}
      options={[
        { value: 'tile', label: 'Tiles', icon: 'view-grid-outline' },
        { value: 'list', label: 'List', icon: 'format-list-bulleted' },
      ]}
      style={{ minWidth: 186 }}
    />
  );
}
