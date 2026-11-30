import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../../../core/theme/colors';
import { MIN_TOUCH_TARGET, rounded, spacing } from '../../../core/theme/tokens';
import { fontFamilies, typography } from '../../../core/theme/typography';

export interface RoleAccessDeniedProps {
  onBack?: () => void;
  message?: string;
}

/**
 * Layar penolakan akses berbasis peran/otorisasi agenda dengan tombol kembali >= 44px.
 */
export const RoleAccessDenied: React.FC<RoleAccessDeniedProps> = ({
  onBack,
  message,
}) => (
  <View style={styles.deniedContainer}>
    <Text style={styles.deniedTitle}>Akses tidak tersedia</Text>
    <Text style={styles.deniedSubtitle}>
      {message ?? 'Akun Anda tidak memiliki izin untuk membuka halaman ini.'}
    </Text>
    {onBack ? (
      <Pressable onPress={onBack} accessibilityRole="button" style={styles.deniedButton}>
        <Text style={styles.deniedButtonText}>Kembali</Text>
      </Pressable>
    ) : null}
  </View>
);

const styles = StyleSheet.create({
  deniedContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
    backgroundColor: colors.background,
  },
  deniedTitle: {
    ...typography.headlineSm,
    fontFamily: fontFamilies.sansBold,
    fontSize: 17,
    color: colors.onSurface,
    textAlign: 'center',
  },
  deniedSubtitle: {
    ...typography.bodyMd,
    fontSize: 13,
    color: colors.onSurfaceVariant,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
  deniedButton: {
    marginTop: spacing.md + 4,
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm + 2,
    borderRadius: rounded.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deniedButtonText: {
    ...typography.labelMd,
    fontFamily: fontFamilies.sansBold,
    color: colors.onPrimary,
  },
});
