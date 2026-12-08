import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, TextInputProps, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CorridorRow, DividerRow } from '../../src/components/Rows';
import { PASSWORD_MIN_LENGTH } from '../../src/config/constants';
import { useAuth } from '../../src/context/AuthContext';
import { useLiveData } from '../../src/context/LiveDataContext';
import { Language, useI18n } from '../../src/i18n';
import { Icon } from '../../src/icons/Icon';
import { classifyApiError, SignUpProblem, signUpProblems } from '../../src/logic/errors';
import { initialOf } from '../../src/logic/format';
import { reportReturn } from '../../src/state/reportFlow';
import { ThemePreference, useTheme } from '../../src/theme/ThemeContext';
import { radius, spacing, TOUCH } from '../../src/theme/tokens';
import { Button } from '../../src/ui/Button';
import { IconButton } from '../../src/ui/IconButton';
import { plateLabel } from '../../src/ui/Plate';
import { Sheet } from '../../src/ui/Sheet';
import { Skeleton } from '../../src/ui/Skeleton';
import { Snackbar } from '../../src/ui/Snackbar';
import { StateCard } from '../../src/ui/StateCard';
import { T } from '../../src/ui/T';

type Mode = 'login' | 'register';
type FieldErrors = Partial<Record<'name' | 'email' | 'password' | 'passwordConfirm', string>>;

/** The public demo account from README.md section 3; the button only fills the form. */
const DEMO_EMAIL = 'demo@transitku.id';
const DEMO_PASSWORD = 'transitku123';
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Opens the report form on top of the Laporan tab, so closing or sending it lands there. */
function openReportFormFromReports(router: ReturnType<typeof useRouter>) {
  router.navigate('/reports');
  router.push('/report/new');
}

