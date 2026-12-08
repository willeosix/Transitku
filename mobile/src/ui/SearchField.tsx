import React from 'react';
import { StyleSheet, TextInput, TextInputProps, View } from 'react-native';
import { useI18n } from '../i18n';
import { useTheme } from '../theme/ThemeContext';
import { radius, spacing, TOUCH } from '../theme/tokens';
import { IconButton } from './IconButton';

interface SearchFieldProps extends Pick<TextInputProps, 'onFocus' | 'onSubmitEditing'> {
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
  /** Spoken name of the field; the placeholder disappears once the user types. */
  label: string;
}

/** One-line search box with a clear button once there is text. */
export function SearchField({ value, onChangeText, placeholder, label, ...rest }: SearchFieldProps) {
  const { c } = useTheme();
  const { t } = useI18n();
  return (
    <View style={[styles.box, { backgroundColor: c.surface, borderColor: c.border }]}>
      <TextInput
        {...rest}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={c.text2}
        accessibilityLabel={label}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        style={[styles.input, { color: c.text }]}
      />
      {value ? <IconButton icon="tutup" label={t('common.clearSearch')} onPress={() => onChangeText('')} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.sm, borderWidth: 1, minHeight: TOUCH },
  input: { flex: 1, fontSize: 16, paddingHorizontal: spacing.md, minHeight: TOUCH },
});
