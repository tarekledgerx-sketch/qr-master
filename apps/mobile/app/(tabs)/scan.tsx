import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import { useFocusEffect } from 'expo-router';
import * as React from 'react';
import { ActivityIndicator, Alert, Linking as RNLinking, Pressable, Text, View } from 'react-native';
import type { MessageKey } from '@qrmaster/core';
import { AppButton, Badge, Card, EmptyState, Screen, ScreenTitle } from '@/components/ui';
import { useHistory } from '@/lib/history';
import { useI18n } from '@/lib/i18n';
import { useAppTheme } from '@/lib/theme';
import { detectScanType, openableUrl } from '@/lib/scan-utils';

export default function ScanScreen() {
  const { t } = useI18n();
  const { colors } = useAppTheme();
  const history = useHistory();
  const [permission, requestPermission] = useCameraPermissions();

  const [facing, setFacing] = React.useState<'back' | 'front'>('back');
  const [torch, setTorch] = React.useState(false);
  const [result, setResult] = React.useState<string | null>(null);
  const [resultType, setResultType] = React.useState<ReturnType<typeof detectScanType>>(null);
  const [status, setStatus] = React.useState<string | null>(null);
  const [focused, setFocused] = React.useState(true);

  useFocusEffect(
    React.useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  const handleScan = (scan: BarcodeScanningResult) => {
    if (result) return;
    const value = scan.data.trim();
    if (!value) return;
    const type = detectScanType(value);
    setResult(value);
    setResultType(type);
    setTorch(false);
    history.add('scanned', value, type);
    setStatus(t('scan.history.saved'));
  };

  const scanAgain = () => {
    setResult(null);
    setResultType(null);
    setStatus(null);
    setTorch(false);
  };

  const copy = async () => {
    if (!result) return;
    try {
      await Clipboard.setStringAsync(result);
      setStatus(t('mobile.copied'));
    } catch {
      Alert.alert(t('error.generic'));
    }
  };

  const open = () => {
    if (!result) return;
    const url = openableUrl(result);
    if (!url) {
      Alert.alert(t('scan.unsafe'), t('scan.unsafeHint'));
      return;
    }
    Alert.alert(t('mobile.openTitle'), `${t('mobile.openBody')}\n\n${url}`, [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('scan.open'),
        onPress: () => {
          void Linking.openURL(url).catch(() => Alert.alert(t('error.generic')));
        },
      },
    ]);
  };

  const target = result ? openableUrl(result) : null;

  return (
    <Screen>
      <ScreenTitle title={t('scan.title')} subtitle={t('scan.subtitle')} />

      {result ? (
        <Card style={{ marginBottom: 16 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 12 }}>
            <Badge label={resultType ? t(`type.${resultType}` as MessageKey) : t('common.unknown')} tone="primary" />
            {status ? <Text style={{ color: colors.success, fontSize: 11, fontWeight: '600' }}>{status}</Text> : null}
          </View>
          <Text style={{ color: colors.textMuted, fontSize: 12, marginBottom: 6 }}>{t('scan.result')}</Text>
          <View style={{ backgroundColor: colors.surfaceMuted, borderRadius: 12, padding: 12, marginBottom: 14 }}>
            <Text selectable style={{ color: colors.text, fontSize: 13, lineHeight: 19 }}>
              {result}
            </Text>
          </View>

          {!target ? (
            <View style={{ flexDirection: 'row', gap: 8, backgroundColor: colors.dangerSoft, borderRadius: 12, padding: 12, marginBottom: 14 }}>
              <Ionicons name="shield-outline" size={16} color={colors.danger} style={{ marginTop: 1 }} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.danger, fontSize: 13, fontWeight: '700' }}>{t('scan.unsafe')}</Text>
                <Text style={{ color: colors.danger, fontSize: 12, lineHeight: 17, marginTop: 2 }}>{t('scan.unsafeHint')}</Text>
              </View>
            </View>
          ) : (
            <Text style={{ color: colors.textMuted, fontSize: 12, lineHeight: 17, marginBottom: 12 }}>
              {t('scan.openWarning')}
            </Text>
          )}

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {target ? <AppButton label={t('scan.open')} onPress={open} icon="open-outline" small /> : null}
            <AppButton label={t('common.copy')} onPress={() => void copy()} variant="secondary" icon="copy-outline" small />
            <AppButton label={t('mobile.scanAgain')} onPress={scanAgain} variant="ghost" icon="scan-outline" small />
          </View>
        </Card>
      ) : permission === null ? (
        <Card style={{ alignItems: 'center', paddingVertical: 40 }}>
          <ActivityIndicator color={colors.primary} />
          <Text style={{ color: colors.textMuted, fontSize: 13, marginTop: 12 }}>{t('common.loading')}</Text>
        </Card>
      ) : !permission.granted ? (
        <Card>
          <EmptyState
            icon="camera-outline"
            title={t('mobile.permissionTitle')}
            hint={t('mobile.permissionBody')}
            action={
              <AppButton
                label={t('mobile.grantPermission')}
                icon="camera"
                onPress={() => {
                  if (permission.canAskAgain) {
                    void requestPermission();
                  } else {
                    void RNLinking.openSettings();
                  }
                }}
              />
            }
          />
          {!permission.canAskAgain ? (
            <Text style={{ color: colors.textMuted, fontSize: 12, lineHeight: 17, textAlign: 'center', marginBottom: 16 }}>
              {t('scan.permissionHelp')}
            </Text>
          ) : null}
        </Card>
      ) : (
        <>
          <View
            style={{
              height: 370,
              borderRadius: 24,
              overflow: 'hidden',
              backgroundColor: '#000000',
              marginBottom: 14,
            }}
          >
            {focused ? (
              <CameraView
                style={{ flex: 1 }}
                facing={facing}
                enableTorch={torch && facing === 'back'}
                barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                onBarcodeScanned={result ? undefined : handleScan}
              />
            ) : null}
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                top: 0,
                right: 0,
                bottom: 0,
                left: 0,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <View
                style={{
                  width: 212,
                  height: 212,
                  borderRadius: 26,
                  borderWidth: 3,
                  borderColor: 'rgba(255, 255, 255, 0.92)',
                }}
              />
            </View>
            <View
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                bottom: 14,
                flexDirection: 'row',
                justifyContent: 'center',
                gap: 10,
              }}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('scan.flash')}
                onPress={() => setTorch((value) => !value)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  paddingVertical: 8,
                  paddingHorizontal: 14,
                  borderRadius: 999,
                  backgroundColor: torch ? 'rgba(255,255,255,0.92)' : 'rgba(0,0,0,0.55)',
                }}
              >
                <Ionicons name={torch ? 'flash' : 'flash-off'} size={16} color={torch ? '#0f172a' : '#ffffff'} />
                <Text style={{ color: torch ? '#0f172a' : '#ffffff', fontSize: 12, fontWeight: '600' }}>
                  {t('scan.flash')}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('scan.switchCamera')}
                onPress={() => setFacing((value) => (value === 'back' ? 'front' : 'back'))}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  paddingVertical: 8,
                  paddingHorizontal: 14,
                  borderRadius: 999,
                  backgroundColor: 'rgba(0,0,0,0.55)',
                }}
              >
                <Ionicons name="camera-reverse-outline" size={16} color="#ffffff" />
                <Text style={{ color: '#ffffff', fontSize: 12, fontWeight: '600' }}>{t('scan.switchCamera')}</Text>
              </Pressable>
            </View>
          </View>
          <Text style={{ color: colors.textMuted, fontSize: 12, lineHeight: 17, textAlign: 'center' }}>
            {t('scan.subtitle')}
          </Text>
        </>
      )}
    </Screen>
  );
}
