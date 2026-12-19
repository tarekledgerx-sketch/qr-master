import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as React from 'react';
import { Alert, ScrollView, Share, Switch, Text, View } from 'react-native';
import { DEFAULT_DESIGN, QR_TEMPLATES, type MessageKey } from '@qrmaster/core';
import type { QrContentType, SocialPlatform, WifiInput } from '@qrmaster/types';
import { QrPreview } from '@/components/qr-preview';
import { AppButton, Card, Chip, Screen, ScreenTitle, SectionLabel, TextField } from '@/components/ui';
import { buildDraft, CONTENT_TYPES, SOCIAL_PLATFORMS, type FormExtras } from '@/lib/content-forms';
import { useHistory } from '@/lib/history';
import { useI18n } from '@/lib/i18n';
import { useAppTheme } from '@/lib/theme';

const PRESETS = QR_TEMPLATES.filter((template) =>
  ['classic', 'midnight', 'ocean', 'sunset', 'forest', 'minimal'].includes(template.id),
);

const ENCRYPTION_OPTIONS: WifiInput['encryption'][] = ['WPA', 'WEP', 'nopass'];

function platformLabel(platform: SocialPlatform): string {
  if (platform === 'x') return 'X';
  return platform.charAt(0).toUpperCase() + platform.slice(1);
}

