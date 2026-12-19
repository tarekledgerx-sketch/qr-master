import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import * as React from 'react';
import { Alert, Text, View } from 'react-native';
import { formatRelative, type MessageKey } from '@qrmaster/core';
import { AppButton, Badge, Card, Chip, EmptyState, IconButton, Screen, ScreenTitle } from '@/components/ui';
import { useHistory } from '@/lib/history';
import { filterHistory, type HistoryFilter } from '@/lib/history-core';
import { useI18n } from '@/lib/i18n';
import { openableUrl } from '@/lib/scan-utils';
import { useAppTheme } from '@/lib/theme';

export default function HistoryScreen() {
  const { t, locale } = useI18n();
  const { colors } = useAppTheme();
  const { items, remove, clear } = useHistory();
  const [filter, setFilter] = React.useState<HistoryFilter>('all');
  const [status, setStatus] = React.useState<string | null>(null);

  const filtered = React.useMemo(() => filterHistory(items, filter), [items, filter]);

  const copy = async (payload: string) => {
    try {
      await Clipboard.setStringAsync(payload);
      setStatus(t('mobile.copied'));
    } catch {
      Alert.alert(t('error.generic'));
    }
  };

  const open = (payload: string) => {
    const url = openableUrl(payload);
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

  const confirmRemove = (id: string) => {
    Alert.alert(t('common.delete'), undefined, [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('common.delete'), style: 'destructive', onPress: () => remove(id) },
    ]);
  };

  const confirmClear = () => {
    Alert.alert(t('scan.history.clear'), t('scan.history.clearConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => {
          clear();
          setStatus(null);
        },
      },
    ]);
  };

  return (
    <Screen>
      <ScreenTitle
        title={t('mobile.history')}
        subtitle={t('mobile.historyHint')}
        right={
          items.length > 0 ? (
            <AppButton label={t('common.clear')} onPress={confirmClear} variant="ghost" small />
          ) : undefined
        }
      />

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
        <Chip label={t('common.all')} active={filter === 'all'} onPress={() => setFilter('all')} />
        <Chip label={t('mobile.generated')} active={filter === 'generated'} onPress={() => setFilter('generated')} />
        <Chip label={t('mobile.scanned')} active={filter === 'scanned'} onPress={() => setFilter('scanned')} />
      </View>

      {status ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 }}>
          <Ionicons name="checkmark-circle" size={16} color={colors.success} />
          <Text style={{ color: colors.success, fontSize: 13, fontWeight: '600' }}>{status}</Text>
        </View>
      ) : null}

      {filtered.length === 0 ? (
        <Card>
          <EmptyState icon="time-outline" title={t('mobile.historyEmpty')} hint={t('mobile.historyHint')} />
        </Card>
      ) : (
        filtered.map((item) => (
          <Card key={item.id} style={{ marginBottom: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
                  <Badge
                    label={item.kind === 'generated' ? t('mobile.generated') : t('mobile.scanned')}
                    tone={item.kind === 'generated' ? 'primary' : 'success'}
                  />
                  {item.contentType ? (
                    <Text style={{ color: colors.textMuted, fontSize: 11 }}>
                      {t(`type.${item.contentType}` as MessageKey)}
                    </Text>
                  ) : null}
                </View>
                <Text numberOfLines={2} style={{ color: colors.text, fontSize: 13, lineHeight: 19 }}>
                  {item.preview}
                </Text>
                <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 6 }}>
                  {formatRelative(item.createdAt, locale)}
                </Text>
              </View>
              <IconButton icon="trash-outline" label={t('common.delete')} tone="danger" onPress={() => confirmRemove(item.id)} />
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
              <AppButton
                label={t('common.copy')}
                onPress={() => void copy(item.payload)}
                variant="secondary"
                icon="copy-outline"
                small
              />
              {openableUrl(item.payload) ? (
                <AppButton
                  label={t('common.open')}
                  onPress={() => open(item.payload)}
                  variant="ghost"
                  icon="open-outline"
                  small
                />
              ) : null}
            </View>
          </Card>
        ))
      )}
    </Screen>
  );
}
