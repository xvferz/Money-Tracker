import React, { useState } from 'react';
import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { ImportPreviewSummary } from '@/core/models';
import { daysSince, formatShortDate } from '@/core/utils/format';
import { BottomSheetModal, Card, PrimaryButton } from '@/ui/components';
import { RADIUS, SPACING, useTheme } from '@/ui/theme';
import { confirmImportBackup, exportBackup, pickAndPreviewBackup } from './backupService';

interface BackupPanelProps {
  lastBackupAt: string;
  onChanged: () => void;
}

export function BackupPanel({ lastBackupAt, onChanged }: BackupPanelProps) {
  const { theme } = useTheme();
  const [busyFormat, setBusyFormat] = useState<string | null>(null);
  const [preview, setPreview] = useState<ImportPreviewSummary | null>(null);
  const [importing, setImporting] = useState(false);

  const daysAgo = daysSince(lastBackupAt);
  const isOverdue = daysAgo === null || daysAgo > 30;

  const handleExport = async (format: 'xlsx' | 'csv' | 'json') => {
    try {
      setBusyFormat(format);
      const name = await exportBackup(format);
      onChanged();
      Alert.alert('Backup Berhasil', `File ${name} tersimpan di cache dan siap dibagikan.`);
    } catch (err) {
      Alert.alert('Gagal Ekspor', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setBusyFormat(null);
    }
  };

  const handlePickImport = async () => {
    try {
      setBusyFormat('import');
      const summary = await pickAndPreviewBackup();
      if (summary) setPreview(summary);
    } catch (err) {
      Alert.alert('Gagal Membaca File', err instanceof Error ? err.message : 'Format tidak valid.');
    } finally {
      setBusyFormat(null);
    }
  };

  const handleConfirmImport = async () => {
    if (!preview) return;
    try {
      setImporting(true);
      const res = await confirmImportBackup(preview);
      setPreview(null);
      onChanged();
      Alert.alert(
        'Impor Selesai',
        `Berhasil menambahkan ${res.insertedTransactions} transaksi baru (${res.skippedTransactions} duplikat dilewati).`
      );
    } catch (err) {
      Alert.alert('Gagal Impor', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <Card style={styles.card}>
      <View style={styles.headerRow}>
        <Ionicons name="archive-outline" size={20} color={theme.primary} />
        <Text style={[styles.title, { color: theme.text }]}>Backup & Restore Lokal</Text>
      </View>

      <Text style={[styles.statusLine, { color: isOverdue ? theme.warning : theme.textSecondary }]}>
        Backup terakhir:{' '}
        {lastBackupAt ? `${formatShortDate(lastBackupAt)} (${daysAgo} hari lalu)` : 'Belum pernah'}
      </Text>

      <View style={styles.btnGrid}>
        <TouchableOpacity
          onPress={() => void handleExport('xlsx')}
          disabled={busyFormat !== null}
          style={[styles.exportBtn, { backgroundColor: theme.primarySoft, borderColor: theme.primary }]}
        >
          <Ionicons name="grid-outline" size={18} color={theme.primary} />
          <Text style={[styles.exportText, { color: theme.primary }]}>
            {busyFormat === 'xlsx' ? 'Menyiapkan...' : 'Ekspor .XLSX'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => void handleExport('csv')}
          disabled={busyFormat !== null}
          style={[styles.exportBtn, { backgroundColor: theme.surfaceAlt, borderColor: theme.border }]}
        >
          <Ionicons name="document-text-outline" size={18} color={theme.text} />
          <Text style={[styles.exportText, { color: theme.text }]}>
            {busyFormat === 'csv' ? 'Menyiapkan...' : 'Ekspor .CSV'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => void handleExport('json')}
          disabled={busyFormat !== null}
          style={[styles.exportBtn, { backgroundColor: theme.surfaceAlt, borderColor: theme.border }]}
        >
          <Ionicons name="code-slash-outline" size={18} color={theme.text} />
          <Text style={[styles.exportText, { color: theme.text }]}>
            {busyFormat === 'json' ? 'Menyiapkan...' : 'Ekspor .JSON'}
          </Text>
        </TouchableOpacity>
      </View>

      <PrimaryButton
        label={busyFormat === 'import' ? 'Membaca file...' : 'Impor / Restore File Backup'}
        variant="outline"
        icon="cloud-upload-outline"
        onPress={() => void handlePickImport()}
        disabled={busyFormat !== null}
        style={styles.importBtn}
      />

      <View style={[styles.securityNote, { backgroundColor: theme.surfaceAlt }]}>
        <Ionicons name="shield-outline" size={16} color={theme.textSecondary} />
        <Text style={[styles.securityNoteText, { color: theme.textSecondary }]}>
          File backup tidak dienkripsi otomatis di Expo Go. Simpan file ekspor di folder atau penyimpanan yang aman.
        </Text>
      </View>

      <BottomSheetModal
        visible={!!preview}
        onClose={() => setPreview(null)}
        title="Pratinjau Impor Data"
      >
        {preview ? (
          <View style={styles.previewContent}>
            <Text style={[styles.previewFile, { color: theme.text }]}>{preview.fileName}</Text>
            <View style={[styles.previewBox, { backgroundColor: theme.surfaceAlt, borderColor: theme.border }]}>
              <Text style={[styles.previewLine, { color: theme.text }]}>
                Transaksi baru: {preview.newTransactions}
              </Text>
              <Text style={[styles.previewLine, { color: theme.textSecondary }]}>
                Transaksi duplikat (dilewati): {preview.duplicateTransactions}
              </Text>
              {preview.sourceFormat === 'json' ? (
                <>
                  <Text style={[styles.previewLine, { color: theme.text }]}>
                    Dompet baru: {preview.newWallets}
                  </Text>
                  <Text style={[styles.previewLine, { color: theme.text }]}>
                    Kategori baru: {preview.newCategories}
                  </Text>
                  <Text style={[styles.previewLine, { color: theme.text }]}>
                    Anggaran baru: {preview.newBudgets} · Target baru: {preview.newGoals}
                  </Text>
                </>
              ) : null}
            </View>
            <View style={styles.previewActions}>
              <PrimaryButton
                label="Batal"
                variant="outline"
                onPress={() => setPreview(null)}
                style={styles.flexOne}
              />
              <PrimaryButton
                label="Lanjut Impor"
                onPress={() => void handleConfirmImport()}
                loading={importing}
                style={styles.flexOne}
              />
            </View>
          </View>
        ) : null}
      </BottomSheetModal>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: SPACING.sm,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
  },
  statusLine: {
    fontSize: 12,
    fontWeight: '500',
  },
  btnGrid: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  exportBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 4,
    paddingVertical: SPACING.sm,
  },
  exportText: {
    fontSize: 11,
    fontWeight: '700',
  },
  importBtn: {
    marginTop: SPACING.xs,
  },
  securityNote: {
    flexDirection: 'row',
    gap: SPACING.sm,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    alignItems: 'flex-start',
    marginTop: SPACING.xs,
  },
  securityNoteText: {
    flex: 1,
    fontSize: 11,
    lineHeight: 16,
  },
  previewContent: {
    gap: SPACING.md,
  },
  previewFile: {
    fontSize: 14,
    fontWeight: '700',
  },
  previewBox: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    gap: 6,
  },
  previewLine: {
    fontSize: 13,
  },
  previewActions: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  flexOne: {
    flex: 1,
  },
});
