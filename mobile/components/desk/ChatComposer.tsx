import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  type TextInputKeyPressEvent,
  type TextStyle,
  View,
} from 'react-native';
import { Menu } from 'react-native-paper';
import type { ChatMode } from '../../lib/api';
import { useTokens } from '../../theme/useTokens';
import { AppButton, AppText, Tooltip } from '../ui';

export const CHAT_MODE_LIST: Array<{
  id: ChatMode;
  label: string;
  description: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  placeholder: string;
  suggestions: string[];
}> = [
  {
    id: 'normal',
    label: 'Ask',
    description: 'Direct grounded answers with inline [n] citations',
    icon: 'chat-outline',
    placeholder: 'Ask anything from your Desk sources...',
    suggestions: [
      'Summarize the core concepts across my sources.',
      'List key definitions and formulas with page citations.',
      'What are the most likely exam questions from this chapter?',
    ],
  },
  {
    id: 'step_by_step',
    label: 'Step-by-Step',
    description: 'Guides math and derivations one step at a time',
    icon: 'stairs',
    placeholder: "Paste a problem or type 'next step'...",
    suggestions: [
      'Walk me through the main derivation one step at a time.',
      'Guide me step by step on solving a problem from these notes.',
    ],
  },
  {
    id: 'quiz_me',
    label: 'Quiz Me',
    description: 'Asks 1 focused question and grades your reply',
    icon: 'help-circle-outline',
    placeholder: 'Type your answer or ask for a question...',
    suggestions: [
      'Quiz me with 1 question from my sources.',
      'Test my understanding of key formulas.',
    ],
  },
  {
    id: 'feynman',
    label: 'Feynman',
    description: 'Checks your plain-English explanation against sources',
    icon: 'lightbulb-on-outline',
    placeholder: 'Explain a concept in your own words...',
    suggestions: ['Check my plain-English summary against the textbook.'],
  },
];

interface ChatComposerProps {
  value: string;
  onChangeText: (t: string) => void;
  mode: ChatMode;
  onChangeMode: (m: ChatMode) => void;
  isStreaming: boolean;
  recording: boolean;
  onSend: () => void;
  onStop: () => void;
  onMicPress: () => void;
  onAttachPress?: () => void;
  attaching?: boolean;
}

const WEB_INPUT_RESET =
  Platform.OS === 'web' ? ({ outlineStyle: 'none' } as unknown as TextStyle) : undefined;