export default function GenerateScreen() {
  const { t } = useI18n();
  const { colors } = useAppTheme();
  const history = useHistory();

  const [type, setType] = React.useState<QrContentType>('url');
  const [values, setValues] = React.useState<Record<string, string>>({});
  const [encryption, setEncryption] = React.useState<WifiInput['encryption']>('WPA');
  const [hiddenNetwork, setHiddenNetwork] = React.useState(false);
  const [platform, setPlatform] = React.useState<SocialPlatform>('instagram');
  const [presetId, setPresetId] = React.useState('classic');
  const [payload, setPayload] = React.useState<string | null>(null);
  const [error, setError] = React.useState<MessageKey | null>(null);
  const [status, setStatus] = React.useState<string | null>(null);

  const spec = CONTENT_TYPES.find((entry) => entry.type === type) ?? CONTENT_TYPES[0];
  const preset = PRESETS.find((entry) => entry.id === presetId) ?? PRESETS[0];
  const fgColor = preset?.design.fgColor ?? DEFAULT_DESIGN.fgColor;
  const bgColor = preset?.design.bgColor ?? DEFAULT_DESIGN.bgColor;

  const extras: FormExtras = { encryption, hidden: hiddenNetwork, platform };

  const resetResult = () => {
    setPayload(null);
    setError(null);
    setStatus(null);
  };

  const selectType = (next: QrContentType) => {
    setType(next);
    setValues({});
    resetResult();
  };

  const setValue = (key: string, value: string) => {
    setValues((current) => ({ ...current, [key]: value }));
    resetResult();
  };

  const generate = () => {
    const result = buildDraft(type, values, extras);
    if (!result.ok) {
      setError(result.error);
      setPayload(null);
      setStatus(null);
      return;
    }
    setError(null);
    setPayload(result.payload);
    setStatus(t('mobile.generated'));
  };

  const save = () => {
    if (!payload) return;
    history.add('generated', payload, type);
    setStatus(t('mobile.savedLocal'));
  };

  const copy = async () => {
    if (!payload) return;
    try {
      await Clipboard.setStringAsync(payload);
      setStatus(t('mobile.copied'));
    } catch {
      Alert.alert(t('error.generic'));
    }
  };

  const share = async () => {
    if (!payload) return;
    try {
      await Share.share({ message: payload });
    } catch {
      /* user dismissed the share sheet */
    }
  };

  return (
    <Screen>
      <ScreenTitle title={t('gen.title')} subtitle={t('gen.subtitle')} />

      <SectionLabel>{t('gen.preview')}</SectionLabel>
      <Card style={{ alignItems: 'center', paddingVertical: 20, marginBottom: 18 }}>
        {payload ? (
          <QrPreview payload={payload} fgColor={fgColor} bgColor={bgColor} size={210} />
        ) : (
          <View style={{ alignItems: 'center', paddingVertical: 26 }}>
            <View
              style={{
                width: 66,
                height: 66,
                borderRadius: 20,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: colors.primarySoft,
                marginBottom: 12,
              }}
            >
              <Ionicons name="qr-code-outline" size={30} color={colors.primary} />
            </View>
            <Text style={{ color: colors.textMuted, fontSize: 13, textAlign: 'center', maxWidth: 260 }}>
              {t('gen.preview')}
            </Text>
          </View>
        )}
      </Card>

      <SectionLabel>{t('gen.design.templates')}</SectionLabel>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 4 }}>
        {PRESETS.map((template) => (
          <Chip
            key={template.id}
            label={t(template.nameKey as MessageKey)}
            active={template.id === presetId}
            onPress={() => {
              setPresetId(template.id);
              resetResult();
            }}
          />
        ))}
      </ScrollView>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8, marginBottom: 18 }}>
        <View style={{ width: 18, height: 18, borderRadius: 6, backgroundColor: fgColor, borderWidth: 1, borderColor: colors.border }} />
        <Text style={{ color: colors.textMuted, fontSize: 11 }}>{fgColor}</Text>
        <View style={{ width: 18, height: 18, borderRadius: 6, backgroundColor: bgColor, borderWidth: 1, borderColor: colors.border, marginLeft: 6 }} />
        <Text style={{ color: colors.textMuted, fontSize: 11 }}>{bgColor}</Text>
      </View>

      <SectionLabel>{t('gen.mode.static')}</SectionLabel>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 4, marginBottom: 16 }}>
        {CONTENT_TYPES.map((entry) => (
          <Chip
            key={entry.type}
            label={t(`type.${entry.type}` as MessageKey)}
            icon={entry.icon}
            active={entry.type === type}
            onPress={() => selectType(entry.type)}
          />
        ))}
      </ScrollView>

      <Card style={{ marginBottom: 16 }}>
        {spec?.fields.map((field) => (
          <TextField
            key={`${type}-${field.key}`}
            label={t(field.labelKey)}
            value={values[field.key] ?? ''}
            onChangeText={(value) => setValue(field.key, value)}
            placeholder={field.placeholder}
            keyboardType={field.keyboardType}
            autoCapitalize={field.autoCapitalize}
            multiline={field.multiline}
            maxLength={field.maxLength}
            ltr={field.ltr}
          />
        ))}

        {type === 'wifi' ? (
          <View style={{ marginBottom: 8 }}>
            <Text style={{ color: colors.text, fontSize: 13, fontWeight: '600', marginBottom: 8 }}>
              {t('gen.content.wifi.encryption')}
            </Text>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
              {ENCRYPTION_OPTIONS.map((option) => (
                <Chip
                  key={option}
                  label={option === 'nopass' ? t('common.none') : option}
                  active={encryption === option}
                  onPress={() => {
                    setEncryption(option);
                    resetResult();
                  }}
                />
              ))}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <Text style={{ color: colors.text, fontSize: 13, fontWeight: '600' }}>{t('gen.content.wifi.hidden')}</Text>
              <Switch
                value={hiddenNetwork}
                onValueChange={(next) => {
                  setHiddenNetwork(next);
                  resetResult();
                }}
                trackColor={{ true: colors.primary, false: colors.border }}
                thumbColor="#ffffff"
              />
            </View>
          </View>
        ) : null}

        {type === 'social' ? (
          <View style={{ marginBottom: 8 }}>
            <Text style={{ color: colors.text, fontSize: 13, fontWeight: '600', marginBottom: 8 }}>
              {t('gen.content.social.platform')}
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {SOCIAL_PLATFORMS.map((option) => (
                <Chip
                  key={option}
                  label={platformLabel(option)}
                  active={platform === option}
                  onPress={() => {
                    setPlatform(option);
                    resetResult();
                  }}
                />
              ))}
            </ScrollView>
          </View>
        ) : null}
      </Card>

      {error ? (
        <View
          style={{
            backgroundColor: colors.dangerSoft,
            borderRadius: 12,
            padding: 12,
            marginBottom: 14,
          }}
        >
          <Text style={{ color: colors.danger, fontSize: 13, fontWeight: '600' }}>{t(error)}</Text>
        </View>
      ) : null}

      {status ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 12 }}>
          <Ionicons name="checkmark-circle" size={16} color={colors.success} />
          <Text style={{ color: colors.success, fontSize: 13, fontWeight: '600' }}>{status}</Text>
        </View>
      ) : null}

      <AppButton label={t('common.create')} onPress={generate} icon="qr-code" fullWidth />

      {payload ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
          <AppButton label={t('common.save')} onPress={save} variant="secondary" icon="bookmark-outline" small />
          <AppButton label={t('common.copy')} onPress={() => void copy()} variant="secondary" icon="copy-outline" small />
          <AppButton label={t('common.share')} onPress={() => void share()} variant="ghost" icon="share-outline" small />
        </View>
      ) : null}

      <Text style={{ color: colors.textMuted, fontSize: 11, lineHeight: 16, marginTop: 18 }}>{t('gen.staticHint')}</Text>
    </Screen>
  );
}
