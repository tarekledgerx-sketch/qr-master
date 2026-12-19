import * as React from 'react';
import { View, Text } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { DEFAULT_DESIGN, evaluateDesign, type MessageKey } from '@qrmaster/core';
import { renderQrSvg } from '@qrmaster/qr-engine';
import { useI18n } from '@/lib/i18n';
import { useAppTheme } from '@/lib/theme';

export interface QrPreviewProps {
  payload: string;
  fgColor: string;
  bgColor: string;
  size?: number;
}

/**
 * Renders the engine's SVG output with react-native-svg. The same renderer is
 * used by the web exporter, so the preview matches what gets downloaded there.
 */
export function QrPreview({ payload, fgColor, bgColor, size = 232 }: QrPreviewProps) {
  const { colors } = useAppTheme();
  const { t } = useI18n();

  const rendered = React.useMemo(() => {
    if (!payload.trim()) return null;
    try {
      return renderQrSvg(payload, {
        ...DEFAULT_DESIGN,
        fgColor,
        bgColor,
        transparentBg: false,
        useGradient: false,
        frame: 'none',
        logoDataUrl: null,
        size: 1024,
      });
    } catch {
      return null;
    }
  }, [payload, fgColor, bgColor]);

  const evaluation = React.useMemo(
    () =>
      evaluateDesign({
        ...DEFAULT_DESIGN,
        fgColor,
        bgColor,
        transparentBg: false,
        useGradient: false,
        frame: 'none',
        logoDataUrl: null,
      }),
    [fgColor, bgColor],
  );

  const topIssue = evaluation.issues[0];

  if (!rendered) {
    return (
      <View
        style={{
          width: size,
          height: size,
          borderRadius: 20,
          borderWidth: 1,
          borderStyle: 'dashed',
          borderColor: colors.border,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: colors.surfaceMuted,
          padding: 20,
        }}
      >
        <Text style={{ color: colors.textMuted, fontSize: 13, textAlign: 'center' }}>{t('gen.preview.error')}</Text>
      </View>
    );
  }

  return (
    <View style={{ alignItems: 'center', gap: 10 }}>
      <View
        style={{
          padding: 10,
          borderRadius: 22,
          backgroundColor: '#ffffff',
          borderWidth: 1,
          borderColor: colors.border,
          shadowColor: '#000000',
          shadowOpacity: 0.12,
          shadowRadius: 18,
          shadowOffset: { width: 0, height: 8 },
          elevation: 3,
        }}
      >
        <SvgXml xml={rendered.svg} width={size} height={size} />
      </View>
      {topIssue ? (
        <Text
          style={{
            color: topIssue.severity === 'error' ? colors.danger : colors.warning,
            fontSize: 12,
            lineHeight: 17,
            textAlign: 'center',
            maxWidth: size + 20,
          }}
        >
          {t(topIssue.messageKey as MessageKey)}
        </Text>
      ) : (
        <Text style={{ color: colors.success, fontSize: 12, fontWeight: '600' }}>{t('gen.preview.good')}</Text>
      )}
    </View>
  );
}
