import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import {
  ArrowLeft,
  Bold,
  Camera,
  Eye,
  FileText,
  Heading2,
  Heading3,
  Image as ImageIcon,
  Italic,
  List,
  ListOrdered,
  Plus,
  Quote,
  Redo2,
  RefreshCw,
  Save,
  SlidersHorizontal,
  Table2,
  Trash2,
  Underline,
  Undo2,
  X,
} from 'lucide-react-native';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { requireApiBaseUrl } from '../../core/config/apiConfig';
import { colors } from '../../core/theme/colors';
import { MIN_TOUCH_TARGET, rounded, spacing } from '../../core/theme/tokens';
import { fontFamilies, typography } from '../../core/theme/typography';
import { resolveSuratEdaranUrl } from '../../core/utils/mediaUrl';
import { agendaApi, NotulenWorkstationDto, UploadFileRef } from '../../data/datasources/agendaApi';
import { ApiError } from '../../data/datasources/apiClient';
import { ApiReportConfig } from '../../data/datasources/apiTypes';
import { Button } from '../components/common/Button';
import { ErrorState } from '../components/common/ErrorState';
import { RoleAccessDenied } from '../components/common/RoleAccessDenied';
import { TutWuriLoader } from '../components/common/TutWuriLoader';
import { A4PreviewWebView } from '../components/notulen/A4PreviewWebView';
import { DocumentConfigModal } from '../components/notulen/DocumentConfigModal';
import {
  EditorActiveState,
  RichTextEditorHandle,
  RichTextEditorWebView,
} from '../components/notulen/RichTextEditorWebView';
import { useFeedbackStore } from '../store/useFeedbackStore';
import { useMeetingStore } from '../store/useMeetingStore';

interface NotulenEditorScreenProps {
  meetingId: string;
  onBack: () => void;
}

type DocItem = NotulenWorkstationDto['documentations'][number];

const DEFAULT_ACTIVE_STATE: EditorActiveState = {
  bold: false,
  italic: false,
  underline: false,
  unorderedList: false,
  orderedList: false,
  blockquote: false,
  block: 'p',
  activeZone: 'notulensi',
  hasSelectedImage: false,
  selectedImageWidth: '',
};

async function prepareUploadImage(uri: string, maxWidth: number, prefix: string): Promise<UploadFileRef> {
  const manipulated = await manipulateAsync(
    uri,
    [{ resize: { width: maxWidth } }],
    { compress: 0.82, format: SaveFormat.JPEG },
  );
  return {
    uri: manipulated.uri,
    name: `${prefix}_${Date.now()}.jpg`,
    type: 'image/jpeg',
  };
}

