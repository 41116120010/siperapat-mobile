import React, { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, X } from 'lucide-react-native';
import { colors } from '../../../core/theme/colors';
import { MIN_TOUCH_TARGET, rounded, spacing } from '../../../core/theme/tokens';
import { fontFamilies, typography } from '../../../core/theme/typography';
import { ApiReportConfig } from '../../../data/datasources/apiTypes';
import { Button } from '../common/Button';

interface DocumentConfigModalProps {
  visible: boolean;
  config: ApiReportConfig;
  onClose: () => void;
  onApply: (nextConfig: ApiReportConfig) => void;
}

type ConfigTab = 'header' | 'content' | 'signers';

interface ToggleRowProps {
  label: string;
  description?: string;
  value: boolean;
  onValueChange: (val: boolean) => void;
}

const ToggleRow: React.FC<ToggleRowProps> = ({ label, description, value, onValueChange }) => (
  <View style={styles.toggleRow}>
    <View style={styles.toggleTextCol}>
      <Text style={styles.toggleLabel}>{label}</Text>
      {description ? <Text style={styles.toggleDesc}>{description}</Text> : null}
    </View>
    <Switch
      value={value}
      onValueChange={onValueChange}
      trackColor={{ false: colors.surfaceDim, true: colors.primary }}
      thumbColor={colors.surfaceCard}
    />
  </View>
);