export default function AccountScreen() {
  const insets = useSafeAreaInsets();
  const { c } = useTheme();
  const { t } = useI18n();
  const { user, isHydrating } = useAuth();
  const [langOpen, setLangOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [snack, setSnack] = useState<{ message: string; undo?: () => void } | null>(null);
  const hideSnack = useCallback(() => setSnack(null), []);

  return (
    <View style={[styles.screen, { backgroundColor: c.background, paddingTop: insets.top }]}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {isHydrating ? <SessionSkeleton /> : user ? <Profile onSnack={setSnack} /> : <AuthForm />}
          <Settings onLanguage={() => setLangOpen(true)} onTheme={() => setThemeOpen(true)} />
          {user && !isHydrating ? <SignOut /> : null}
        </ScrollView>
      </KeyboardAvoidingView>
      <LanguageSheet visible={langOpen} onClose={() => setLangOpen(false)} />
      <ThemeSheet visible={themeOpen} onClose={() => setThemeOpen(false)} />
      <Snackbar
        message={snack?.message ?? null}
        onHide={hideSnack}
        action={snack?.undo ? { label: t('common.undo'), onPress: snack.undo } : undefined}
      />
    </View>
  );
}

function AuthForm() {
  const router = useRouter();
  const { c } = useTheme();
  const { t } = useI18n();
  const { signIn, signUp } = useAuth();
  const live = useLiveData();
  const [mode, setMode] = useState<Mode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // No connection: the last shared request failed without any response.
  const offline = live.errorKind === 'offline';

  const switchMode = (next: Mode) => {
    setMode(next);
    setErrors({});
    setFormError(null);
  };

  const afterSignIn = () => {
    if (reportReturn.consume()) openReportFormFromReports(router);
  };

  const signUpText = (problem: SignUpProblem): string => {
    switch (problem) {
      case 'emailTaken':
        return t('account.error.emailTaken');
      case 'email':
        return t('account.error.email');
      case 'passwordShort':
        return t('account.error.passwordShort', { n: PASSWORD_MIN_LENGTH });
      case 'passwordMismatch':
        return t('account.error.passwordMismatch');
      case 'required':
        return t('account.error.required');
      default:
        return t('account.error.invalid');
    }
  };

  const submit = async () => {
    const found: FieldErrors = {};
    if (mode === 'register' && !name.trim()) found.name = t('account.error.required');
    if (!email.trim()) found.email = t('account.error.required');
    else if (!EMAIL_PATTERN.test(email.trim())) found.email = t('account.error.email');
    if (!password) found.password = t('account.error.required');
    else if (mode === 'register' && password.length < PASSWORD_MIN_LENGTH)
      found.password = t('account.error.passwordShort', { n: PASSWORD_MIN_LENGTH });
    if (mode === 'register' && password !== passwordConfirm) found.passwordConfirm = t('account.error.passwordMismatch');
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length > 0) return;

    setSubmitting(true);
    try {
      if (mode === 'login') await signIn({ identity: email.trim(), password });
      else await signUp({ name: name.trim(), email: email.trim(), password, passwordConfirm });
      afterSignIn();
    } catch (error) {
      const kind = classifyApiError(error);
      if (kind === 'offline') setFormError(t('error.offline'));
      else if (kind === 'server') setFormError(t('error.server'));
      else if (mode === 'login') {
        setFormError(t('account.error.wrong'));
        setErrors({ password: ' ' });
      } else {
        // PocketBase words its field errors in English; show the app's own text per field.
        const problems = signUpProblems(error);
        const fieldErrors: FieldErrors = {};
        for (const [field, problem] of Object.entries(problems) as [keyof FieldErrors, SignUpProblem][]) {
          fieldErrors[field] = signUpText(problem);
        }
        setErrors(fieldErrors);
        setFormError(t(Object.keys(fieldErrors).length > 0 ? 'account.error.registerFields' : 'account.error.registerFailed'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={styles.section}>
      {offline ? (
        <View style={[styles.offline, { backgroundColor: c.surface, borderColor: c.border }]} accessibilityRole="alert">
          <Icon name="state-offline" size={24} />
          <T variant="secondary" style={styles.flex}>{t('account.offline')}</T>
        </View>
      ) : null}
      <View style={styles.intro}>
        <T variant="display" accessibilityRole="header">{mode === 'login' ? t('account.title') : t('account.register.title')}</T>
        <T variant="secondary" color="text2" style={styles.lh}>{mode === 'login' ? t('account.intro') : t('account.register.intro')}</T>
      </View>

      {mode === 'register' ? (
        <Field label={t('account.name')} value={name} onChangeText={setName} error={errors.name} autoComplete="name" textContentType="name" />
      ) : null}
      <Field
        label={t('account.email')}
        value={email}
        onChangeText={setEmail}
        error={errors.email}
        placeholder={t('account.emailPlaceholder')}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        textContentType="emailAddress"
      />
      <PasswordField
        label={t('account.password')}
        value={password}
        onChangeText={setPassword}
        error={errors.password}
        helper={mode === 'register' ? t('account.passwordHelper', { n: PASSWORD_MIN_LENGTH }) : undefined}
        message={mode === 'login' ? formError ?? undefined : undefined}
      />
      {mode === 'register' ? (
        <PasswordField label={t('account.passwordRepeat')} value={passwordConfirm} onChangeText={setPasswordConfirm} error={errors.passwordConfirm} />
      ) : null}
      {mode === 'register' && formError ? <T variant="secondary" color="error">{formError}</T> : null}

      <Button
        label={mode === 'login' ? t('account.signIn') : t('account.signUp')}
        onPress={submit}
        disabled={submitting || offline}
        fill
      />
      <View style={styles.switchRow}>
        <T variant="secondary" color="text2">{mode === 'login' ? t('account.noAccount') : t('account.haveAccount')}</T>
        <Button
          kind="text"
          label={mode === 'login' ? t('account.signUpLink') : t('account.signInLink')}
          onPress={() => switchMode(mode === 'login' ? 'register' : 'login')}
        />
      </View>
      {mode === 'login' ? (
        <Button
          kind="secondary"
          label={t('account.fillDemo')}
          fill
          onPress={() => {
            setEmail(DEMO_EMAIL);
            setPassword(DEMO_PASSWORD);
            setErrors({});
            setFormError(null);
          }}
        />
      ) : null}
    </View>
  );
}

interface FieldProps extends TextInputProps {
  label: string;
  error?: string;
  helper?: string;
  message?: string;
  trailing?: React.ReactNode;
}

function Field({ label, error, helper, message, trailing, style, ...input }: FieldProps) {
  const { c } = useTheme();
  const hasError = Boolean(error);
  return (
    <View style={styles.field}>
      <T variant="secondary">{label}</T>
      <View style={[styles.inputBox, { backgroundColor: c.surface, borderColor: hasError ? c.error : c.border, borderWidth: hasError ? 2 : 1 }]}>
        <TextInput
          {...input}
          accessibilityLabel={label}
          placeholderTextColor={c.text2}
          style={[styles.input, { color: c.text }, style]}
        />
        {trailing}
      </View>
      {helper && !error?.trim() ? <T variant="secondary" color="text2">{helper}</T> : null}
      {error?.trim() ? <T variant="secondary" color="error">{error}</T> : null}
      {message ? <T variant="secondary" color="error">{message}</T> : null}
    </View>
  );
}

function PasswordField(props: Omit<FieldProps, 'secureTextEntry' | 'trailing'>) {
  const { t } = useI18n();
  const [visible, setVisible] = useState(false);
  return (
    <Field
      {...props}
      secureTextEntry={!visible}
      autoCapitalize="none"
      autoComplete="password"
      textContentType="password"
      trailing={
        <IconButton
          icon={visible ? 'sembunyi' : 'lihat'}
          label={visible ? t('account.hidePassword') : t('account.showPassword')}
          onPress={() => setVisible((v) => !v)}
        />
      }
    />
  );
}

function Profile({ onSnack }: { onSnack: (s: { message: string; undo?: () => void }) => void }) {
  const router = useRouter();
  const { c } = useTheme();
  const { t } = useI18n();
  const { user, favoriteCorridors, setFavoriteCorridors } = useAuth();
  const { corridors } = useLiveData();
  const favorites = corridors.filter((k) => favoriteCorridors.includes(k.id));

  // Coming back from a sign-in requested by the report form.
  useFocusEffect(
    useCallback(() => {
      if (reportReturn.consume()) openReportFormFromReports(router);
    }, [router])
  );

  const remove = (id: string) => {
    const before = favoriteCorridors;
    const corridor = corridors.find((k) => k.id === id);
    setFavoriteCorridors(before.filter((x) => x !== id));
    onSnack({
      message: t('account.favoriteRemoved', { plate: plateLabel(corridor) }),
      undo: () => setFavoriteCorridors(before),
    });
  };

  if (!user) return null;
  return (
    <View style={styles.section}>
      <View style={styles.profileHead}>
        <View style={[styles.avatar, { backgroundColor: c.primarySoft }]} accessibilityElementsHidden>
          <T variant="title" style={{ color: c.primaryText }}>{initialOf(user.name || user.email)}</T>
        </View>
        <View style={styles.flex}>
          <T variant="title" accessibilityRole="header">{user.name || user.email}</T>
          <T variant="secondary" color="text2">{user.email}</T>
        </View>
      </View>

      <View>
        <View style={styles.sectionHead}>
          <T variant="bodyStrong" accessibilityRole="header">{t('account.favorites')}</T>
          {favorites.length > 0 ? (
            <T variant="secondary" color="text2" tabular>{t('account.favoriteCount', { n: favorites.length })}</T>
          ) : null}
        </View>
        {favorites.length === 0 ? (
          <StateCard
            bare
            illustration="ilustrasi-favorit-kosong"
            title={t('account.favoritesEmpty.title')}
            body={t('account.favoritesEmpty.body')}
            action={{ label: t('common.openMap'), onPress: () => router.navigate('/map'), kind: 'secondary' }}
          />
        ) : (
          <>
            {favorites.map((k, i) => (
              <CorridorRow
                key={k.id}
                corridor={k}
                last={i === favorites.length - 1}
                favorite
                onToggleFavorite={() => remove(k.id)}
                onPress={() => router.push({ pathname: '/corridor/[id]', params: { id: k.id } })}
              />
            ))}
            <Button kind="text" label={t('account.addFromMap')} onPress={() => router.navigate('/map')} />
          </>
        )}
      </View>
    </View>
  );
}

function Settings({ onLanguage, onTheme }: { onLanguage: () => void; onTheme: () => void }) {
  const { t, lang } = useI18n();
  const { preference } = useTheme();
  return (
    <View style={styles.sectionTight}>
      <T variant="bodyStrong" accessibilityRole="header">{t('account.settings')}</T>
      <DividerRow onPress={onLanguage} accessibilityLabel={`${t('account.language')}, ${t(`language.current.${lang}`)}`}>
        <View style={styles.flex}>
          <T variant="body">{t('account.language')}</T>
          <T variant="secondary" color="text2">{t(`language.current.${lang}`)}</T>
        </View>
        <Icon name="buka" size={24} />
      </DividerRow>
      <DividerRow last onPress={onTheme} accessibilityLabel={`${t('account.theme')}, ${t(`theme.${preference}`)}`}>
        <View style={styles.flex}>
          <T variant="body">{t('account.theme')}</T>
          <T variant="secondary" color="text2">{t(`theme.${preference}`)}</T>
        </View>
        <Icon name="buka" size={24} />
      </DividerRow>
    </View>
  );
}

function SignOut() {
  const { t } = useI18n();
  const { signOut } = useAuth();
  return <Button kind="danger" label={t('account.signOut')} onPress={signOut} fill />;
}

function LanguageSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { t, lang, setLanguage } = useI18n();
  const options: Language[] = ['id', 'en'];
  return (
    <Sheet visible={visible} onClose={onClose} title={t('account.languageSheet.title')} subtitle={t('account.languageSheet.body')}>
      <View accessibilityRole="radiogroup">
        {options.map((option, i) => (
          <Pressable
            key={option}
            accessibilityRole="radio"
            accessibilityState={{ checked: lang === option }}
            onPress={() => {
              setLanguage(option);
              onClose();
            }}
            style={styles.langRow}
          >
            <DividerRow last={i === options.length - 1}>
              <T variant="body" style={[styles.flex, lang === option && styles.bold]}>{t(`language.${option}`)}</T>
              <Icon name={lang === option ? 'radio-aktif' : 'radio'} size={24} />
            </DividerRow>
          </Pressable>
        ))}
      </View>
    </Sheet>
  );
}

function ThemeSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { t } = useI18n();
  const { preference, setPreference } = useTheme();
  const options: ThemePreference[] = ['system', 'light', 'dark'];
  return (
    <Sheet visible={visible} onClose={onClose} title={t('account.themeSheet.title')} subtitle={t('account.languageSheet.body')}>
      <View accessibilityRole="radiogroup">
        {options.map((option, i) => (
          <Pressable
            key={option}
            accessibilityRole="radio"
            accessibilityState={{ checked: preference === option }}
            onPress={() => {
              setPreference(option);
              onClose();
            }}
            style={styles.langRow}
          >
            <DividerRow last={i === options.length - 1}>
              <T variant="body" style={[styles.flex, preference === option && styles.bold]}>{t(`theme.${option}`)}</T>
              <Icon name={preference === option ? 'radio-aktif' : 'radio'} size={24} />
            </DividerRow>
          </Pressable>
        ))}
      </View>
    </Sheet>
  );
}

function SessionSkeleton() {
  return (
    <View style={styles.section}>
      <View style={styles.profileHead}>
        <Skeleton width={56} height={56} radius={28} />
        <View style={[styles.flex, styles.gap8]}>
          <Skeleton width={140} height={20} />
          <Skeleton width={120} height={12} />
        </View>
      </View>
      <Skeleton width={120} height={16} />
      {[200, 160].map((w, i) => (
        <DividerRow key={w} last={i === 1}>
          <Skeleton width={44} height={44} radius={radius.md} />
          <Skeleton width={w} height={16} />
        </DividerRow>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  gap8: { gap: spacing.sm },
  content: { padding: spacing.lg, gap: spacing.xl, paddingBottom: spacing.xxl },
  section: { gap: spacing.lg },
  sectionTight: { gap: spacing.xs },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  intro: { gap: spacing.xs },
  lh: { lineHeight: 22 },
  field: { gap: spacing.xs },
  inputBox: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.sm, minHeight: TOUCH },
  input: { flex: 1, fontSize: 16, paddingHorizontal: spacing.md, minHeight: TOUCH },
  switchRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: spacing.xs, flexWrap: 'wrap' },
  offline: { flexDirection: 'row', gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, alignItems: 'center' },
  profileHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  avatar: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  langRow: { minHeight: 56 },
  bold: { fontWeight: '600' },
});