export const NotulenEditorScreen: React.FC<NotulenEditorScreenProps> = ({ meetingId, onBack }) => {
  const insets = useSafeAreaInsets();
  const editorRef = useRef<RichTextEditorHandle>(null);

  const baseOrigin = useMemo(() => {
    try {
      return requireApiBaseUrl().replace(/\/api\/v1\/?$/, '');
    } catch {
      return '';
    }
  }, []);

  const draftKey = useMemo(() => `siperapat_notulen_draft_${meetingId}`, [meetingId]);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [accessDenied, setAccessDenied] = useState(false);

  const [agendaTitle, setAgendaTitle] = useState('Notulensi Rapat');
  const [notulensi, setNotulensi] = useState('');
  const [kesimpulan, setKesimpulan] = useState('');
  const [initialNotulensi, setInitialNotulensi] = useState('');
  const [initialKesimpulan, setInitialKesimpulan] = useState('');
  const [reportConfig, setReportConfig] = useState<ApiReportConfig>({});
  const [documentations, setDocumentations] = useState<DocItem[]>([]);
  const [existingCaptions, setExistingCaptions] = useState<Record<string, string>>({});
  const [expectedUpdatedAt, setExpectedUpdatedAt] = useState<string | null>(null);

  const [mode, setMode] = useState<'editor' | 'preview'>('editor');
  const [isDirty, setIsDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingInlineImage, setUploadingInlineImage] = useState(false);
  const [activeState, setActiveState] = useState<EditorActiveState>(DEFAULT_ACTIVE_STATE);

  // Preview A4 state
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  // Modals
  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const [isDocsOpen, setIsDocsOpen] = useState(false);
  const [uploadingDocPhoto, setUploadingDocPhoto] = useState(false);
  const [deletingDocId, setDeletingDocId] = useState<string | number | null>(null);

  const loadWorkstation = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    setAccessDenied(false);

    try {
      const response = await agendaApi.getNotulen(meetingId);
      const data = response.data;

      if (!data.agenda?.permissions?.can_manage_minutes) {
        setAccessDenied(true);
        return;
      }

      const rawN = data.notulensi_raw ?? '';
      const rawK = data.kesimpulan_raw ?? '';

      setAgendaTitle(data.agenda.judul_rapat || 'Notulensi Rapat');
      setInitialNotulensi(rawN);
      setInitialKesimpulan(rawK);
      setNotulensi(rawN);
      setKesimpulan(rawK);
      setReportConfig(data.report_config ?? {});
      setDocumentations(data.documentations ?? []);
      setExpectedUpdatedAt(data.agenda.updated_at ?? null);

      const captionMap: Record<string, string> = {};
      (data.documentations ?? []).forEach((doc) => {
        captionMap[String(doc.id)] = doc.caption ?? '';
      });
      setExistingCaptions(captionMap);
      setIsDirty(false);

      // Offer recovery if there is an unsaved local draft from an interrupted session
      const rawDraft = await AsyncStorage.getItem(draftKey);
      if (rawDraft) {
        try {
          const parsed = JSON.parse(rawDraft) as { notulensi?: string; kesimpulan?: string };
          const draftN = parsed.notulensi ?? '';
          const draftK = parsed.kesimpulan ?? '';
          if (draftN !== rawN || draftK !== rawK) {
            useFeedbackStore.getState().showModal({
              type: 'confirm',
              title: 'Pulihkan Draf Lokal?',
              message:
                'Ditemukan draf notulensi lokal yang belum sempat disimpan ke server. Pulihkan perubahan tersebut?',
              confirmText: 'Pulihkan',
              cancelText: 'Abaikan',
              onConfirm: () => {
                setNotulensi(draftN);
                setKesimpulan(draftK);
                editorRef.current?.setContent(draftN, draftK);
                setIsDirty(true);
              },
              onCancel: () => {
                void AsyncStorage.removeItem(draftKey);
              },
            });
          } else {
            await AsyncStorage.removeItem(draftKey);
          }
        } catch {
          await AsyncStorage.removeItem(draftKey);
        }
      }
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 403) {
        setAccessDenied(true);
      } else {
        setLoadError(cause instanceof Error ? cause.message : 'Gagal memuat editor notulensi.');
      }
    } finally {
      setLoading(false);
    }
  }, [meetingId, draftKey]);

  useEffect(() => {
    void loadWorkstation();
  }, [loadWorkstation]);

  // Persist lightweight local backup while user edits
  useEffect(() => {
    if (!isDirty) return;
    const timer = setTimeout(() => {
      void AsyncStorage.setItem(
        draftKey,
        JSON.stringify({ notulensi, kesimpulan, savedAt: new Date().toISOString() }),
      ).catch(() => {});
    }, 800);
    return () => clearTimeout(timer);
  }, [isDirty, notulensi, kesimpulan, draftKey]);

  const handleEditorChange = useCallback(
    (payload: { notulensi: string; kesimpulan: string }) => {
      setNotulensi(payload.notulensi);
      setKesimpulan(payload.kesimpulan);
      setIsDirty(true);
    },
    [],
  );

  const loadPreviewHtml = useCallback(
    async (overrideConfig?: ApiReportConfig) => {
      setPreviewLoading(true);
      setPreviewError(null);
      try {
        const res = await agendaApi.previewNotulenHtml(meetingId, {
          notulensi,
          kesimpulan,
          report_config: overrideConfig ?? reportConfig,
        });
        setPreviewHtml(res.data.html);
      } catch (cause) {
        setPreviewError(
          cause instanceof Error ? cause.message : 'Gagal menyusun pratinjau dokumen A4.',
        );
      } finally {
        setPreviewLoading(false);
      }
    },
    [meetingId, notulensi, kesimpulan, reportConfig],
  );

  const handleSwitchMode = (nextMode: 'editor' | 'preview') => {
    setMode(nextMode);
    if (nextMode === 'preview') {
      void loadPreviewHtml();
    }
  };

  const handlePickAndInsertInlineImage = async (source: 'camera' | 'library') => {
    try {
      const perm =
        source === 'camera'
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!perm.granted) {
        useFeedbackStore.getState().showToast({
          type: 'warning',
          message:
            source === 'camera'
              ? 'Izin kamera diperlukan untuk mengambil gambar.'
              : 'Izin galeri diperlukan untuk memilih gambar.',
        });
        return;
      }

      const result =
        source === 'camera'
          ? await ImagePicker.launchCameraAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.85 })
          : await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ImagePicker.MediaTypeOptions.Images,
              quality: 0.85,
            });

      if (result.canceled || !result.assets.length) return;

      setUploadingInlineImage(true);
      const prepared = await prepareUploadImage(result.assets[0].uri, 1200, 'notulen_img');
      const uploadRes = await agendaApi.uploadNotulenInlineImage(meetingId, prepared);

      editorRef.current?.insertImage(uploadRes.data.url, uploadRes.data.alt ?? 'Gambar Notulensi');
      setIsDirty(true);
      useFeedbackStore.getState().showToast({
        type: 'success',
        message: 'Gambar berhasil disisipkan ke dokumen.',
      });
    } catch (cause) {
      useFeedbackStore.getState().showToast({
        type: 'error',
        message: cause instanceof Error ? cause.message : 'Gagal mengunggah gambar inline.',
      });
    } finally {
      setUploadingInlineImage(false);
    }
  };

  const promptInlineImageSource = () => {
    useFeedbackStore.getState().showModal({
      type: 'confirm',
      title: 'Sisipkan Gambar ke Dokumen',
      message: 'Pilih sumber gambar yang akan disisipkan ke dalam isi notulensi atau kesimpulan.',
      confirmText: 'Dari Galeri',
      cancelText: 'Ambil Foto',
      onConfirm: () => void handlePickAndInsertInlineImage('library'),
      onCancel: () => void handlePickAndInsertInlineImage('camera'),
    });
  };

  const handleUploadDocumentationPhotos = async (source: 'camera' | 'library') => {
    try {
      const perm =
        source === 'camera'
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!perm.granted) {
        useFeedbackStore.getState().showToast({
          type: 'warning',
          message: 'Izin akses media diperlukan untuk mengunggah lampiran dokumentasi.',
        });
        return;
      }

      const result =
        source === 'camera'
          ? await ImagePicker.launchCameraAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.85 })
          : await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ImagePicker.MediaTypeOptions.Images,
              allowsMultipleSelection: true,
              quality: 0.85,
            });

      if (result.canceled || !result.assets.length) return;

      setUploadingDocPhoto(true);
      const files: UploadFileRef[] = [];
      for (let i = 0; i < result.assets.length; i++) {
        files.push(await prepareUploadImage(result.assets[i].uri, 1400, `doc_${i + 1}`));
      }

      const res = await agendaApi.uploadDocumentation(meetingId, files);
      const updatedDocs = (res.data.documentations ?? []) as DocItem[];
      setDocumentations(updatedDocs);
      const nextMap = { ...existingCaptions };
      updatedDocs.forEach((doc) => {
        const key = String(doc.id);
        if (!(key in nextMap)) {
          nextMap[key] = doc.caption ?? '';
        }
      });
      setExistingCaptions(nextMap);
      setExpectedUpdatedAt(res.data.updated_at ?? expectedUpdatedAt);
      useFeedbackStore.getState().showToast({
        type: 'success',
        message: `${files.length} foto dokumentasi berhasil diunggah.`,
      });
    } catch (cause) {
      useFeedbackStore.getState().showToast({
        type: 'error',
        message: cause instanceof Error ? cause.message : 'Gagal mengunggah foto dokumentasi.',
      });
    } finally {
      setUploadingDocPhoto(false);
    }
  };

  const handleDeleteDocumentation = async (docId: string | number) => {
    setDeletingDocId(docId);
    try {
      await agendaApi.deleteDocumentation(meetingId, docId);
      setDocumentations((prev) => prev.filter((item) => String(item.id) !== String(docId)));
      setExistingCaptions((prev) => {
        const next = { ...prev };
        delete next[String(docId)];
        return next;
      });
      useFeedbackStore.getState().showToast({
        type: 'success',
        message: 'Foto dokumentasi dihapus.',
      });
    } catch (cause) {
      useFeedbackStore.getState().showToast({
        type: 'error',
        message: cause instanceof Error ? cause.message : 'Gagal menghapus foto dokumentasi.',
      });
    } finally {
      setDeletingDocId(null);
    }
  };

  const handleSave = async (forceOverwrite = false) => {
    if (saving) return;
    setSaving(true);
    try {
      const response = await agendaApi.updateMinutes(meetingId, {
        notulensi: notulensi.trim() || null,
        kesimpulan: kesimpulan.trim() || null,
        has_document_config: true,
        report_config: reportConfig,
        existing_captions: existingCaptions,
        expectedUpdatedAt,
        forceOverwrite,
      });

      await AsyncStorage.removeItem(draftKey).catch(() => {});
      setExpectedUpdatedAt(response.data.updated_at ?? null);
      setIsDirty(false);

      // Sync cached store agenda detail if loaded
      await useMeetingStore.getState().getMeetingById(meetingId).catch(() => {});

      useFeedbackStore.getState().showToast({
        type: 'success',
        message: 'Notulensi dan pengaturan dokumen berhasil disimpan.',
      });

      if (mode === 'preview') {
        void loadPreviewHtml();
      }
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 409) {
        useFeedbackStore.getState().showModal({
          type: 'confirm',
          confirmVariant: 'destructive',
          title: 'Konflik Pembaruan Dokumen',
          message:
            cause.message ||
            'Dokumen notulensi telah diperbarui oleh pengguna lain di server.',
          confirmText: 'Timpa Paksa',
          cancelText: 'Muat Ulang Server',
          onConfirm: () => void handleSave(true),
          onCancel: () => void loadWorkstation(),
        });
      } else {
        useFeedbackStore.getState().showToast({
          type: 'error',
          message: cause instanceof Error ? cause.message : 'Gagal menyimpan notulensi.',
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleBackPress = () => {
    if (!isDirty) {
      onBack();
      return;
    }
    useFeedbackStore.getState().showModal({
      type: 'confirm',
      confirmVariant: 'destructive',
      title: 'Perubahan Belum Disimpan',
      message: 'Anda memiliki perubahan notulensi yang belum disimpan ke server. Tetap keluar?',
      confirmText: 'Keluar',
      cancelText: 'Lanjut Edit',
      onConfirm: onBack,
    });
  };

  if (loading) {
    return (
      <View style={[styles.centerFill, { paddingTop: insets.top }]}>
        <TutWuriLoader size="md" accessibilityLabel="Memuat Editor Notulensi..." />
        <Text style={styles.loadingLabel}>Memuat Editor Notulensi...</Text>
      </View>
    );
  }

  if (accessDenied) {
    return <RoleAccessDenied onBack={onBack} />;
  }

  if (loadError) {
    return (
      <View style={[styles.centerFill, { paddingTop: insets.top }]}>
        <ErrorState message={loadError} onRetry={() => void loadWorkstation()} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={0}
    >
      {/* Top App Bar */}
      <View style={[styles.topBar, { paddingTop: Math.max(insets.top, spacing.sm) }]}>
        <Pressable
          onPress={handleBackPress}
          style={styles.iconBtn}
          accessibilityRole="button"
          accessibilityLabel="Kembali"
        >
          <ArrowLeft size={20} color={colors.onSurface} />
        </Pressable>

        <View style={styles.titleCol}>
          <Text style={styles.screenTitle} numberOfLines={1}>
            Editor Notulensi
          </Text>
          <Text style={styles.screenSubtitle} numberOfLines={1}>
            {agendaTitle}
          </Text>
        </View>

        <Pressable
          onPress={() => void handleSave(false)}
          disabled={saving}
          style={({ pressed }) => [
            styles.saveBtn,
            isDirty ? styles.saveBtnDirty : styles.saveBtnSaved,
            pressed && styles.pressed,
          ]}
          accessibilityRole="button"
          accessibilityLabel="Simpan Notulensi"
        >
          {saving ? (
            <ActivityIndicator size="small" color={colors.onPrimary} />
          ) : (
            <Save size={15} color={colors.onPrimary} />
          )}
          <Text style={styles.saveBtnText}>{saving ? 'Menyimpan...' : 'Simpan'}</Text>
        </Pressable>
      </View>

      {/* Sub-Header: Mode Switcher (Editor | Pratinjau A4) & Document Tools */}
      <View style={styles.subBar}>
        <View style={styles.segmented}>
          <Pressable
            onPress={() => handleSwitchMode('editor')}
            style={[styles.segmentBtn, mode === 'editor' && styles.segmentBtnActive]}
            accessibilityRole="tab"
            accessibilityState={{ selected: mode === 'editor' }}
          >
            <FileText size={14} color={mode === 'editor' ? colors.onPrimary : colors.textSecondary} />
            <Text style={[styles.segmentLabel, mode === 'editor' && styles.segmentLabelActive]}>
              Editor
            </Text>
          </Pressable>
          <Pressable
            onPress={() => handleSwitchMode('preview')}
            style={[styles.segmentBtn, mode === 'preview' && styles.segmentBtnActive]}
            accessibilityRole="tab"
            accessibilityState={{ selected: mode === 'preview' }}
          >
            <Eye size={14} color={mode === 'preview' ? colors.onPrimary : colors.textSecondary} />
            <Text style={[styles.segmentLabel, mode === 'preview' && styles.segmentLabelActive]}>
              Pratinjau A4
            </Text>
          </Pressable>
        </View>

        <View style={styles.quickTools}>
          {mode === 'preview' ? (
            <Pressable
              onPress={() => void loadPreviewHtml()}
              style={styles.toolChip}
              accessibilityRole="button"
              accessibilityLabel="Muat ulang pratinjau A4"
            >
              <RefreshCw size={15} color={colors.onSurface} />
            </Pressable>
          ) : null}

          <Pressable
            onPress={() => setIsDocsOpen(true)}
            style={styles.toolChip}
            accessibilityRole="button"
            accessibilityLabel="Kelola Lampiran Dokumentasi"
          >
            <ImageIcon size={15} color={colors.onSurface} />
            <Text style={styles.toolChipText}>Foto ({documentations.length})</Text>
          </Pressable>

          <Pressable
            onPress={() => setIsConfigOpen(true)}
            style={styles.toolChip}
            accessibilityRole="button"
            accessibilityLabel="Pengaturan Dokumen"
          >
            <SlidersHorizontal size={15} color={colors.onSurface} />
          </Pressable>
        </View>
      </View>

      {/* Main Content Area: Hybrid Split between WYSIWYG Canvas and A4 Preview */}
      <View style={styles.workspaceArea}>
        {mode === 'editor' ? (
          <RichTextEditorWebView
            ref={editorRef}
            initialNotulensi={initialNotulensi}
            initialKesimpulan={initialKesimpulan}
            baseOrigin={baseOrigin}
            onChange={handleEditorChange}
            onActiveStateChange={setActiveState}
          />
        ) : (
          <A4PreviewWebView
            html={previewHtml}
            loading={previewLoading}
            error={previewError}
            onRetry={() => void loadPreviewHtml()}
            baseOrigin={baseOrigin}
          />
        )}
      </View>

      {/* Contextual Image Size Bar + Sticky Formatting Toolbar (Editor Mode Only) */}
      {mode === 'editor' ? (
        <View style={[styles.toolbarDock, { paddingBottom: Math.max(insets.bottom, 6) }]}>
          {activeState.hasSelectedImage ? (
            <View style={styles.imageContextBar}>
              <Text style={styles.imageContextLabel}>Ukuran Gambar:</Text>
              {(['50%', '75%', '100%'] as const).map((pct) => {
                const selected = activeState.selectedImageWidth === pct;
                return (
                  <Pressable
                    key={pct}
                    onPress={() => editorRef.current?.resizeSelectedImage(pct)}
                    style={[styles.imgSizeChip, selected && styles.imgSizeChipActive]}
                    accessibilityRole="button"
                  >
                    <Text style={[styles.imgSizeText, selected && styles.imgSizeTextActive]}>
                      {pct}
                    </Text>
                  </Pressable>
                );
              })}
              <Pressable
                onPress={() => editorRef.current?.deleteSelectedImage()}
                style={styles.imgDeleteChip}
                accessibilityRole="button"
                accessibilityLabel="Hapus Gambar Terpilih"
              >
                <Trash2 size={14} color={colors.onErrorContainer} />
                <Text style={styles.imgDeleteText}>Hapus</Text>
              </Pressable>
            </View>
          ) : null}

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="always"
            contentContainerStyle={styles.formatBarContent}
          >
            <Pressable
              onPress={() => editorRef.current?.execCommand('undo')}
              style={styles.fmtBtn}
              accessibilityLabel="Urungkan"
            >
              <Undo2 size={17} color={colors.onSurface} />
            </Pressable>
            <Pressable
              onPress={() => editorRef.current?.execCommand('redo')}
              style={styles.fmtBtn}
              accessibilityLabel="Ulangi"
            >
              <Redo2 size={17} color={colors.onSurface} />
            </Pressable>

            <View style={styles.fmtDivider} />

            <Pressable
              onPress={() => editorRef.current?.execCommand('bold')}
              style={[styles.fmtBtn, activeState.bold && styles.fmtBtnActive]}
              accessibilityLabel="Tebal"
            >
              <Bold size={17} color={activeState.bold ? colors.onPrimary : colors.onSurface} />
            </Pressable>
            <Pressable
              onPress={() => editorRef.current?.execCommand('italic')}
              style={[styles.fmtBtn, activeState.italic && styles.fmtBtnActive]}
              accessibilityLabel="Miring"
            >
              <Italic size={17} color={activeState.italic ? colors.onPrimary : colors.onSurface} />
            </Pressable>
            <Pressable
              onPress={() => editorRef.current?.execCommand('underline')}
              style={[styles.fmtBtn, activeState.underline && styles.fmtBtnActive]}
              accessibilityLabel="Garis Bawah"
            >
              <Underline size={17} color={activeState.underline ? colors.onPrimary : colors.onSurface} />
            </Pressable>

            <View style={styles.fmtDivider} />

            <Pressable
              onPress={() =>
                editorRef.current?.execCommand('formatBlock', activeState.block === 'h2' ? 'p' : 'h2')
              }
              style={[styles.fmtBtn, activeState.block === 'h2' && styles.fmtBtnActive]}
              accessibilityLabel="Judul Bagian"
            >
              <Heading2
                size={17}
                color={activeState.block === 'h2' ? colors.onPrimary : colors.onSurface}
              />
            </Pressable>
            <Pressable
              onPress={() =>
                editorRef.current?.execCommand('formatBlock', activeState.block === 'h3' ? 'p' : 'h3')
              }
              style={[styles.fmtBtn, activeState.block === 'h3' && styles.fmtBtnActive]}
              accessibilityLabel="Sub Judul"
            >
              <Heading3
                size={17}
                color={activeState.block === 'h3' ? colors.onPrimary : colors.onSurface}
              />
            </Pressable>

            <View style={styles.fmtDivider} />

            <Pressable
              onPress={() => editorRef.current?.execCommand('insertUnorderedList')}
              style={[styles.fmtBtn, activeState.unorderedList && styles.fmtBtnActive]}
              accessibilityLabel="Daftar Poin"
            >
              <List
                size={17}
                color={activeState.unorderedList ? colors.onPrimary : colors.onSurface}
              />
            </Pressable>
            <Pressable
              onPress={() => editorRef.current?.execCommand('insertOrderedList')}
              style={[styles.fmtBtn, activeState.orderedList && styles.fmtBtnActive]}
              accessibilityLabel="Daftar Bernomor"
            >
              <ListOrdered
                size={17}
                color={activeState.orderedList ? colors.onPrimary : colors.onSurface}
              />
            </Pressable>
            <Pressable
              onPress={() => editorRef.current?.execCommand('blockquote')}
              style={[styles.fmtBtn, activeState.blockquote && styles.fmtBtnActive]}
              accessibilityLabel="Kutipan"
            >
              <Quote
                size={17}
                color={activeState.blockquote ? colors.onPrimary : colors.onSurface}
              />
            </Pressable>
            <Pressable
              onPress={() => editorRef.current?.insertTable(2, 2)}
              style={styles.fmtBtn}
              accessibilityLabel="Sisipkan Tabel"
            >
              <Table2 size={17} color={colors.onSurface} />
            </Pressable>
            <Pressable
              onPress={promptInlineImageSource}
              disabled={uploadingInlineImage}
              style={[styles.fmtBtn, styles.fmtImageBtn]}
              accessibilityLabel="Sisipkan Gambar Inline"
            >
              {uploadingInlineImage ? (
                <ActivityIndicator size="small" color={colors.onPrimary} />
              ) : (
                <ImageIcon size={17} color={colors.onPrimary} />
              )}
              <Text style={styles.fmtImageBtnText}>Gambar</Text>
            </Pressable>
          </ScrollView>
        </View>
      ) : null}

      {/* Modal: Kelola Lampiran Dokumentasi (Seksi III) */}
      <Modal
        visible={isDocsOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setIsDocsOpen(false)}
      >
        <View style={[styles.modalShell, { paddingTop: Math.max(insets.top, spacing.sm) }]}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Kelola Lampiran Dokumentasi</Text>
            <Pressable
              onPress={() => setIsDocsOpen(false)}
              style={styles.iconBtn}
              accessibilityRole="button"
              accessibilityLabel="Tutup"
            >
              <X size={20} color={colors.onSurface} />
            </Pressable>
          </View>

          <View style={styles.uploadActionsRow}>
            <Button
              title={uploadingDocPhoto ? 'Mengunggah...' : 'Galeri'}
              onPress={() => void handleUploadDocumentationPhotos('library')}
              disabled={uploadingDocPhoto}
              variant="primary"
              size="md"
              style={styles.flex1}
              icon={<Plus size={15} color={colors.onPrimary} />}
            />
            <Button
              title="Kamera"
              onPress={() => void handleUploadDocumentationPhotos('camera')}
              disabled={uploadingDocPhoto}
              variant="secondary"
              size="md"
              style={styles.flex1}
              icon={<Camera size={15} color={colors.onPrimary} />}
            />
          </View>

          <ScrollView contentContainerStyle={styles.docsList}>
            {documentations.length === 0 ? (
              <Text style={styles.emptyDocsText}>
                Belum ada foto dokumentasi kegiatan pada agenda ini.
              </Text>
            ) : (
              documentations.map((doc) => {
                const rawUrl = doc.file_url ?? doc.url ?? '';
                const imgUri = resolveSuratEdaranUrl(rawUrl) ?? '';
                const key = String(doc.id);
                const busy = String(deletingDocId) === key;
                return (
                  <View key={key} style={styles.docCard}>
                    {imgUri ? (
                      <Image source={{ uri: imgUri }} style={styles.docThumb} resizeMode="cover" />
                    ) : null}
                    <View style={styles.docMeta}>
                      <TextInput
                        value={existingCaptions[key] ?? ''}
                        onChangeText={(txt) => {
                          setExistingCaptions((prev) => ({ ...prev, [key]: txt }));
                          setIsDirty(true);
                        }}
                        style={styles.docCaptionInput}
                        placeholder="Keterangan foto (opsional)"
                        placeholderTextColor={colors.textMuted}
                      />
                      <Pressable
                        onPress={() => void handleDeleteDocumentation(doc.id)}
                        disabled={busy}
                        style={styles.docDeleteBtn}
                        accessibilityRole="button"
                      >
                        {busy ? (
                          <ActivityIndicator size="small" color={colors.error} />
                        ) : (
                          <Trash2 size={15} color={colors.error} />
                        )}
                        <Text style={styles.docDeleteText}>Hapus Foto</Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })
            )}
          </ScrollView>
        </View>
      </Modal>

      {/* Modal: Pengaturan Dokumen (report_config) */}
      <DocumentConfigModal
        visible={isConfigOpen}
        config={reportConfig}
        onClose={() => setIsConfigOpen(false)}
        onApply={(nextConfig) => {
          setReportConfig(nextConfig);
          setIsDirty(true);
          if (mode === 'preview') {
            void loadPreviewHtml(nextConfig);
          }
        }}
      />
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  centerFill: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  loadingLabel: {
    ...typography.bodySm,
    color: colors.textMuted,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    paddingBottom: spacing.sm,
    backgroundColor: colors.surfaceCard,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
    gap: spacing.xs,
  },
  iconBtn: {
    minWidth: MIN_TOUCH_TARGET,
    minHeight: MIN_TOUCH_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleCol: { flex: 1, gap: 1 },
  screenTitle: { ...typography.labelLg, fontFamily: fontFamilies.sansBold, color: colors.onSurface },
  screenSubtitle: { ...typography.bodySm, color: colors.textMuted },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: MIN_TOUCH_TARGET - 4,
    paddingHorizontal: spacing.md,
    borderRadius: rounded.lg,
  },
  saveBtnDirty: { backgroundColor: colors.primary },
  saveBtnSaved: { backgroundColor: colors.success },
  saveBtnText: { ...typography.labelMd, color: colors.onPrimary, fontFamily: fontFamilies.sansBold },
  pressed: { opacity: 0.85 },

  subBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: spacing.xs + 2,
    backgroundColor: colors.surfaceSoft,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
    gap: spacing.sm,
  },
  segmented: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceContainer,
    borderRadius: rounded.lg,
    padding: 3,
    gap: 2,
  },
  segmentBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.sm + 4,
    minHeight: MIN_TOUCH_TARGET - 6,
    borderRadius: rounded.md,
  },
  segmentBtnActive: { backgroundColor: colors.primary },
  segmentLabel: { ...typography.labelMd, color: colors.textSecondary },
  segmentLabelActive: { color: colors.onPrimary, fontFamily: fontFamilies.sansBold },

  quickTools: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  toolChip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minWidth: MIN_TOUCH_TARGET - 4,
    minHeight: MIN_TOUCH_TARGET - 6,
    paddingHorizontal: spacing.sm + 2,
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: rounded.md,
  },
  toolChipText: { ...typography.labelSm, color: colors.onSurface, fontFamily: fontFamilies.sansSemiBold },

  workspaceArea: { flex: 1 },

  toolbarDock: {
    backgroundColor: colors.surfaceCard,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    paddingTop: 6,
  },
  imageContextBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm + 4,
    paddingBottom: 6,
    gap: spacing.xs,
    flexWrap: 'wrap',
  },
  imageContextLabel: { ...typography.labelSm, color: colors.textMuted, marginRight: 4 },
  imgSizeChip: {
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 5,
    borderRadius: rounded.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surfaceSoft,
  },
  imgSizeChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  imgSizeText: { ...typography.labelSm, color: colors.onSurface },
  imgSizeTextActive: { color: colors.onPrimary },
  imgDeleteChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 5,
    borderRadius: rounded.md,
    backgroundColor: colors.errorContainer,
    borderWidth: 1,
    borderColor: colors.errorBorder,
    marginLeft: 'auto',
  },
  imgDeleteText: { ...typography.labelSm, color: colors.onErrorContainer },

  formatBarContent: {
    paddingHorizontal: spacing.sm,
    alignItems: 'center',
    gap: 4,
  },
  fmtBtn: {
    minWidth: MIN_TOUCH_TARGET - 2,
    minHeight: MIN_TOUCH_TARGET - 2,
    borderRadius: rounded.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    backgroundColor: colors.surfaceSoft,
  },
  fmtBtnActive: { backgroundColor: colors.primary },
  fmtDivider: {
    width: 1,
    height: 24,
    backgroundColor: colors.borderSubtle,
    marginHorizontal: 3,
  },
  fmtImageBtn: {
    flexDirection: 'row',
    gap: 5,
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.sm + 4,
  },
  fmtImageBtnText: { ...typography.labelSm, color: colors.onPrimary, fontFamily: fontFamilies.sansBold },

  modalShell: { flex: 1, backgroundColor: colors.background },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surfaceCard,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  modalTitle: { ...typography.headlineSm, fontFamily: fontFamilies.sansBold, color: colors.onSurface },
  uploadActionsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.surfaceCard,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  flex1: { flex: 1 },
  docsList: { padding: spacing.md, gap: spacing.sm },
  emptyDocsText: {
    ...typography.bodySm,
    color: colors.textMuted,
    textAlign: 'center',
    paddingVertical: spacing.xl,
  },
  docCard: {
    flexDirection: 'row',
    gap: spacing.sm,
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: rounded.lg,
    padding: spacing.sm,
  },
  docThumb: {
    width: 88,
    height: 88,
    borderRadius: rounded.md,
    backgroundColor: colors.surfaceSoft,
  },
  docMeta: { flex: 1, justifyContent: 'space-between', gap: spacing.xs },
  docCaptionInput: {
    backgroundColor: colors.surfaceSoft,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: rounded.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    fontSize: 13,
    fontFamily: fontFamilies.sansRegular,
    color: colors.onSurface,
    minHeight: 40,
  },
  docDeleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  docDeleteText: { ...typography.labelSm, color: colors.error },
});
