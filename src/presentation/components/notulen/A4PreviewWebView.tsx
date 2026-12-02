import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import WebView from 'react-native-webview';
import { RefreshCw } from 'lucide-react-native';
import { colors } from '../../../core/theme/colors';
import { spacing } from '../../../core/theme/tokens';
import { fontFamilies, typography } from '../../../core/theme/typography';
import { Button } from '../common/Button';
import { TutWuriLoader } from '../common/TutWuriLoader';

interface A4PreviewWebViewProps {
  html: string | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  baseOrigin: string;
}

const PREVIEW_STYLE_INJECT = `
<meta name="viewport" content="width=840, initial-scale=0.45, minimum-scale=0.3, maximum-scale=3.0, user-scalable=yes" />
<style>
  html, body {
    background: #E2E8F0 !important;
    margin: 0 !important;
    padding: 16px 12px 28px 12px !important;
    min-width: 820px !important;
  }
  div.Section1 {
    width: 210mm !important;
    min-height: 297mm !important;
    margin: 0 auto !important;
    padding: 10mm 20mm 25mm 30mm !important;
    background: #FFFFFF !important;
    box-shadow: 0 4px 18px rgba(15, 23, 42, 0.16) !important;
    box-sizing: border-box !important;
  }
  .sheet-attendance-annex,
  .sheet-documentation-annex {
    margin-top: 24px !important;
    padding-top: 20px !important;
    border-top: 12px solid #E2E8F0 !important;
  }
</style>
`;

export const A4PreviewWebView: React.FC<A4PreviewWebViewProps> = ({
  html,
  loading,
  error,
  onRetry,
  baseOrigin,
}) => {
  const styledHtml = useMemo(() => {
    if (!html) return '';
    if (/<\/head>/i.test(html)) {
      return html.replace(/<\/head>/i, `${PREVIEW_STYLE_INJECT}</head>`);
    }
    return `<!DOCTYPE html><html><head>${PREVIEW_STYLE_INJECT}</head><body>${html}</body></html>`;
  }, [html]);

  if (loading && !html) {
    return (
      <View style={styles.centerState}>
        <TutWuriLoader size="md" accessibilityLabel="Menyusun pratinjau dokumen A4..." />
        <Text style={styles.loadingText}>Menyusun pratinjau dokumen A4...</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.centerState}>
        <Text style={styles.errorTitle}>Pratinjau A4 Gagal Dimuat</Text>
        <Text style={styles.errorMessage}>{error}</Text>
        <Button
          title="Muat Ulang Pratinjau"
          onPress={onRetry}
          variant="primary"
          size="md"
          icon={<RefreshCw size={15} color={colors.onPrimary} />}
        />
      </View>
    );
  }

  if (!styledHtml) {
    return (
      <View style={styles.centerState}>
        <Text style={styles.errorMessage}>Belum ada konten untuk dipratinjau.</Text>
      </View>
    );
  }

  return (
    <View style={styles.wrapper}>
      <WebView
        originWhitelist={['*']}
        source={{ html: styledHtml, baseUrl: baseOrigin }}
        scalesPageToFit
        builtInZoomControls
        displayZoomControls={false}
        style={styles.webview}
      />
      {loading ? (
        <View style={styles.loadingPill}>
          <Text style={styles.loadingPillText}>Memperbarui pratinjau...</Text>
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
    backgroundColor: '#E2E8F0',
  },
  webview: {
    flex: 1,
    backgroundColor: '#E2E8F0',
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
    backgroundColor: colors.background,
    gap: spacing.sm,
  },
  errorTitle: {
    ...typography.headlineSm,
    fontFamily: fontFamilies.sansBold,
    color: colors.onSurface,
  },
  errorMessage: {
    ...typography.bodySm,
    color: colors.textMuted,
    textAlign: 'center',
  },
  loadingPill: {
    position: 'absolute',
    top: spacing.sm,
    alignSelf: 'center',
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: 9999,
  },
  loadingPillText: {
    ...typography.labelSm,
    color: colors.onPrimary,
  },
  loadingText: {
    ...typography.bodySm,
    color: colors.textMuted,
  },
});
