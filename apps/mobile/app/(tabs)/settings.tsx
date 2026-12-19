import { Ionicons } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import * as React from 'react';
import { Alert, Text, View } from 'react-native';
import type { MessageKey } from '@qrmaster/core';
import type { Locale } from '@qrmaster/types';
import { AppButton, Card, Chip, Divider, InfoRow, Screen, ScreenTitle, SectionLabel } from '@/components/ui';
import { APP_VERSION, WEB_APP_URL } from '@/lib/config';
import { useHistory } from '@/lib/history';
import { useI18n } from '@/lib/i18n';
import { useAppTheme, type ThemeMode } from '@/lib/theme';

const THEME_OPTIONS: { mode: ThemeMode; labelKey: MessageKey; icon: keyof typeof Ionicons.glyphMap }[] = [
  { mode: 'light', labelKey: 'common.theme.light', icon: 'sunny-outline' },
  { mode: 'dark', labelKey: 'common.theme.dark', icon: 'moon-outline' },
  { mode: 'system', labelKey: 'common.theme.system', icon: 'phone-portrait-outline' },
];

export default function SettingsScreen() {
  const { t, locale, setLocale } = useI18n();
  const { mode, setMode, colors } = useAppTheme();
  const { items, clear } = useHistory();

  const chooseLocale = (next: Locale) => {
    setLocale(next);
  };

  const clearHistory = () => {
    Alert.alert(t('scan.history.clear'), t('scan.history.clearConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('common.delete'), style: 'destructive', onPress: clear },
    ]);
  };

  const openWeb = () => {
    void Linking.openURL(WEB_APP_URL).catch(() => Alert.alert(t('error.generic')));
  };

  return (
    <Screen>
      <ScreenTitle title={t('mobile.settings')} subtitle={t('settings.subtitle')} />

      <SectionLabel>{t('common.language')}</SectionLabel>
      <Card style={{ marginBottom: 18 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Chip label="English" active={locale === 'en'} onPress={() => chooseLocale('en')} icon="language-outline" />
          <Chip label="العربية" active={locale === 'ar'} onPress={() => chooseLocale('ar')} icon="language-outline" />
        </View>
        <Text style={{ color: colors.textMuted, fontSize: 12, lineHeight: 17, marginTop: 10 }}>
          {locale === 'ar'
            ? 'واجهة عربية كاملة مع اتجاه من اليمين إلى اليسار.'
            : 'Full Arabic interface with genuine right-to-left layout.'}
        </Text>
      </Card>

      <SectionLabel>{t('common.theme')}</SectionLabel>
      <Card style={{ marginBottom: 18 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {THEME_OPTIONS.map((option) => (
            <Chip
              key={option.mode}
              label={t(option.labelKey)}
              icon={option.icon}
              active={mode === option.mode}
              onPress={() => setMode(option.mode)}
            />
          ))}
        </View>
      </Card>

      <SectionLabel>{t('mobile.history')}</SectionLabel>
      <Card style={{ marginBottom: 18 }}>
        <InfoRow icon="albums-outline" label={t('common.total')} value={String(items.length)} />
        <Divider style={{ marginVertical: 8 }} />
        <Text style={{ color: colors.textMuted, fontSize: 12, lineHeight: 17, marginBottom: 12 }}>
          {t('mobile.historyHint')}
        </Text>
        <AppButton
          label={t('scan.history.clear')}
          onPress={clearHistory}
          variant="danger"
          icon="trash-outline"
          small
          disabled={items.length === 0}
        />
      </Card>

      <SectionLabel>{t('app.name')}</SectionLabel>
      <Card style={{ marginBottom: 18 }}>
        <InfoRow icon="qr-code-outline" label={t('app.name')} value={APP_VERSION} />
        <Divider style={{ marginVertical: 8 }} />
        <InfoRow icon="cloud-offline-outline" label={t('common.localMode')} value={t('mobile.savedLocal')} />
        <Divider style={{ marginVertical: 8 }} />
        <Text style={{ color: colors.textMuted, fontSize: 12, lineHeight: 18, marginBottom: 12 }}>
          {t('gen.dynamicNeedsBackend')}
        </Text>
        <AppButton label={t('common.open')} onPress={openWeb} variant="secondary" icon="globe-outline" small />
      </Card>

      <Text style={{ color: colors.textMuted, fontSize: 11, lineHeight: 17, textAlign: 'center' }}>
        {t('app.tagline')} · {APP_VERSION}
      </Text>
    </Screen>
  );
}
