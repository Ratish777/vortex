import { MaterialCommunityIcons } from '@expo/vector-icons';
import { type ReactNode, useState } from 'react';
import { Menu } from 'react-native-paper';
import { useTokens } from '../../theme/useTokens';

export interface AppMenuItem {
  label: string;
  icon?: keyof typeof MaterialCommunityIcons.glyphMap;
  danger?: boolean;
  testID?: string;
  onPress: () => void;
}

export interface AppMenuProps {
  renderAnchor: (openMenu: () => void) => ReactNode;
  items: AppMenuItem[];
}

export function AppMenu({ renderAnchor, items }: AppMenuProps) {
  const { tokens, radius } = useTokens();
  const [visible, setVisible] = useState(false);

  return (
    <Menu
      visible={visible}
      onDismiss={() => setVisible(false)}
      anchor={renderAnchor(() => setVisible(true))}
      contentStyle={{
        backgroundColor: tokens.surface,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: tokens.border,
      }}
    >
      {items.map((item) => (
        <Menu.Item
          key={item.label}
          title={item.label}
          testID={item.testID}
          accessibilityLabel={item.label}
          titleStyle={item.danger ? { color: tokens.danger } : { color: tokens.text }}
          leadingIcon={item.icon}
          onPress={() => {
            setVisible(false);
            item.onPress();
          }}
        />
      ))}
    </Menu>
  );
}