export function ChatComposer({
  value,
  onChangeText,
  mode,
  onChangeMode,
  isStreaming,
  recording,
  onSend,
  onStop,
  onMicPress,
  onAttachPress,
  attaching = false,
}: ChatComposerProps) {
  const { tokens, radius, space, fonts, scaleType } = useTokens();
  const [modeMenuOpen, setModeMenuOpen] = useState(false);

  const activeMode = CHAT_MODE_LIST.find((m) => m.id === mode) ?? CHAT_MODE_LIST[0];
  const canSend = Boolean(value.trim()) && !isStreaming;
  const chatFont = scaleType('chatBody');

  function handleKeyPress(e: TextInputKeyPressEvent) {
    if (Platform.OS !== 'web') return;
    const native = e.nativeEvent as { key?: string; shiftKey?: boolean };
    if (native.key === 'Enter' && !native.shiftKey) {
      e.preventDefault?.();
      if (canSend) onSend();
    }
  }

  return (
    <View
      style={[
        styles.shell,
        {
          backgroundColor: tokens.surface2,
          borderColor: tokens.border,
          borderRadius: radius.xl,
          paddingHorizontal: space.md,
          paddingTop: space.sm,
          paddingBottom: space.sm,
          gap: space.xs,
        },
      ]}
    >
      <TextInput
        multiline
        placeholder={activeMode.placeholder}
        placeholderTextColor={tokens.textMuted}
        value={value}
        onChangeText={onChangeText}
        onKeyPress={handleKeyPress}
        testID="chat-input"
        accessibilityLabel="Chat message input"
        style={[
          styles.input,
          {
            color: tokens.text,
            fontSize: chatFont.fontSize,
            lineHeight: chatFont.lineHeight,
            fontFamily: fonts.regular,
            paddingHorizontal: space.xs,
          },
          WEB_INPUT_RESET,
        ]}
      />

      <View style={styles.toolbar}>
        <View style={[styles.leftTools, { gap: space.xs }]}>
          {onAttachPress ? (
            <Tooltip label="Attach PDF, image, or document">
              <AppButton
                variant="icon"
                icon="plus"
                loading={attaching}
                accessibilityLabel="Attach source file or photo"
                onPress={onAttachPress}
              />
            </Tooltip>
          ) : null}

          <Menu
            visible={modeMenuOpen}
            onDismiss={() => setModeMenuOpen(false)}
            contentStyle={{
              backgroundColor: tokens.surface,
              borderRadius: radius.md,
              borderWidth: 1,
              borderColor: tokens.border,
              minWidth: 300,
              maxWidth: 340,
              paddingVertical: space.xs,
            }}
            anchor={
              <Pressable
                onPress={() => setModeMenuOpen(true)}
                testID="chat-mode-pill"
                accessibilityRole="button"
                accessibilityLabel={`Study mode: ${activeMode.label}`}
                style={({ pressed }) => [
                  styles.modePill,
                  {
                    backgroundColor: tokens.primaryContainer,
                    borderColor: tokens.primary,
                    borderRadius: radius.pill,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <MaterialCommunityIcons name={activeMode.icon} size={16} color={tokens.primary} />
                <AppText variant="caption" weight="600" color={tokens.primary}>
                  {activeMode.label}
                </AppText>
                <MaterialCommunityIcons name="chevron-down" size={16} color={tokens.primary} />
              </Pressable>
            }
          >
            {CHAT_MODE_LIST.map((m) => {
              const selected = m.id === mode;
              return (
                <Pressable
                  key={m.id}
                  testID={`chat-mode-option-${m.id}`}
                  accessibilityRole="button"
                  accessibilityLabel={m.label}
                  onPress={() => {
                    setModeMenuOpen(false);
                    onChangeMode(m.id);
                  }}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'flex-start',
                    gap: space.sm,
                    paddingHorizontal: space.md,
                    paddingVertical: space.sm,
                    backgroundColor: selected ? tokens.primaryContainer : pressed ? tokens.surface2 : 'transparent',
                  })}
                >
                  <MaterialCommunityIcons
                    name={m.icon}
                    size={18}
                    color={selected ? tokens.primary : tokens.textMuted}
                    style={{ marginTop: 2 }}
                  />
                  <View style={{ flex: 1, gap: 2 }}>
                    <AppText variant="small" weight="600" color={selected ? tokens.primary : tokens.text}>
                      {m.label}
                    </AppText>
                    <AppText variant="caption" muted>
                      {m.description}
                    </AppText>
                  </View>
                </Pressable>
              );
            })}
          </Menu>
        </View>

        <View style={[styles.rightTools, { gap: space.xs }]}>
          <Tooltip label={recording ? 'Stop voice recording' : 'Voice input'}>
            <AppButton
              variant="icon"
              icon={recording ? 'stop-circle-outline' : 'microphone-outline'}
              danger={recording}
              accessibilityLabel={recording ? 'Stop recording' : 'Voice input'}
              onPress={onMicPress}
            />
          </Tooltip>

          {isStreaming ? (
            <Tooltip label="Stop generating">
              <Pressable
                onPress={onStop}
                testID="chat-stop-button"
                accessibilityRole="button"
                accessibilityLabel="Stop generating"
                style={({ pressed }) => [
                  styles.sendCircle,
                  {
                    backgroundColor: tokens.danger,
                    borderRadius: radius.pill,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <MaterialCommunityIcons name="stop" size={20} color={tokens.onPrimary} />
              </Pressable>
            </Tooltip>
          ) : (
            <Tooltip label="Send message">
              <Pressable
                onPress={onSend}
                disabled={!canSend}
                testID="chat-send-button"
                accessibilityRole="button"
                accessibilityLabel="Send message"
                style={({ pressed }) => [
                  styles.sendCircle,
                  {
                    backgroundColor: canSend ? tokens.primary : tokens.border,
                    borderRadius: radius.pill,
                    opacity: pressed && canSend ? 0.85 : 1,
                  },
                ]}
              >
                <MaterialCommunityIcons
                  name="arrow-up"
                  size={20}
                  color={canSend ? tokens.onPrimary : tokens.textMuted}
                />
              </Pressable>
            </Tooltip>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    borderWidth: 1,
  },
  input: {
    minHeight: 44,
    maxHeight: 156,
    paddingVertical: 6,
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  leftTools: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rightTools: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  modePill: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    gap: 6,
  },
  sendCircle: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