export const DocumentConfigModal: React.FC<DocumentConfigModalProps> = ({
  visible,
  config,
  onClose,
  onApply,
}) => {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<ConfigTab>('header');
  const [draft, setDraft] = useState<ApiReportConfig>(config);

  useEffect(() => {
    if (visible) {
      setDraft({ ...config });
    }
  }, [visible, config]);

  const setField = <K extends keyof ApiReportConfig>(key: K, val: ApiReportConfig[K]) => {
    setDraft((prev) => ({ ...prev, [key]: val }));
  };

  const boolVal = (key: keyof ApiReportConfig, fallback = true): boolean => {
    const v = draft[key];
    return typeof v === 'boolean' ? v : fallback;
  };

  const strVal = (key: keyof ApiReportConfig, fallback = ''): string => {
    const v = draft[key];
    return typeof v === 'string' ? v : fallback;
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[styles.container, { paddingTop: Math.max(insets.top, spacing.sm) }]}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Pengaturan Dokumen</Text>
          <Pressable
            onPress={onClose}
            style={styles.closeBtn}
            accessibilityRole="button"
            accessibilityLabel="Tutup Pengaturan Dokumen"
          >
            <X size={20} color={colors.onSurface} />
          </Pressable>
        </View>

        <View style={styles.tabBar}>
          {(
            [
              ['header', 'Kop & Judul'],
              ['content', 'Konten & Tabel'],
              ['signers', 'Pengesahan'],
            ] as const
          ).map(([key, label]) => {
            const active = tab === key;
            return (
              <Pressable
                key={key}
                onPress={() => setTab(key)}
                style={[styles.tabBtn, active && styles.tabBtnActive]}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>

        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          {tab === 'header' ? (
            <View style={styles.section}>
              <ToggleRow
                label="Tampilkan Kop Surat"
                description="Kepala surat resmi LLDIKTI Wilayah X"
                value={boolVal('show_kop', true)}
                onValueChange={(v) => setField('show_kop', v)}
              />
              <ToggleRow
                label="Tampilkan Logo Instansi"
                value={boolVal('show_logo', true)}
                onValueChange={(v) => setField('show_logo', v)}
              />
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Judul Dokumen</Text>
                <TextInput
                  value={strVal('document_title')}
                  onChangeText={(v) => setField('document_title', v)}
                  style={styles.input}
                  placeholder="BERITA ACARA DAN DAFTAR HADIR RAPAT"
                  placeholderTextColor={colors.textMuted}
                />
              </View>
              <ToggleRow
                label="Tampilkan Nomor Berita Acara"
                value={boolVal('show_document_number', true)}
                onValueChange={(v) => setField('show_document_number', v)}
              />
              {boolVal('show_document_number', true) ? (
                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Nomor Dokumen</Text>
                  <TextInput
                    value={strVal('document_number')}
                    onChangeText={(v) => setField('document_number', v)}
                    style={styles.input}
                    placeholder="BA-RAPAT/2026/0001"
                    placeholderTextColor={colors.textMuted}
                  />
                </View>
              ) : null}
              <ToggleRow
                label="Tampilkan Dasar Surat / Undangan"
                value={boolVal('show_dasar_surat', false)}
                onValueChange={(v) => setField('show_dasar_surat', v)}
              />
              {boolVal('show_dasar_surat', false) ? (
                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Teks Dasar Surat</Text>
                  <TextInput
                    value={strVal('dasar_surat')}
                    onChangeText={(v) => setField('dasar_surat', v)}
                    style={[styles.input, styles.textArea]}
                    multiline
                    placeholder="Contoh: Surat Undangan Nomor ..."
                    placeholderTextColor={colors.textMuted}
                  />
                </View>
              ) : null}
            </View>
          ) : null}

          {tab === 'content' ? (
            <View style={styles.section}>
              <ToggleRow
                label="Blok Identitas Agenda"
                value={boolVal('show_meeting_info', true)}
                onValueChange={(v) => setField('show_meeting_info', v)}
              />
              <ToggleRow
                label="Kalimat Pembuka Berita Acara"
                value={boolVal('show_opening_ba', true)}
                onValueChange={(v) => setField('show_opening_ba', v)}
              />
              <ToggleRow
                label="Seksi I.A: Notulensi Jalannya Rapat"
                value={boolVal('show_notulensi', true)}
                onValueChange={(v) => setField('show_notulensi', v)}
              />
              <ToggleRow
                label="Seksi I.B: Kesimpulan & Tindak Lanjut"
                value={boolVal('show_kesimpulan', true)}
                onValueChange={(v) => setField('show_kesimpulan', v)}
              />
              <ToggleRow
                label="Kalimat Penutup Berita Acara"
                value={boolVal('show_closing_ba', true)}
                onValueChange={(v) => setField('show_closing_ba', v)}
              />
              <ToggleRow
                label="Seksi II: Daftar Kehadiran Peserta"
                value={boolVal('show_attendees', true)}
                onValueChange={(v) => setField('show_attendees', v)}
              />
              {boolVal('show_attendees', true) ? (
                <View style={styles.subGroup}>
                  <ToggleRow label="Kolom NIP" value={boolVal('show_nip', true)} onValueChange={(v) => setField('show_nip', v)} />
                  <ToggleRow label="Kolom Unit Kerja" value={boolVal('show_unit', true)} onValueChange={(v) => setField('show_unit', v)} />
                  <ToggleRow label="Kolom Waktu Presensi" value={boolVal('show_attendance_time', true)} onValueChange={(v) => setField('show_attendance_time', v)} />
                  <ToggleRow label="Kolom Foto Kehadiran" value={boolVal('show_selfie_photos', true)} onValueChange={(v) => setField('show_selfie_photos', v)} />
                  <ToggleRow label="Kolom Tanda Tangan Peserta" value={boolVal('show_attendee_signatures', true)} onValueChange={(v) => setField('show_attendee_signatures', v)} />
                </View>
              ) : null}
              <ToggleRow
                label="Seksi III: Lampiran Dokumentasi"
                value={boolVal('show_documentation', true)}
                onValueChange={(v) => setField('show_documentation', v)}
              />
            </View>
          ) : null}

          {tab === 'signers' ? (
            <View style={styles.section}>
              <View style={styles.row2}>
                <View style={[styles.fieldGroup, styles.flex1]}>
                  <Text style={styles.fieldLabel}>Kota Pengesahan</Text>
                  <TextInput
                    value={strVal('signing_city')}
                    onChangeText={(v) => setField('signing_city', v)}
                    style={styles.input}
                    placeholder="Padang"
                    placeholderTextColor={colors.textMuted}
                  />
                </View>
                <View style={[styles.fieldGroup, styles.flex1]}>
                  <Text style={styles.fieldLabel}>Tanggal Pengesahan</Text>
                  <TextInput
                    value={strVal('signing_date')}
                    onChangeText={(v) => setField('signing_date', v)}
                    style={styles.input}
                    placeholder="02 Desember 2026"
                    placeholderTextColor={colors.textMuted}
                  />
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Jabatan Penanda Tangan 1 (Kiri)</Text>
                <TextInput
                  value={strVal('signer1_role')}
                  onChangeText={(v) => setField('signer1_role', v)}
                  style={styles.input}
                  placeholder="Pemimpin Rapat"
                  placeholderTextColor={colors.textMuted}
                />
              </View>
              <ToggleRow
                label="Tampilkan TTD Penanda Tangan 1"
                value={boolVal('show_signer1_signature', true)}
                onValueChange={(v) => setField('show_signer1_signature', v)}
              />

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Jabatan Penanda Tangan 2 (Kanan)</Text>
                <TextInput
                  value={strVal('signer2_role')}
                  onChangeText={(v) => setField('signer2_role', v)}
                  style={styles.input}
                  placeholder="Notulis Rapat"
                  placeholderTextColor={colors.textMuted}
                />
              </View>
              <ToggleRow
                label="Tampilkan TTD Penanda Tangan 2"
                value={boolVal('show_signer2_signature', true)}
                onValueChange={(v) => setField('show_signer2_signature', v)}
              />

              <ToggleRow
                label="Tampilkan Tembusan Surat"
                value={boolVal('show_tembusan', false)}
                onValueChange={(v) => setField('show_tembusan', v)}
              />
              {boolVal('show_tembusan', false) ? (
                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Daftar Tembusan</Text>
                  <TextInput
                    value={strVal('tembusan')}
                    onChangeText={(v) => setField('tembusan', v)}
                    style={[styles.input, styles.textArea]}
                    multiline
                    placeholder="1. Arsip"
                    placeholderTextColor={colors.textMuted}
                  />
                </View>
              ) : null}

              <ToggleRow
                label="Catatan Kaki Resmi"
                value={boolVal('show_footer_note', false)}
                onValueChange={(v) => setField('show_footer_note', v)}
              />
              {boolVal('show_footer_note', false) ? (
                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Teks Catatan Kaki</Text>
                  <TextInput
                    value={strVal('footer_note')}
                    onChangeText={(v) => setField('footer_note', v)}
                    style={styles.input}
                    placeholder="Dokumen ini diterbitkan melalui SIPERAPAT."
                    placeholderTextColor={colors.textMuted}
                  />
                </View>
              ) : null}
            </View>
          ) : null}
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
          <Button
            title="Terapkan Pengaturan"
            onPress={() => {
              onApply(draft);
              onClose();
            }}
            variant="primary"
            size="md"
            icon={<Check size={16} color={colors.onPrimary} />}
          />
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surfaceCard,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  headerTitle: { ...typography.headlineSm, fontFamily: fontFamilies.sansBold, color: colors.onSurface },
  closeBtn: {
    minWidth: MIN_TOUCH_TARGET,
    minHeight: MIN_TOUCH_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceCard,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
    paddingHorizontal: spacing.sm,
  },
  tabBtn: {
    flex: 1,
    minHeight: MIN_TOUCH_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabBtnActive: { borderBottomColor: colors.primary },
  tabLabel: { ...typography.labelMd, color: colors.textMuted },
  tabLabelActive: { color: colors.primary, fontFamily: fontFamilies.sansBold },
  body: { padding: spacing.md, paddingBottom: spacing.xl },
  section: { gap: spacing.sm },
  subGroup: {
    paddingLeft: spacing.md,
    borderLeftWidth: 2,
    borderLeftColor: colors.borderSubtle,
    gap: spacing.xs,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: rounded.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    minHeight: MIN_TOUCH_TARGET + 8,
    gap: spacing.sm,
  },
  toggleTextCol: { flex: 1 },
  toggleLabel: { ...typography.labelMd, color: colors.onSurface },
  toggleDesc: { ...typography.bodySm, color: colors.textMuted, marginTop: 2 },
  fieldGroup: { gap: 4 },
  fieldLabel: { ...typography.labelMd, color: colors.textSecondary },
  input: {
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: rounded.md,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: spacing.sm + 2,
    minHeight: MIN_TOUCH_TARGET,
    fontFamily: fontFamilies.sansRegular,
    fontSize: 13.5,
    color: colors.onSurface,
  },
  textArea: { minHeight: 84, textAlignVertical: 'top' },
  row2: { flexDirection: 'row', gap: spacing.sm },
  flex1: { flex: 1 },
  footer: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    backgroundColor: colors.surfaceCard,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
  },
});
